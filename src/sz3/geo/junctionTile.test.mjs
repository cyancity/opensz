import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {createTileLoader} from '../../perf/tileGeometry.js'
import {streetStops} from '../roadRules/streetLights.js'
import {U_PER_METER as S} from './scale.js'
import {surfaceZones} from './junctionZones.js'
import {originalLines,originalDash} from './fuhuaPaint.js'

test('旧标线仅在核准路面退让，隔离上层与另一侧远端',()=>{
  for(const zone of surfaceZones){
    const {x,z}=zone
    for(const [name,widths] of Object.entries(zone.roads)){
      const w=widths[0]
      const road={n:name,w,oneway:w===10.5}
      const path=[[x-22,z],[x+22,z]]
      const out=originalLines(road,path)
      assert.equal(out.length,2,name)
      assert.deepEqual(out[0][0],path[0])
      assert.deepEqual(out[1].at(-1),path.at(-1))
      assert.equal(originalDash(road,z,x),false)
      assert.equal(originalDash(road,z,x+85*S),true)
      const raised={...road,layer:1}
      assert.deepEqual(originalLines(raised,path),[path])
      assert.equal(originalDash(raised,z,x),true)
    }
  }
})

test('十二路口实际近、远分片内有连续沥青，白条和横道没有被旧黄线、虚线及底层步道贯穿',async t=>{
  const base=new URL('../../../public/chunks/manifest.json',import.meta.url)
  const {tiles,tileSize}=JSON.parse(await readFile(base))
  const keys=['glass','stone','sig','major','minor','walk','yellow','dash','crown']
  const mats=Object.fromEntries(keys.map(k=>[k,new MeshBasicMaterial()]))
  const load=createTileLoader(base,mats,async url=>new Response(await readFile(url)))
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  const samples=new Map()
  function sample(x,z){
    const id=Math.floor(x/tileSize)+'_'+Math.floor(z/tileSize)
    if(!samples.has(id))samples.set(id,[])
    samples.get(id).push([x,z])
  }
  const stops=streetStops.filter(s=>[11,12,37,53,80,89,52,68,75,78,85,87].includes(s.index))
  assert.equal(stops.length,46)
  for(const s of stops){
    for(const d of [0,2.25,4.35,6,12])for(const m of [-.37,0,.37]){
      sample(s.x+s.fx*S*d-s.fz*s.length*m,s.z+s.fz*S*d+s.fx*s.length*m)
    }
  }
  // 原始两带端点 (492.3,813.4) 的 0.49° 夹角曾露出窄楔形地缝。
  for(const [x,z] of [[486.35,814.93],[485.86,815.072],[485.371,815.214],[484.882,815.356]]){
    sample(x*S,z*S)
  }
  let checked=0
  try{
    for(const [id,points] of samples)for(const lod of [0,1]){
      const row=tiles.find(t=>t.id===id)
      const tile=await load({file:row['lod'+lod],lod},new AbortController().signal)
      try{
        const road=tile.meshes.filter(m=>['major','walk','yellow','dash'].includes(m.name))
        for(const [x,z] of points){
          ray.ray.origin.set(x,1,z)
          const hit=new Set(ray.intersectObjects(road).map(h=>h.object.name))
          assert.deepEqual([...hit],['major'],[id,lod,x/S,z/S,...hit].join())
          checked++
        }
      }finally{tile.dispose()}
    }
  }finally{for(const mat of Object.values(mats))mat.dispose()}
  t.diagnostic('核对 '+samples.size+' 个分片、两档实物 '+checked+' 次')
})
