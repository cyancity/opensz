// node --single-threaded --test --test-concurrency=1 tools/cityTiles/verify.test.mjs
// Only reads the generated payloads. Uses the same loader and decoder as the
// client, with no canvas, network, WebGL context or running development server.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { MeshBasicMaterial, Matrix4, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { BUCKETS, cityGeometry, partition, TILE } from './geometry.mjs'
import { createTileLoader } from '../../src/perf/tileGeometry.js'
import { U_PER_METER as S } from '../../src/sz3/geo/scale.js'
import osm from '../../src/sz/futian-osm.json' with {type:'json'}

const root=new URL('../../public/chunks/',import.meta.url)
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const inside=([x,,z],[u,v,s,t])=>x>=u && x<=s && z>=v && z<=t
const area=(a,b,c)=>Math.hypot(
  (b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),
  (b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),
  (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2

test('跨四格的路面保留面积、绕序和连续纹理，恰压网格线的墙只归一格',()=>{
  const flat=(x,z)=>[x,.05,z,0,1,0,x/8,z/8]
  const original=[flat(-8,-8),flat(-8,12),flat(12,-8)]
  const tiles=new Map()
  partition(tiles,'major',3,original)
  assert.equal(tiles.size,4)
  let total=0
  const origin=new Set()
  for(const {id,bounds,buckets} of tiles.values())for(const {a,b,c} of buckets.major){
    const winding=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])
    assert.ok(winding>0)
    total+=area(a,b,c)
    for(const v of [a,b,c]){
      assert.ok(inside(v,bounds))
      assert.equal(v[6],v[0]/8)
      assert.equal(v[7],v[2]/8)
      if(!v[0] && !v[2])origin.add(id)
    }
  }
  assert.equal(origin.size,4)
  assert.equal(total,area(...original))
  const wall=new Map()
  partition(wall,'stone',3,[[0,0,2],[0,6,2],[0,6,5]])
  assert.deepEqual([...wall.keys()],['0_0'])
  assert.equal(wall.get('0_0').buckets.stone.length,1)
})

function verifyInstance(mesh,spots,id) {
  assert.ok(mesh.isInstancedMesh)
  assert.equal(mesh.count,spots.length)
  const dash=mesh.name==='dash', matrix=mesh.instanceMatrix.array
  assert.equal(mesh.geometry.index.count,dash?6:144)
  if(dash){
    const {position:p,normal:n}=mesh.geometry.attributes
    assert.equal(p.count,4)
    for(let i=0;i<p.count;i++){
      assert.equal(n.getY(i),1)
      assert.equal(p.getY(i),p.getY(0))
    }
  }
  for(let i=0;i<spots.length;i++){
    const [x,y,z,yaw]=spots[i],k=i*16
    if(matrix[k+12]!==Math.fround(x)||matrix[k+13]!==Math.fround(y)||matrix[k+14]!==Math.fround(z))
      assert.fail(id+' instance translation '+i)
    const width=dash?Math.cos(yaw):Math.min(2.2,.7+y/60)
    const forward=dash?Math.sin(yaw):0
    if(Math.abs(matrix[k]-width)>1e-5 || Math.abs(matrix[k+10]-width)>1e-5 ||
      Math.abs(matrix[k+8]-forward)>1e-5 || Math.abs(matrix[k+2]+forward)>1e-5 || matrix[k+5]!==1)
      assert.fail(id+' instance orientation '+i)
  }
}

