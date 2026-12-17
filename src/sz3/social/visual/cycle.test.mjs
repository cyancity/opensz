import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {streetPose} from '../pose.js'
import {createCompanions} from './index.js'

const sz={pos:[0,-202],y:.098,yaw:.4,appearance:{look:'library',height:175}}
const riding=streetPose({...sz,cycle:{color:2,lift:0},moving:true})
const find=(root,name)=>root.getObjectByName(name)
const at=(node,x=0,y=0,z=0)=>new Vector3(x,y,z).applyMatrix4(node.matrixWorld)
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' ≠ '+b)
function fixture(t){
  const scene=new Scene()
  const m=createCompanions({scene,zone:'street'})
  t.after(()=>m.dispose())
  const update=(states,dt=.05,camera)=>{
    m.update(states.map((state,id)=>({id:id+2,name:'同行',state})),dt,camera)
    scene.updateMatrixWorld(true)
  }
  return {update,scene,m}
}
function visible(root){
  const meshes=[]
  root.traverseVisible(o=>{if(o.isMesh)meshes.push(o)})
  return meshes
}

test('连续转弯、抬轮和停车时，两手贴把，双脚踩踏板，后轮不离地',t=>{
  const {scene,update,m}=fixture(t)
  let s=riding
  const pt=new Vector3()
  for(let i=0;i<60;i++){
    const yaw=i<28?.4-i*.015:s.yaw
    const r=i<40?.04:0
    s=Object.freeze({...s,yaw,x:s.x+r*Math.sin(yaw),z:s.z+r*Math.cos(yaw),
      pose:r?1:0,gesture:i<10?31:30})
    update([s])
    const bike=find(scene,'同行 · 单车'),model=find(scene,'同行 · 角色')
    assert.deepEqual(bike.position.toArray(),[s.x,s.y,s.z])
    near(bike.rotation.y,yaw)
    assert.ok(bike.quaternion.equals(model.quaternion))
    const front=at(find(bike,'front')),rear=at(find(bike,'rear'))
    assert.ok(rear.y-s.y>.064&&rear.y-s.y<.067)
    if(i===7)assert.ok(front.y-rear.y>.04)
    if(i>=38)near(front.y,rear.y,.0005)
    const bars=find(bike,'steering')
    for(const side of [-1,1]){
      const grip=at(bars,side*24,103,-14)
      const wrist=find(model,'wrist'+side),foot=find(model,'foot'+side)
      assert.ok(at(wrist,-side*2.7,-6.8,.7).distanceTo(grip)<.0002)
      const deck=find(bike,side===1?'pedal-left':'pedal-right')
      if(side<0||i<40)assert.ok(at(foot,0,-10,8.4*.917).distanceTo(at(deck,0,1.4))<.0002)
      if(side===1&&i===59)near(at(foot,0,-10).y,s.y)
    }
    assert.ok(find(model,'head').getWorldDirection(pt).dot(bike.getWorldDirection(new Vector3()))>.94)
    const [subject]=m.subjects()
    assert.ok(subject.visible&&subject.height>.25&&subject.height<.43)
  }
})

