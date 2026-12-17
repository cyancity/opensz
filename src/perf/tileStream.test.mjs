import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setImmediate } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import { Group, MeshStandardMaterial, PerspectiveCamera } from 'three'
import { createTileLoader } from './tileGeometry.js'
import { createTilePlanner } from './tilePlan.js'
import { createTileStream } from './tileStream.js'
import { fixedViews, frameView } from './fixedViews.js'
import osm from '../sz/futian-osm.json' with {type:'json'}
import { baseWalkPaths,isMajor,offsetPolyline,S,Y } from '../sz3/streetData.js'
import { replacedSidewalk } from '../sz3/streetClearance.js'
import { EDGE,mainShennan,roadZ,WALK_Y } from '../sz3/avenue/axis.js'
import { inSceneBounds } from '../sz3/geo/scale.js'
import { cross,interval,roadFootprint,surfaceIndex,unionRanges } from '../sz3/geo/roadFootprint.js'
import { streetFloorAt } from '../sz3/geo/streetFloor.js'
import { pavingBlocks } from '../sz3/geo/sidewalkMesh.js'

const base=new URL('../../public/chunks/manifest.json',import.meta.url)
const data=JSON.parse(await readFile(base))
const keys=['glass','stone','sig','major','minor','walk','yellow','dash','crown']
const makeMaterials=()=>Object.fromEntries(keys.map(key=>[key,new MeshStandardMaterial()]))

test('only complete matching grids and local filenames are accepted',()=>{
  assert.throws(()=>createTilePlanner({...data,preview:true}))
  const row=data.tiles[0]
  assert.throws(()=>createTilePlanner({...data,tiles:[row,row]}))
  assert.throws(()=>createTilePlanner({...data,tiles:[{...row,lod0:{...row.lod0,url:'../other.glb.gz'}}]}))
  assert.throws(()=>createTilePlanner({...data,tiles:[{...row,bounds:[0,1,0,1]}]}))
})

test('saved position seeds four close cells, then real camera picks the visible middle and distant skyline',()=>{
  const plan=createTilePlanner(data)
  const start=plan({start:[-91.55,-195.51],tier:2})
  assert.equal(start.centre,'-1_-2')
  assert.deepEqual(start.wanted.map(t=>t.id),['-1_-2','-1_-3','-2_-2','-2_-3'])
  assert(start.wanted.every(t=>t.lod===0&&t.core))
  const camera=new PerspectiveCamera(60,1.78,.01,474)
  frameView(camera,fixedViews.avenue)
  const street=plan({camera,tier:3})
  assert(street.wanted.some(t=>t.lod===2))
  assert(street.wanted.some(t=>t.lod===1))
  assert(street.wanted.every(t=>!!t.file))
  assert(street.wanted.every((t,i,all)=>!i||t.priority>=all[i-1].priority))
  frameView(camera,fixedViews.skyline)
  const high=createTilePlanner(data)({camera,tier:3})
  assert(high.wanted.some(t=>t.lod===1))
  assert(!high.wanted.some(t=>t.lod===0))
})

test('near and middle levels have different entry and exit distances',()=>{
  const plan=createTilePlanner(data)
  const camera=new PerspectiveCamera(60,1.78,.01,474)
  function at(x) {
    camera.position.set(x,1,-150)
    camera.lookAt(500,1,-150)
    return plan({camera,tier:3}).wanted.find(t=>t.id==='-1_-2')?.lod
  }
  assert.deepEqual([-143,-150,-155,-150,-143,-290,-302,-290,-280].map(at),[0,0,1,1,0,1,2,2,1])
})

test('meshopt tiles bind all material buckets and free their own instance and geometry buffers',async()=>{
  const row=data.tiles.find(t=>t.id==='-1_-2')
  const materials=makeMaterials()
  let released=0
  for(const m of Object.values(materials)) m.addEventListener('dispose',()=>released++)
  const signal=new AbortController().signal
  for(const lod of [0,1,2]) {
    const load=createTileLoader(base,materials,async url=>{
      const bytes=await readFile(url)
      return new Response(lod===1?gunzipSync(bytes):bytes)
    })
    const file=row['lod'+lod]
    const tile=await load({file,lod},signal)
    assert.equal(tile.triangles,file.triangles)
    assert(tile.memory>0)
    assert(tile.bounds.max.z<0)
    const names=new Set(tile.meshes.map(m=>m.name))
    assert.ok(!names.has('walk'))
    if(!lod) assert.deepEqual(names,new Set(keys.filter(k=>k!=='walk')))
    let owned=0,freed=0
    for(const m of tile.meshes) {
      assert.equal(m.material,materials[m.name])
      if(keys.slice(0,3).includes(m.name)) assert.equal(m.geometry.getAttribute('color').itemSize,4)
      assert(!m.userData.tileBounds.isEmpty())
      owned++
      m.geometry.addEventListener('dispose',()=>freed++)
      if(m.isInstancedMesh) {
        assert(m.boundingSphere.radius>0)
        assert(m.boundingBox.max.z<0)
        owned++
        m.addEventListener('dispose',()=>freed++)
      }
    }
    tile.dispose()
    tile.dispose()
    assert.equal(freed,owned)
    assert.equal(released,0)
  }
  const bad=createTileLoader(base,materials,async()=>new Response('<!doctype html>'))
  await assert.rejects(bad({file:row.lod0,lod:0},signal),/Invalid tile/)
})

