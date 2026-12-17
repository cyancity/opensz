import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createVehicleStream, createGaragePlanner, garageSlots, emptyFleet } from './vehicleStream.js'
import { createStandIns, readVehicle, prepareVehicle, vehicleBytes, vehicleUrl, releaseVehicle } from './vehicleStreamAssets.js'

const cars=Array.from({length:12},(_,i)=>({
  id:'vehicle'+i,url:'/base/cars/glb/vehicle'+i+'.glb',bike:i>=9,color:'#babeef',
  dims:i<9?[4250,1810,1470,2490,-1240,[220,44,17]]:[2070,690,1100,1400,-700,[120,70,17]],
}))
const stalls=Array.from({length:11},(_,i)=>[i<4?-8:8.2,-6.4+4*(i%4),0])
const wanted=(i,lod=0)=>({car:cars[i],lod})
const tick=()=>new Promise(resolve=>setImmediate(resolve))

// Resolve requests manually. A decoder may finish after AbortController
// fires, so it deliberately ignores the signal until asked to finish.
function fixture() {
  const jobs=[],released=[],events=[]
  let time=0,snapshot=emptyFleet,closed=0
  const stream=createVehicleStream({
    now:()=>time,
    load:(url,signal)=>new Promise((resolve,reject)=>jobs.push({url,signal,resolve,reject})),
    release:object=>released.push(object),
    measure:object=>object.bytes,
    close:()=>closed++,
    publish:value=>{events.push(value);snapshot=value},
  })
  return {
    jobs,released,events,get state(){return snapshot},get closed(){return closed},
    update:(wanted,budget=100)=>stream.update({wanted,budget}),
    advance:ms=>time+=ms,dispose:stream.dispose,
    commit:(value=snapshot)=>stream.commit(value),
    async complete(i,bytes=8) {
      const object={url:jobs[i].url,bytes}
      jobs[i].resolve(object)
      await tick()
      return object
    },
    async fail(i) {jobs[i].reject(new Error('missing'));await tick()},
  }
}

test('the compressed names preserve the original catalogue base, filename and version',()=>{
  const car={url:'../cars/glb/gpt-r6.glb?v=4#test'}
  for(const [lod,suffix] of [[0,'.glb.gz'],[1,'.lod1.glb.gz'],[2,'.lod2.glb.gz']]) {
    assert.equal(vehicleUrl(car,lod),'../cars/glb/gpt-r6'+suffix+'?v=4#test')
  }
  assert.equal(car.url,'../cars/glb/gpt-r6.glb?v=4#test')
})

test('the requested car is first, parked cars are view-dependent and never request LOD0',()=>{
  const plan=createGaragePlanner(cars)
  const car=cars[10],slots=garageSlots(cars,car,stalls)
  assert.equal(Object.keys(slots).length,11)
  assert.equal(slots[cars[8].id],stalls[8])
  assert.equal(slots[cars[9].id],stalls[9])
  assert.equal(slots[cars[11].id],stalls[10])
  assert.equal(Object.keys(garageSlots(cars,car)).length,0)
  assert.equal(Object.keys(garageSlots(cars,car,stalls.slice(0,2))).length,2)
  const camera=new T.PerspectiveCamera(56,1.7,.014,380)
  camera.position.set(4,.8,-6.4)
  camera.lookAt(8.19,.75,-6.4)
  const base={camera,car,slots,view:'stage',tier:3}
  assert.deepEqual(plan({...base,slots:{}}).wanted,[wanted(10)])
  const first=plan(base)
  assert.equal(first.wanted[0].car,car)
  assert.deepEqual(first.wanted.filter(r=>r.lod===0),[wanted(10)])
  assert.ok(first.wanted.length>1 && first.wanted.length<12)
  assert.ok(first.wanted.slice(1).every(r=>r.lod===2))
  assert.ok(!first.wanted.some(r=>r.car===cars[0]),'behind camera')
  const near=plan({...base,settled:true})
  assert.equal(near.wanted[1].lod,1)
  camera.position.x=2.1
  assert.equal(plan({...base,settled:true}).wanted[1].lod,1,'distance hysteresis')
  camera.position.x=-1
  assert.equal(plan({...base,settled:true}).wanted[1].lod,2)
  assert.equal(plan({...base,view:'city'}).wanted.length,0)
  assert.equal(plan({...base,view:'plot'}).wanted.length,0)
  assert.deepEqual(plan({...base,view:'plot',parkingId:cars[7].id}).wanted,[wanted(7,1)])
  assert.ok(plan({...base,view:'walk',tier:0,settled:true}).wanted.every(r=>r.lod===2))
})