function verifyGeometry(mesh,source,lod,tile) {
  const {index,attributes}=mesh.geometry
  const {position:p,normal:n,uv,_facade:f}=attributes
  const facade=['stone','glass','sig'].includes(mesh.name)
  assert.equal(!!f,facade)
  assert.equal(!!uv,!lod||!facade)
  if(f)assert.equal(f.itemSize,4)
  const matches=(i,v)=>p.getX(i)===v[0] && p.getY(i)===v[1] && p.getZ(i)===v[2] &&
    n.getX(i)===v[3] && n.getY(i)===v[4] && n.getZ(i)===v[5] &&
    (!uv || (uv.getX(i)===v[6] && uv.getY(i)===v[7])) &&
    (!f || (f.getX(i)===v[8] && f.getY(i)===v[9] && f.getZ(i)===v[10] && f.getW(i)===v[11]))
  let cursor=0
  for(const {a,b,c,mask} of source){
    if(!(mask&(1<<lod)))continue
    if(!lod && (!inside(a,tile.bounds)||!inside(b,tile.bounds)||!inside(c,tile.bounds)||!(area(a,b,c)>0)))
      assert.fail(tile.id+' out of range or degenerate face')
    // Meshopt may rotate each triangle's three indices. A winding reversal,
    // a duplicated or missing face, or a change in any vertex field must fail.
    const u=index.getX(cursor++),v=index.getX(cursor++),w=index.getX(cursor++)
    if(!(matches(u,a) && matches(v,b) && matches(w,c)) &&
       !(matches(v,a) && matches(w,b) && matches(u,c)) &&
       !(matches(w,a) && matches(u,b) && matches(v,c)))
      assert.fail(tile.id+' L'+lod+' '+mesh.name+' mismatch at face '+(cursor/3-1))
  }
  assert.equal(index.count,cursor)
}

// 独立取原始双幅折线的横断面，不使用烘焙器的配对或排线结果。
const yitian=osm.roads.filter(r=>r.n==='益田路'&&r.w===28&&!r.layer&&!r.bridge&&!r.tunnel)
function axesAt(z){
  const xs=[]
  for(const {p} of yitian)for(let i=1;i<p.length;i++){
    const [a,u]=p[i-1],[b,v]=p[i]
    if(z>=Math.min(u,v)&&z<Math.max(u,v))xs.push(a+(b-a)*(z-u)/(v-u))
  }
  assert.equal(xs.length,2)
  return xs.sort((a,b)=>a-b)
}

test('益田路南行实片跨旧接缝和分片边界，单黄线居中、两侧白线等距贴地',async t=>{
  const {tiles}=JSON.parse(readFileSync(new URL('manifest.json',root)))
  const mat=new MeshBasicMaterial()
  t.after(()=>mat.dispose())
  const materials=Object.fromEntries([...BUCKETS,'dash','crown'].map(k=>[k,mat]))
  const load=createTileLoader(root,materials,async url=>new Response(readFileSync(url)))
  const edges=[],rows=new Map()
  for(const id of ['-1_-2','-1_-1']){
    const file=tiles.find(tile=>tile.id===id).lod0
    const tile=await load({file,lod:0},new AbortController().signal)
    t.after(()=>tile.dispose())
    const bucket=name=>tile.meshes.find(m=>m.name===name)
    // GLB 内记录的是编码高度，必须检查 bindTile 平移后的世界顶点。
    const ground=bucket('major').geometry.attributes.position.getY(0)
    const height=y=>{
      const mm=(y-ground)/S*1000
      assert.ok(mm>0&&mm<=6,id+' 标线离地 '+mm+' mm')
    }
    const {index,attributes:{position:p}}=bucket('yellow').geometry
    for(let i=0;i<index.count;i++){
      const a=index.getX(i),b=index.getX(i%3===2?i-2:i+1)
      height(p.getY(a))
      edges.push([p.getX(a)/S,p.getZ(a)/S,p.getX(b)/S,p.getZ(b)/S])
    }
    const mesh=bucket('dash'),matrix=new Matrix4(),point=new Vector3()
    const positions=mesh.geometry.attributes.position
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const x=matrix.elements[12]/S,z=matrix.elements[14]/S
      if(z< -600||z> -470||Math.abs(x+358)>20)continue
      for(let j=0;j<positions.count;j++)height(point.fromBufferAttribute(positions,j).applyMatrix4(matrix).y)
      if(!rows.has(z))rows.set(z,[])
      rows.get(z).push(x)
    }
  }
  let previous
  for(let z=-600;z<=-470;z++){
    const xs=[]
    for(const [a,u,b,v] of edges){
      if(z<Math.min(u,v)||z>=Math.max(u,v))continue
      const x=a+(b-a)*(z-u)/(v-u)
      if(Math.abs(x+358)<20)xs.push(x)
    }
    const lo=Math.min(...xs),hi=Math.max(...xs),mid=(lo+hi)/2
    const [west,east]=axesAt(z)
    assert.ok(Math.abs(hi-lo-.24)<.002,'黄线缺失或分叉 z='+z)
    assert.ok(Math.abs(mid-(west+east)/2)<.01,'黄线偏心 z='+z)
    if(previous!==undefined)assert.ok(Math.abs(mid-previous)<.1,'黄线跳变 z='+z)
    previous=mid
  }
  const stations=[...rows.keys()].sort((a,b)=>a-b)
  assert.equal(stations.length,9)
  for(const [i,z] of stations.entries()){
    if(i)assert.ok(z-stations[i-1]>15&&z-stations[i-1]<17,'纵向节距 z='+z)
    const [west,east]=axesAt(z),mid=(west+east)/2
    for(const sign of [-1,1]){
      const offsets=rows.get(z).map(x=>sign*(x-mid)).filter(d=>d>0).sort((a,b)=>a-b)
      assert.equal(offsets.length,4,'半幅缺线或重复 z='+z)
      for(const [j,d] of offsets.entries()){
        const width=d-(offsets[j-1]??0)
        assert.ok(width>3.8&&width<4.3,'横向间距 z='+z)
        assert.ok(Math.abs(d-(east-west)/2)>1.4,'白线压巡航轴 z='+z)
      }
    }
  }
  t.diagnostic('131 个黄线断面，'+stations.length+' 排双侧虚线，含 z=-545、-500 m')
})