// Reconstruct the old L0 walk footprint independently of PAVED_WALKS. A
// straight segment, a bend and a cut at a junction used different outlines.
function originalWalks(){
  const legacy=surfaceIndex()
  for(const r of osm.roads){
    if(r.p.length<2||!isMajor(r)||mainShennan(r)||replacedSidewalk(r))continue
    const path=r.p.map(([x,z])=>[x*S,z*S])
    const mean=i=>path.reduce((sum,p)=>sum+p[i],0)/path.length
    if(!inSceneBounds(mean(0),mean(1),30))continue
    const w=Math.max(1.2,r.w*S)
    for(const side of r.oneway?[1]:[-1,1]){
      const off=side*(w/2+2)
      for(const pts of baseWalkPaths(path,off)){
        legacy.band(offsetPolyline(pts,off+.8),offsetPolyline(pts,off-.8))
      }
    }
  }
  return legacy
}

test('runtime paving covers the former walk ribbons up to carriageways, including bends and park edges',t=>{
  const old=originalWalks()
  for(const p of old.faces)p.cover=[[],[],[]]
  // Project the actual top triangles onto every former edge and diagonal.
  // Allow 1 mm for the Float32 world positions (one step is up to 0.61 mm).
  function cover(tri){
    const lo=[0,1].map(i=>Math.min(tri[0][i],tri[1][i],tri[2][i])-.0002)
    const hi=[0,1].map(i=>Math.max(tri[0][i],tri[1][i],tri[2][i])+.0002)
    for(const p of old.nearby(lo,hi))for(let i=0;i<3;i++){
      const range=interval(p[i],p[(i+1)%3],tri,.0002)
      if(range)p.cover[i].push(range)
    }
  }
  for(const tri of roadFootprint().faces)cover(tri)
  let paving=0
  for(const {paving:stone,edge} of pavingBlocks())for(const g of [stone,edge]){
    const v=g.attributes.position
    for(let i=0;i<g.index.count;i+=3){
      const tri=[0,1,2].map(j=>{
        const k=g.index.getX(i+j)
        return [v.getX(k),v.getZ(k)]
      })
      if(cross(...tri)<0){cover(tri);paving++}
    }
    g.dispose()
  }
  t.diagnostic(`${old.faces.length} former walk triangles, ${paving} runtime tops`)
  assert.ok(old.faces.length>10000&&paving>10000)
  for(const p of old.faces)for(const spans of p.cover)
    assert.deepEqual(unionRanges(spans),[[0,1]],JSON.stringify(p))
  // Shennan has its own raised sidewalks, separate from the OSM ribbons.
  for(const x of [-1010,-660,-314,-91.55,0,61.3])for(const d of [-1,1])
    assert.equal(streetFloorAt(x,roadZ(x,d)+d*(EDGE+1)),WALK_Y)
  for(const [x,z] of [[-756.60786,-120.22747],[-686.85727,-266.26038],[-745.7308,-121.91194],[-193.0452,-204.94163],[297.3729,222.95259]])
    assert.equal(streetFloorAt(x,z),Y.paving)
})

const entry=(id,lod=0)=>({id,lod,file:{bytes:100},core:lod===0})
function harness(t) {
  let time=0,ready=0,fail=0
  const jobs=[],retired=[],root=new Group()
  const stream=createTileStream({
    root,now:()=>time,onReady:()=>ready++,onFail:()=>fail++,
    load:(item,signal)=>new Promise((resolve,reject)=>{
      const scene=new Group()
      const dispose=()=>{
        scene.removeFromParent()
        retired.push([item.id,item.lod,root.children.length])
      }
      jobs.push({item,signal,resolve:()=>resolve({scene,dispose,memory:400}),reject})
    }),
  })
  t.after(stream.dispose)
  return {
    stream,jobs,root,retired,stats:stream.stats,get ready(){return ready},get fail(){return fail},
    update:(...wanted)=>stream.update({centre:'A',tier:3,wanted}),
    pump:(ms=0)=>{time+=ms;stream.pump()},
  }
}

test('temporary camera keeps one hidden origin tile and releases it on exit',async t=>{
  const h=harness(t)
  h.update(entry('A'),entry('B'))
  h.pump()
  for(const job of h.jobs)job.resolve()
  await setImmediate()
  h.stream.keepOrigin(true)
  h.update(entry('A',2))
  h.pump(100)
  assert.equal(h.jobs.length,2)
  h.stream.update({centre:'C',tier:0,wanted:[entry('C')]})
  h.pump(100)
  h.jobs[2].resolve()
  await setImmediate()
  h.pump(5000)
  assert.deepEqual(h.retired.map(r=>r[0]),['B'])
  assert.equal(h.root.children.find(c=>c.name==='City A L0').visible,false)
  assert.equal(h.stats.nearReady,1)
  h.stream.keepOrigin(false)
  h.update(entry('A'))
  assert.equal(h.root.children.find(c=>c.name==='City A L0').visible,true)
  assert.equal(h.stats.ready,true)
  assert.equal(h.jobs.length,3)
  h.update(entry('C'))
  h.pump(5000)
  assert(h.retired.some(r=>r[0]==='A'))
})

