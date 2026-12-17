import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { isPrivateVehicle, loadPrivateVehicle, openPrivatePack } from './privateVehicles.js'
import cars from './publicModels.js'
import { createVehicleStream } from './vehicleStream.js'
import { proceduralVehicle, releaseVehicle } from './vehicleStreamAssets.js'

function sample(edit=()=>{}) {
  const positions=new Float32Array([-1,0,-2,1,0,-2,0,1.5,2])
  const document={
    asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    accessors:[{bufferView:0,type:'VEC3',componentType:5126,count:3,min:[-1,0,-2],max:[1,1.5,2]}],
    bufferViews:[{buffer:0,byteLength:positions.byteLength}],buffers:[{byteLength:positions.byteLength}],
  }
  edit(document)
  const text=JSON.stringify(document)
  const data=Buffer.from(text.padEnd(Math.ceil(text.length/4)*4,' '))
  const header=Buffer.alloc(20),bin=Buffer.alloc(8)
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+data.length+positions.byteLength,8)
  header.writeUInt32LE(data.length,12);header.write('JSON',16)
  bin.writeUInt32LE(positions.byteLength,0);bin.write('BIN',4)
  return new File([header,data,bin,positions],'car.glb')
}

const manifest=car=>new File([JSON.stringify({version:1,cars:[{id:'car',...car}]})],'pack.json')
const tick=()=>new Promise(resolve=>setImmediate(resolve))

test('主动选择本地模型，清单可选，不继承文件名、身份、购买或 URL',async()=>{
  const [basic]=await openPrivatePack([sample()])
  assert.equal(basic.title,'本地车辆 01')
  assert.deepEqual(basic.dims.slice(0,3),[4000,2000,1500])
  const [car]=await openPrivatePack([manifest({title:'小车',color:'#8765ab'}),sample()])
  assert.ok(isPrivateVehicle(car))
  assert.equal(car.title,'小车')
  for(const key of ['url','owner','build','invincible','plate','file'])assert.ok(!(key in car))
  assert.ok(Object.isFrozen(car)&&Object.isFrozen(car.dims))
  await assert.rejects(loadPrivateVehicle({...car}))
  await assert.rejects(loadPrivateVehicle(car,AbortSignal.abort()))
})

test('拒绝外部资源、未知扩展、脚本、循环引用和越界缓冲区',async()=>{
  for(const edit of [
    d=>d.buffers[0].uri='https://example.invalid/a.bin',
    d=>d.images=[{uri:'file:///vehicle.png'}],
    d=>d.nodes[0].extensions={UNKNOWN:{}},
    d=>d.nodes[0].extras={script:'ignored'},
    d=>d.nodes[0].children=[0],
    d=>d.accessors[0].count=1e9,
    d=>d.bufferViews[0].byteOffset=999,
    d=>d.images=[{mimeType:'image/svg+xml',bufferView:0}],
  ])await assert.rejects(openPrivatePack([sample(edit)]))
  for(const row of [{url:'x'},{id:'../car'},{owner:'a'},{title:'<img>'},{dims:[0,0,0,0,0]}])
    await assert.rejects(openPrivatePack([manifest(row),sample()]))
  await assert.rejects(openPrivatePack([sample(),sample()]))
  await assert.rejects(openPrivatePack([new File(['bad'],'car.glb')]))
})

test('车位转上展台复用本地模型，失效副本不会去网络下载',async()=>{
  const [car]=await openPrivatePack([sample()])
  let status,network=0
  const pool=createVehicleStream({load(){network++;throw Error()},publish:s=>{status=s}})
  const display=(car,lod)=>pool.update({wanted:[{car,lod}],budget:32*1024*1024})
  display(car,2)
  await tick()
  const original=status.models[car.id]
  assert.ok(original?.isGroup)
  display(car,0)
  assert.equal(status.status,'ready')
  assert.equal(status.models[car.id],original)
  display({...car,id:'local:5',url:'forbidden.glb'},0)
  await tick()
  assert.equal(status.status,'failed')
  assert.equal(network,0)
  pool.dispose()
})

test('通用车型具有独立四轮、正确驾驶尺度和无署名的本地展台模型',()=>{
  assert.equal(cars.length,2)
  for(const car of cars) {
    assert.ok(car.procedural&&!car.hero&&!car.invincible&&!car.owner&&!car.url)
    const root=car.buildTraffic(T)
    assert.equal(root.userData.wheels.length,4)
    assert.equal(root.userData.wheels.filter(w=>w.position.z>0).length,2)
    const size=new T.Box3().setFromObject(root,true).getSize(new T.Vector3())
    assert.ok(size.z>4&&size.z<5&&size.y>1.4&&size.y<1.7)
    releaseVehicle(root)
    for(const lod of [0,2]) {
      const scene=proceduralVehicle(car,lod)
      assert.ok(scene.children.length>0&&scene.children.length<20)
      releaseVehicle(scene)
    }
  }
})