test('only hero loads initially, then two nearby low models, stale decodes never replace the selected car',async()=>{
  const f=fixture()
  const request=[wanted(5),wanted(1,2),wanted(2,2),wanted(3,2)]
  f.update(request);f.update(request)
  assert.equal(f.jobs.length,1)
  assert.equal(f.jobs[0].url,vehicleUrl(cars[5],0))
  const first=await f.complete(0,48)
  assert.equal(f.jobs.length,3)
  assert.ok(f.jobs.slice(1).every(j=>j.url.endsWith('.lod2.glb.gz')))
  assert.equal(f.state.status,'ready')
  f.update([wanted(7)])
  assert.ok(f.jobs[1].signal.aborted && f.jobs[2].signal.aborted)
  assert.equal(f.state.shown,cars[5].id)
  const stale=await f.complete(2)
  assert.equal(f.jobs[3].url,vehicleUrl(cars[7],0))
  f.update([wanted(9)])
  assert.equal(f.jobs[3].signal.aborted,true)
  await f.complete(1)
  assert.equal(f.jobs[4].url,vehicleUrl(cars[9],0))
  const result=await f.complete(4,43)
  const fast=f.state
  assert.equal(f.state.shown,cars[9].id)
  assert.deepEqual(f.state.models,{[cars[9].id]:result})
  assert.ok(!f.released.includes(first),'wait for React commit')
  assert.ok(f.released.includes(stale))
  f.commit(f.events[1])
  assert.ok(!f.released.includes(first),'stale commit must not release visible GLB')
  f.commit()
  assert.ok(f.released.includes(first))
  const obsolete=await f.complete(3)
  assert.ok(f.released.includes(obsolete))
  assert.equal(f.state,fast)
  f.dispose();f.dispose()
  assert.equal(f.closed,1)
  assert.equal(new Set(f.released).size,5)
  assert.equal(f.released.length,5)
})

test('a parked preview stays onscreen until the exact hero replaces it',async()=>{
  const f=fixture()
  f.update([wanted(4),wanted(7,2)])
  await f.complete(0,40)
  const preview=await f.complete(1,3)
  f.update([wanted(7)])
  assert.equal(f.state.shown,cars[7].id)
  assert.equal(f.state.models[cars[7].id],preview)
  assert.equal(f.state.status,'loading')
  const hero=await f.complete(2,50)
  assert.equal(f.state.models[cars[7].id],hero)
  assert.ok(!f.released.includes(preview))
  f.commit()
  assert.ok(f.released.includes(preview))
  assert.ok(f.events.every(e=>e.shown!==cars[7].id||e.models[cars[7].id]))
  f.dispose()
})

test('budget drops offscreen scenes first, rejects excessive upgrades and expires old previews',async()=>{
  const f=fixture()
  f.update([wanted(0),wanted(2,2),wanted(1,2)],65)
  await f.complete(0,52)
  const second=await f.complete(1,6)
  const first=await f.complete(2,6)
  assert.equal(f.state.bytes,64)
  f.advance(50)
  f.update([wanted(0),wanted(2,1)],59)
  f.commit()
  assert.ok(f.released.includes(first))
  assert.equal(f.state.models[cars[2].id],second)
  const tooLarge=await f.complete(3,21)
  assert.ok(f.released.includes(tooLarge))
  assert.equal(f.state.models[cars[2].id],second)
  assert.equal(f.state.bytes,58)
  f.update([wanted(0),wanted(2,1)],59)
  assert.equal(f.jobs.length,4,'do not repeatedly refetch a known over-budget LOD')
  f.update([wanted(0)],59)
  f.advance(2500)
  f.update([wanted(0)],59)
  f.commit()
  assert.ok(f.released.includes(second))
  assert.equal(f.state.bytes,52)
  f.update([wanted(0),wanted(7,2)],30)
  assert.equal(f.jobs.length,4,'the stage takes priority over the pool budget')
  f.dispose()
})