test('a bookmarked tile cannot exceed the existing memory budget',async t=>{
  const root=new Group()
  const freed=[]
  const stream=createTileStream({root,load:async item=>{
    const scene=new Group()
    return {scene,memory:15*1024*1024,dispose(){scene.removeFromParent();freed.push(item.id)}}
  }})
  t.after(stream.dispose)
  stream.update({centre:'A',tier:0,wanted:[entry('A')]})
  stream.pump()
  await setImmediate()
  stream.keepOrigin(true)
  stream.update({centre:'B',tier:0,wanted:[entry('B')]})
  assert.deepEqual(freed,['A'])
  assert.equal(root.children.length,0)
})

test('initial load is metered and only close geometry gates readiness',async t=>{
  const h=harness(t)
  h.update(entry('A'),entry('B'),entry('C',2),entry('D',2))
  h.pump()
  h.pump(1)
  assert.equal(h.jobs.length,2)
  h.pump(25)
  h.pump(25)
  assert.equal(h.jobs.length,3)
  assert.equal(h.stats.pending,4)
  h.jobs[0].resolve()
  await setImmediate()
  assert.equal(h.stats.ready,false)
  h.jobs[1].resolve()
  await setImmediate()
  assert.equal(h.stats.ready,true)
  assert.equal(h.ready,1)
  assert.equal(h.stats.pending,2)
  assert.equal(h.stats.bytes,200)
  assert.equal(h.stats.gpuBytes,800)
})

test('promotion keeps the first decode, swaps atomically, then retires stale cells',async t=>{
  const h=harness(t)
  h.update(entry('A',2))
  h.pump()
  h.update(entry('A'))
  h.jobs[0].resolve()
  await setImmediate()
  h.pump(50)
  assert.equal(h.stats.ready,false)
  assert.equal(h.root.children.length,1)
  h.jobs[1].resolve()
  await setImmediate()
  assert.deepEqual(h.retired,[['A',2,1]])
  assert.deepEqual(h.stats.lod,[1,0,0])
  assert.equal(h.root.children.length,1)
  h.update(entry('B'))
  assert(!h.root.children[0].visible)
  h.pump(3600)
  assert.equal(h.stats.resident,0)
  assert.equal(h.root.children.length,0)
  h.stream.dispose()
  h.jobs[2].resolve()
  await setImmediate()
  assert.equal(h.stats.resident,0)
  assert.equal(h.retired.length,3)
  assert.equal(h.fail,0)
})

test('leaving then returning frees both mobile slots before old decoders settle',async t=>{
  const h=harness(t)
  const move=(...ids)=>h.stream.update({centre:ids[0],tier:0,wanted:ids.map(id=>entry(id))})
  move('A','B')
  h.pump()
  assert.equal(h.stats.loading,2)
  move('C','D')
  assert.equal(h.stats.loading,0)
  assert.equal(h.stats.aborted,2)
  h.pump(30)
  h.pump(30)
  assert.deepEqual(h.jobs.map(j=>j.item.id),['A','B','C','D'])
  move('A','B')
  h.pump(30)
  h.pump(30)
  assert.equal(h.stats.loading,2)
  assert.equal(h.jobs.length,6)
  h.jobs[0].resolve()
  h.jobs[1].reject(Error('cancelled decoder'))
  h.jobs[2].resolve()
  h.jobs[3].resolve()
  await setImmediate()
  h.pump(30)
  assert.equal(h.root.children.length,0)
  assert.equal(h.jobs.length,6)
  assert.equal(h.stats.loading,2)
  assert.equal(h.stats.queued,0)
  h.jobs[4].resolve()
  h.jobs[5].resolve()
  await setImmediate()
  assert.equal(h.fail,0)
  assert.equal(h.ready,1)
  assert.equal(h.stats.ready,true)
  assert.equal(h.root.children.length,2)
  assert.equal(h.stats.pending,0)
})

test('cancelled requests ignore late results, real failures fire one fallback and preserve committed tiles',async t=>{
  const h=harness(t)
  h.update(entry('A'),entry('B'))
  h.pump()
  h.update(entry('A'),entry('C'))
  assert(h.jobs[1].signal.aborted)
  h.jobs[0].resolve()
  h.jobs[1].resolve()
  await setImmediate()
  assert.equal(h.stats.resident,1)
  assert.equal(h.fail,0)
  h.pump(50)
  h.jobs[2].reject(Error('unavailable'))
  await setImmediate()
  h.stream.fail()
  assert.equal(h.fail,1)
  assert(h.stats.failed)
  assert.equal(h.stats.pending,0)
  assert.equal(h.root.children.length,1)
  h.stream.dispose()
  assert.equal(h.root.children.length,0)
})
