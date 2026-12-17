import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {MeshBasicMaterial, Raycaster, Vector3} from 'three'
import {createTileLoader} from '../../perf/tileGeometry.js'
import {streetStops} from '../roadRules/streetLights.js'
import {fuhuaPaint} from './fuhuaPaint.js'
import {U_PER_METER as S} from './scale.js'

test('金田路口实际发布分片保留沥青、在白线前结束中线，无烘焙底层步道或路面裂缝',async()=>{
  const base=new URL('../../../public/chunks/manifest.json',import.meta.url)
  const {tiles}=JSON.parse(await readFile(base))
  const row=tiles.find(t=>t.id==='0_-1')
  const keys=['glass','stone','sig','major','minor','walk','yellow','dash','crown']
  const mats=Object.fromEntries(keys.map(k=>[k,new MeshBasicMaterial()]))
  const load=createTileLoader(base,mats,async url=>new Response(await readFile(url)))
  const east=streetStops.find(s=>s.name.includes('福华路')&&s.name.includes('金田路')&&s.fx>.9)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  const paint=fuhuaPaint()
  const near=paint.dashes.filter(p=>p.x>270*S&&p.x<305*S&&p.z>-446*S&&p.z< -422*S)
  assert.ok(near.length>=4)
  const line=paint.lines.find(p=>p.at(-1)[0]>300*S&&p.at(-1)[0]<307*S)
  const [x1,z1]=line.at(-1),[x0,z0]=line.at(-2)
  try{
    for(const lod of [0,1]){
      const tile=await load({file:row['lod'+lod],lod},new AbortController().signal)
      function hits(x,z){
        ray.ray.origin.set(x,1,z)
        return ray.intersectObjects(tile.meshes).map(h=>h.object.name)
      }
      try{
        // 原底层步道误压对向车道的点、福华路西行停止线处折线接缝。
        for(const [x,z] of [[10,-452],[65,-451],[77,-453],[375.502,-460.477]]){
          const at=hits(x*S,z*S)
          assert.ok(at.includes('major'),[lod,x,z,at].join())
          assert.ok(!at.includes('walk'),[lod,x,z,at].join())
        }
        for(const d of [0,2,6,12,23,35,45,60]){
          const x=east.x+d*S*east.fx,z=east.z+d*S*east.fz
          const at=hits(x,z)
          assert.ok(at.includes('major')&&!at.includes('walk')&&!at.includes('yellow'),[lod,d,at].join())
        }
        if(lod===0){
          assert.ok(hits((x0+x1)/2,(z0+z1)/2).includes('yellow'))
          for(const p of near)assert.ok(hits(p.x,p.z).includes('dash'))
        }
      }finally{tile.dispose()}
    }
  }finally{for(const mat of Object.values(mats))mat.dispose()}
})