test('missing assets fall back only towards cheaper LODs and are not retried every frame',async()=>{
  const f=fixture()
  const request=[wanted(0),wanted(1,2)]
  f.update(request)
  await f.fail(0)
  await f.fail(1)
  await f.complete(2)
  assert.equal(f.state.status,'fallback')
  await f.fail(3)
  for(let i=0;i<4;i++) f.update(request)
  assert.deepEqual(f.jobs.map(j=>j.url),[
    vehicleUrl(cars[0],0),vehicleUrl(cars[0],1),vehicleUrl(cars[0],2),vehicleUrl(cars[1],2),
  ])
  f.update([wanted(3)])
  for(let i=4;i<=6;i++) await f.fail(i)
  assert.equal(f.state.status,'failed')
  assert.equal(f.state.shown,cars[3].id)
  assert.equal(f.state.models[cars[3].id],undefined)
  f.dispose()
})

test('unmount aborts outstanding fetches and releases the decoder once late parses settle',async()=>{
  const f=fixture()
  f.update([wanted(9)])
  f.dispose()
  assert.equal(f.jobs[0].signal.aborted,true)
  assert.equal(f.closed,0)
  const late=await f.complete(0)
  assert.deepEqual(f.released,[late])
  assert.equal(f.closed,1)
  assert.equal(f.events.length,1)
})

test('the local placeholders cover cars and bikes without loading any other GLBs',()=>{
  const fallback=createStandIns(cars)
  for(const {id,dims} of cars) {
    const mesh=fallback.models[id]
    assert.ok(mesh.isMesh && !mesh.material.map)
    assert.ok(mesh.geometry.attributes.position.count<900)
    const box=new T.Box3().setFromObject(mesh)
    assert.ok(Math.abs(box.min.y)<.001)
    assert.ok(box.max.y<=dims[2]/1000+.01)
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
  }
  fallback.dispose()
})

test('multi-material cars count and dispose each shared buffer, texture and image once',()=>{
  const root=new T.Group(),counts=[0,0,0,0,0]
  const g=new T.BoxGeometry(1,2,4)
  const image={width:512,height:512,close(){counts[4]++}}
  const map=new T.CompressedTexture([{data:new Uint8Array(512)},{data:new Uint8Array(96)}],512,512)
  map.image=image
  const a=new T.MeshPhysicalMaterial({map,transparent:true})
  a.name='Clearcoat'
  const b=new T.MeshStandardMaterial({map,transparent:true})
  const c=new T.MeshStandardMaterial({transparent:true})
  root.add(new T.Mesh(g,[a,b,c]),new T.Mesh(g,a))
  ;[g,a,b,map].forEach((object,i)=>object.addEventListener('dispose',()=>counts[i]++))
  prepareVehicle(root)
  assert.equal(a.clearcoat,1)
  assert.equal(a.transparent,false)
  assert.equal(c.depthWrite,false)
  assert.equal(root.position.y,1)
  const bufferBytes=[...Object.values(g.attributes),g.index].reduce((s,a)=>s+a.array.byteLength,0)
  assert.equal(vehicleBytes(root),bufferBytes+608)
  releaseVehicle(root)
  assert.deepEqual(counts,[1,1,1,1,1])
})

test('a shared binary reader decodes the file before GLTFLoader, HTML fallbacks never reach the parser',async t=>{
  const glb=new Uint8Array(12)
  glb.set([103,108,84,70])
  const controller=new AbortController()
  const url=vehicleUrl(cars[0],0)
  let requests=0,decoded=0,parses=0
  t.mock.method(globalThis,'fetch',async (path,options)=>{
    assert.equal(path,url)
    assert.equal(options.signal,controller.signal)
    return requests++?new Response('<html>',{headers:{'Content-Type':'text/html'}}):new Response(new Uint8Array([31,139]))
  })
  const read=async response=>{
    decoded++
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()),new Uint8Array([31,139]))
    return glb.buffer
  }
  const loader={async parseAsync(bytes,base){
    parses++
    assert.equal(base,'/base/cars/glb/')
    assert.equal(bytes,glb.buffer)
    return {scene:new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())}
  }}
  const mesh=await readVehicle(loader,url,controller.signal,read)
  assert.equal(mesh.position.y,.5)
  releaseVehicle(mesh)
  await assert.rejects(readVehicle(loader,url,controller.signal,read),/No vehicle model/)
  assert.equal(parses,1)
  assert.equal(decoded,1)
})