test('原角色从购物、自拍切到单车，手持与手势不残留，反复上下车不重建',t=>{
  const {scene,update,m}=fixture(t)
  const bag=streetPose(sz,null,{bags:2,right:'tea'})
  update([bag])
  const kit=find(scene,'随身物品'),actor=find(scene,'同行 · 角色')
  assert.ok(kit.visible)
  update([riding])
  const bike=find(scene,'同行 · 单车'),frame=find(bike,'chassis')
  assert.equal(kit.visible,false)
  update([streetPose(sz,null,{gesture:'selfie'})])
  assert.equal(bike.visible,false)
  const phone=find(actor,'动作 · 手机')
  assert.equal(phone.visible,true)
  update([riding])
  assert.equal(phone.visible,false)
  assert.equal(kit.visible,false)
  for(let i=0;i<30;i++){
    update([bag])
    assert.ok(!bike.visible&&kit.visible)
    update([{...riding,left:i%3}])
    assert.ok(bike.visible&&!kit.visible)
    assert.equal(find(bike,'chassis'),frame)
    assert.equal(find(scene,'同行 · 角色'),actor)
  }
  for(let i=0;i<25;i++)update([bag],.1)
  assert.equal(find(scene,'同行 · 单车'),undefined)
  assert.equal(kit.visible,true)
  update([riding])
  update([streetPose(sz,{id:'city-hatch'})])
  assert.equal(find(scene,'同行 · 单车'),undefined)
  assert.deepEqual(m.subjects(),[])
  // The existing vehicle swap guard permits rebuilding after 320 ms.
  for(let i=0;i<4;i++)update([riding],.1)
  assert.equal(visible(find(scene,'同行 · 单车')).length,7)
})

test('七个骑手独立踩踏，同色共享缓冲与材质，最后离开释放一次',t=>{
  const {scene,update,m}=fixture(t)
  const group=Array.from({length:7},(_,i)=>({...riding,x:i*.35,yaw:0,look:i*3,left:i%3}))
  for(let i=0;i<7;i++)update(group)
  assert.equal(m.subjects().length,7)
  const bikes=group.map((_,i)=>find(find(scene,'同行 #'+(i+2)),'同行 · 单车'))
  const shells=bikes.map(b=>find(b,'chassis'))
  assert.equal(new Set(shells.map(m=>m.geometry)).size,3)
  assert.deepEqual(shells[0].geometry.attributes.color.array,shells[3].geometry.attributes.color.array)
  assert.notDeepEqual(shells[0].geometry.attributes.color.array,shells[1].geometry.attributes.color.array)
  const resources=new Set()
  for(const bike of bikes)for(const mesh of visible(bike)){
    assert.equal(mesh.castShadow,false)
    resources.add(mesh.material)
    resources.add(mesh.geometry)
  }
  assert.equal(resources.size,18)
  let freed=0
  for(const res of resources)res.addEventListener('dispose',()=>freed++)
  const moved=group.map((p,i)=>Object.freeze({...p,z:p.z+.006*i}))
  update(moved)
  for(let i=0;i<7;i++)near(find(bikes[i],'crank').rotation.x,i*.03/.33/2.35)
  update([group[0]])
  assert.equal(freed,0)
  update([])
  assert.equal(freed,resources.size)
  m.dispose()
  assert.equal(freed,resources.size)
})

test('远处单网格与近处细节有滞回，双层都贴合车架，远离后释放',t=>{
  const {scene,update}=fixture(t)
  const camera=new PerspectiveCamera(66,1.7,.01,120)
  const atDistance=(d,s=riding)=>{
    camera.position.set(s.x,s.y+.2,s.z+d*.2)
    camera.lookAt(s.x,s.y+.2,s.z)
    camera.updateMatrixWorld(true)
    update([s],.04,camera)
    return find(scene,'同行 · 单车')
  }
  const bike=atDistance(22)
  const distant=visible(bike)
  assert.equal(distant.length,1)
  const frame=visible(atDistance(18))[0]
  assert.equal(frame,distant[0])
  const range=visible(atDistance(14))
  assert.equal(range.length,7)
  assert.equal(visible(atDistance(18)).length,7)
  const raised={...riding,gesture:31}
  for(let n=0;n<9;n++)atDistance(24,raised)
  const [simple]=visible(bike)
  assert.equal(simple,distant[0])
  assert.ok(simple.rotation.x<-.15)
  const hand=at(find(scene,'wrist1'),-2.7,-6.8,.7)
  assert.ok(hand.distanceTo(at(simple,24/500,103/500,31/500))<.0002)
  let released=0
  for(const mesh of [simple,range[0]])mesh.geometry.addEventListener('dispose',()=>released++)
  assert.equal(atDistance(70),undefined)
  assert.equal(released,2)
})