test('逐文件解压并复核 Three.js 实际读取的所有层级、面和实例',async()=>{
  const manifest=JSON.parse(readFileSync(new URL('manifest.json',root),'utf8'))
  assert.equal(manifest.version,1)
  assert.equal(manifest.tileMeters,500)
  assert.equal(manifest.tileSize,TILE)
  assert.equal(manifest.preview,false,'完整性检查需生成全图')
  const {tiles,stats}=cityGeometry()
  assert.equal(manifest.tiles.length,tiles.size)
  const total=Array.from({length:3},()=>({files:0,bytes:0,triangles:0}))
  let crowns=0,dashes=0
  for(const row of manifest.tiles) {
    const tile=tiles.get(row.id)
    assert.ok(tile && row.id===row.ix+'_'+row.iz,'重复或未知格 '+row.id)
    tiles.delete(row.id)
    assert.deepEqual(row.bounds,tile.bounds)
    for(let lod=0;lod<3;lod++){
      const expected=new Set(Object.keys(tile.buckets).filter(k=>tile.buckets[k].some(t=>t.mask&(1<<lod))))
      if(!lod)for(const k of ['dash','crown'])if(tile[k].length)expected.add(k)
      const file=row['lod'+lod]
      if(!expected.size){assert.equal(file,null);continue}
      assert.equal(file.url,tile.id+'.lod'+lod+'.glb.gz')
      const bytes=readFileSync(new URL(file.url,root))
      assert.equal(bytes.length,file.bytes)
      const raw=gunzipSync(bytes)
      const data=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)
      const {scene,parser}=await loader.parseAsync(data,'')
      assert.ok(parser.json.extensionsRequired.includes('EXT_meshopt_compression'))
      let triangles=0
      for(const mesh of scene.children){
        assert.equal(mesh.name,mesh.userData.bucket)
        assert.ok(expected.delete(mesh.name),tile.id+' extra bucket '+mesh.name)
        if(mesh.name==='dash'||mesh.name==='crown'){
          verifyInstance(mesh,tile[mesh.name],tile.id)
          if(mesh.name==='dash')dashes+=mesh.count
          else crowns+=mesh.count
        } else verifyGeometry(mesh,tile.buckets[mesh.name],lod,tile)
        triangles+=mesh.geometry.index.count/3*(mesh.isInstancedMesh?mesh.count:1)
        mesh.geometry.dispose()
        mesh.material.dispose()
        if(mesh.isInstancedMesh)mesh.dispose()
      }
      assert.equal(expected.size,0)
      assert.equal(triangles,file.triangles)
      total[lod].triangles+=triangles
      total[lod].bytes+=bytes.length
      total[lod].files++
    }
  }
  assert.equal(tiles.size,0)
  assert.equal(crowns,stats.crowns)
  assert.equal(dashes,stats.dashes)
  console.log({buildings:stats.buildings,roads:stats.roads,crowns,dashes})
  console.table(total)
})
