import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeDistrict } from './district.js'

// The tests exercise real Three geometry, transforms and draw ranges. Only
// the Canvas2D paint calls are inert, so they also run on a headless CI host.
function setup(t) {
  const original=globalThis.document
  const gradient=()=>({addColorStop(){}})
  const noop=()=>{}
  globalThis.document={createElement(){
    const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient},{get:(obj,key)=>obj[key]??noop})
    return {getContext:()=>ctx}
  }}
  const quality={traffic:3,distance:3,effects:3}
  t.after(()=>{
    if (original===undefined) delete globalThis.document
    else globalThis.document=original
  })
  const district=makeDistrict(quality)
  const camera=new T.PerspectiveCamera(63,16/9,.014,380)
  camera.position.set(9.48,3.7,-15.59)
  const frame=(yaw=.78,pitch=.374)=>{
    camera.lookAt(new T.Vector3(Math.sin(yaw),-Math.tan(pitch),-Math.cos(yaw)).add(camera.position))
    district.update(0,camera)
    return measures(district.group)
  }
  return { ...district, frame, quality, camera }
}

function measures(group) {
  let triangles=0, near=0, far=0, walkers=0, halos=0, pixels=0
  const maps=new Set()
  group.traverseVisible(o=>{
    if (!o.material) return
    const g=o.geometry
    if (o.material.map) maps.add(o.material.map)
    if (o.isPoints) halos+=g.drawRange.count
    else triangles+=(o.isInstancedMesh ? o.count : 1)*Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3
    if (!o.isInstancedMesh) return
    assert.ok(o.count<=o.instanceMatrix.count)
    if (o.name.startsWith('street/near') && o.name.endsWith('/body')) near+=o.count
    if (o.name.startsWith('street/far') && o.name.endsWith('/body')) far+=o.count
    if (o.name==='street/pedestrians') walkers=o.count
  })
  for (const map of maps) pixels+=map.image.width*map.image.height
  return {triangles,near,far,walkers,halos,pixels}
}

test('culling is reversible, leaves a parked view untouched and honours zoom', t=>{
  const {group,frame,update,camera,quality,dispose}=setup(t)
  t.after(dispose)
  update(0)
  const all=measures(group), high=frame()
  assert.ok(high.triangles<all.triangles*.55)
  assert.ok(high.walkers && high.near && !high.far)
  const building=group.children.find(o=>o.isInstancedMesh)
  const source=building.instanceMatrix.array.slice(0,building.count*16)
  const version=building.instanceMatrix.version
  assert.deepEqual(frame(),high)
  assert.equal(building.instanceMatrix.version,version)
  frame(-1.04)
  assert.deepEqual(frame(),high)
  assert.deepEqual(building.instanceMatrix.array.slice(0,source.length),source)
  quality.traffic=1
  const normal=frame()
  camera.fov=32
  camera.updateProjectionMatrix()
  const close=frame()
  assert.ok(close.near/(close.near+close.far)>normal.near/(normal.near+normal.far))
})

test('independent presets recover the high-quality view and release every GPU resource',t=>{
  const {group,frame,quality,dispose}=setup(t)
  const high=frame(), pavement=group.children[0].material
  const original=pavement.map
  let replaced=0
  original.addEventListener('dispose',()=>replaced++)
  quality.traffic=0
  const few=frame()
  assert.ok(few.near && few.far && few.near+few.far<high.near && few.walkers<high.walkers)
  quality.effects=0
  assert.equal(frame().halos,0)
  assert.equal(pavement.map,original)
  quality.distance=0
  const minimum=frame()
  assert.ok(minimum.pixels<high.pixels*.4 && minimum.triangles<high.triangles*.4)
  assert.equal(replaced,1)
  quality.distance=quality.effects=quality.traffic=3
  assert.deepEqual(frame(),high)
  const resources=new Set()
  group.traverse(o=>{
    if (o.isInstancedMesh) resources.add(o)
    if (o.geometry) resources.add(o.geometry)
    if (o.material) resources.add(o.material)
    if (o.material?.map) resources.add(o.material.map)
  })
  for (const resource of resources) resource.addEventListener('dispose',()=>assert.ok(resources.delete(resource)))
  dispose()
  assert.equal(resources.size,0)
})
