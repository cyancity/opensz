import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,PerspectiveCamera,Scene,Vector3} from 'three'
import {registerBox} from '../../collision/world.js'
import {phoneLens} from '../../hand/state.js'
import {benches} from '../../avatar/seats.js'
import {poseNames,gestureNames,carNames,streetPose,roofPose} from '../pose.js'
import {createPresence,names,phrases} from '../presence.js'
import {createCompanions} from './index.js'
import {makeBadge} from './badge.js'
import {carFor} from './vehicle.js'

const start={pos:[-91.55,-195.51],appearance:{look:'library',height:180}}
const foot=()=>streetPose(start)
const peer=(state,id=2)=>({id,state,name:names[id],ping:''})
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' ≠ '+b)
const show=(root,name)=>root.getObjectByName(name)
const view=s=>{
  const camera=new PerspectiveCamera(65,16/9,.01,1000)
  const u=s.scene==='street'?.2:1
  camera.position.set(s.x,s.y+1.5*u,s.z+5*u)
  camera.lookAt(s.x,s.y+1.5*u,s.z)
  return camera
}
function mounted(t,zone='street'){
  const scene=new Scene()
  const m=createCompanions({scene,zone})
  t.after(()=>m.dispose())
  return {scene,m,layer:scene.children[0]}
}

test('room list → actual skinned avatar, yaw and held props at street and terrace scales',t=>{
  const publicHand={bags:5,right:'lemon'}
  const poses=[streetPose(start,null,publicHand),roofPose({x:-2,z:4,yaw:.41},start,publicHand)]
  for(const s of poses){
    const {scene,m}=mounted(t,s.scene)
    const camera=view(s),u=s.scene==='street'?.2:1
    const presence=createPresence(()=>100)
    presence.roster([{id:2,name:1,state:s,online:true}],1)
    m.update(presence.list(s.scene),1/30,camera)
    scene.updateMatrixWorld(true)
    const player=show(scene,'同行 · 角色')
    assert.equal(player.children[0].isSkinnedMesh,true)
    assert.equal(player.children[0].name,'南山书院')
    assert.deepEqual(player.position.toArray(),[s.x,s.y,s.z])
    near(player.rotation.y,s.yaw)
    near(player.scale.y,.01*u)
    const carry=show(scene,'随身物品')
    assert.ok(carry.visible&&show(carry,'左手').visible&&show(carry,'右手').visible)
    assert.ok(carry.matrixWorld.equals(show(player,'spine').matrixWorld))
    const [subject]=m.subjects()
    assert.deepEqual(Object.keys(subject).sort(),['height','visible','x','y','z'])
    near(subject.height,1.8*u,.02*u)
    subject.height=0
    assert.ok(m.subjects()[0].height>0)
    presence.roster([],1)
    m.update(presence.list(s.scene),1/30,camera)
    assert.equal(scene.children[0].children.length,0)
  }
})

test('gestures and meals share the real IK; packets cannot restart a continuous sip',t=>{
  const {scene,m}=mounted(t)
  let s
  const tick=(inputs,n=1)=>{
    s=Object.freeze(streetPose(start,null,inputs))
    for(let i=0;i<n;i++)m.update([peer(s)],.05)
    scene.updateMatrixWorld(true)
    scene.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name))
  }
  tick({bags:5,right:'tea'})
  const actor=show(scene,'同行 · 角色'),kit=show(scene,'随身物品')
  const left=show(kit,'左手'),right=show(kit,'右手')
  const bags=left.children[0].geometry
  const hand=show(actor,'wrist-1'),first=hand.getWorldPosition(new Vector3())
  tick({gesture:'wave',bags:5,right:'tea'},5)
  assert.equal(right.visible,false)
  assert.equal(left.children[0].geometry,bags)
  assert.ok(hand.getWorldPosition(new Vector3()).distanceTo(first)>.06)
  tick({gesture:'heart',bags:5,right:'tea'},6)
  assert.equal(kit.visible,false)
  tick({gesture:'selfie'},5)
  assert.equal(show(actor,'动作 · 手机').visible,true)
  tick({right:'tea',action:'sip'},1)
  assert.equal(show(actor,'动作 · 手机').visible,false)
  const below=right.position.y
  for(let i=0;i<16;i++){
    m.update([peer({...s,pose:i%2})],.05)
  }
  assert.ok(right.position.y>below+20)
  tick({action:'eat'},6)
  assert.ok(show(kit,'饭碗').visible&&show(kit,'筷子').visible)
  assert.ok(!left.visible&&!right.visible)
  tick({action:'eat'},45)
  assert.equal(kit.visible,false)
  tick({right:'phone',action:'photo'},5)
  assert.ok(right.visible&&!show(kit,'筷子').visible)
  tick({})
  assert.equal(kit.visible,false)
  assert.equal(show(scene,'同行 · 角色'),actor)
})

test('seat board, ground sit, roof bench and café use actual seat top heights',t=>{
  const b=benches[0]
  const cases=[
    [streetPose({...start,pos:[b.x,b.z],y:b.floor,yaw:b.yaw},null,{gesture:'sit'}),b.height],
    [streetPose({...start,pos:[0,0]},null,{gesture:'sit'}),0],
    [roofPose({x:-3.618,z:-.31,seat:{}},start),.483],
    [roofPose({x:14,z:4,seat:{}},start),.5015],
  ]
  for(const [s,top] of cases){
    const {scene,m}=mounted(t,s.scene)
    m.update([peer(s)],.04)
    const actor=show(scene,'同行 · 角色')
    const hip=show(actor,'hips').getWorldPosition(new Vector3())
    near(hip.y-s.y-12.47*actor.scale.y,top,.002)
    assert.ok(m.subjects()[0].height<1.55*(s.scene==='street'?.2:1))
  }
})

test('every v1 on-foot action is finite, a height change reuses the skeleton, looking away culls',t=>{
  const {scene,m}=mounted(t)
  const s=foot(),camera=view(s)
  m.update([peer(s)],.03,camera)
  const actor=show(scene,'同行 · 角色')
  for(const [pose,p] of poseNames.entries()){
    if(p==='drive')continue
    const frame={...s,pose,height:143+pose*6,pitch:.55}
    m.update([peer(frame)],.06,camera)
    near(actor.scale.y,frame.height/90000)
    assert.equal(show(scene,'同行 · 角色'),actor)
    assert.ok(m.subjects()[0].height>0)
  }
  for(let gesture=1;gesture<gestureNames.length;gesture++){
    m.update([peer({...s,gesture,left:3,right:2})],.03,camera)
    scene.updateMatrixWorld(true)
    scene.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
  }
  camera.lookAt(s.x,s.y+.3,s.z+10)
  m.update([peer(s)],.05,camera)
  assert.deepEqual(m.subjects(),[])
  assert.equal(show(scene,'同行 #2').visible,false)
  m.update([peer({...s,x:s.x+15})],.04,camera)
  assert.equal(show(scene,'同行 #2'),undefined)
})

test('car/motorcycle whitelist, body scale, pooled geometry, last departure releases resources',t=>{
  const {scene,layer,m}=mounted(t)
  for(const [i,id] of carNames.entries())if(id)assert.equal(carFor(i).id,id)
  assert.equal(carFor(32).id,'city-hatch')
  const car=streetPose(start,{id:'gpt-992-gt3',x:-455,z:-980,y:.05,groundY:.06,yaw:0})
  const batch=[peer(car),peer({...car,x:car.x+.8},3)]
  m.update(batch,.03)
  m.update(batch,.03)
  scene.updateMatrixWorld(true)
  const a=layer.children[0].children[0],b=layer.children[1].children[0]
  assert.deepEqual(a.position.toArray(),[car.x,car.y,car.z])
  assert.deepEqual(m.subjects(),[])
  const box=new Box3().setFromObject(a)
  near(box.min.y,car.y)
  assert.ok(box.max.z-box.min.z>.75&&box.max.z-box.min.z<1.2)
  const body=a.children[0].children
  assert.ok(body.length>1&&body.length<24)
  assert.equal(body[0].geometry,b.children[0].children[0].geometry)
  let released=0
  for(const mesh of body)mesh.geometry.addEventListener('dispose',()=>released++)
  m.update([batch[1]],.03)
  assert.equal(released,0)
  m.update([],.03)
  assert.equal(released,body.length)
  const bike=streetPose(start,{kind:'moto',x:-455,z:-980})
  m.update([peer(bike)],.03)
  scene.updateMatrixWorld(true)
  const bikeBox=new Box3().setFromObject(scene)
  assert.ok(bikeBox.max.z-bikeBox.min.z<.6)
  m.update([peer(foot())],.03)
  assert.equal(m.subjects().length,1)
})

test('wall blocks badge and photo modes remove labels without dropping subjects',t=>{
  const {scene,m}=mounted(t)
  const s=foot(),camera=view(s)
  const step=()=>m.update([peer(s)],.03,camera)
  step()
  const label=show(scene,'同行 · 名牌')
  assert.ok(label.visible&&label.material.depthTest&&!label.material.depthWrite)
  const remove=registerBox({x:s.x,z:s.z+.5,w:.45,d:.06,height:.6})
  try{
    step()
    assert.equal(label.visible,false)
  }finally{remove()}
  step()
  assert.equal(label.visible,true)
  m.setLabelsVisible(false)
  assert.equal(label.visible,false)
  step()
  assert.equal(label.visible,false)
  m.setLabelsVisible(true)
  const previous=phoneLens.active
  try{
    phoneLens.active=true
    step()
    assert.equal(label.visible,false)
    assert.equal(m.subjects().length,1)
  }finally{phoneLens.active=previous}
  step()
  assert.equal(label.visible,true)
})

test('coincident spawn points hide interior geometry, then reveal separate labels on backing away',t=>{
  const {scene,m}=mounted(t)
  const s=foot(),camera=view(s)
  const group=[peer(s),peer(s,3),peer(s,4)]
  for(let i=0;i<3;i++)m.update(group,.03,camera)
  assert.equal(m.subjects().length,3)
  const labels=group.map(p=>show(show(scene,'同行 #'+p.id),'同行 · 名牌'))
  assert.ok(labels.every(o=>o.visible))
  assert.ok(labels[0].center.y>labels[1].center.y&&labels[1].center.y>labels[2].center.y)
  camera.position.set(s.x,s.y+.326,s.z)
  m.update(group,.03,camera)
  assert.deepEqual(m.subjects(),[])
  camera.position.z+=1
  m.update(group,.03,camera)
  assert.equal(m.subjects().length,3)
})

test('badge canvas paints preset name, member ID and ping only when changed',()=>{
  const text=[]
  const c={measureText:()=>({width:88}),beginPath(){},rect(){},fill(){},stroke(){},arc(){},
    clearRect(){},fillText:value=>text.push(value)}
  const b=makeBadge(6,{getContext:()=>c})
  const person={name:names[3],ping:phrases[0],state:foot()}
  const camera=view(person.state)
  b.show(person,camera,.5)
  b.show(person,camera,.5)
  assert.deepEqual(text,[names[3]+' · 6',phrases[0]])
  b.show({...person,name:'私人昵称',ping:'自定义文字'},camera,.6)
  assert.deepEqual(text,[names[3]+' · 6',phrases[0],'同行 · 6'])
  let count=0
  for(const r of [b.root.material.map,b.root.material])r.addEventListener('dispose',()=>count++)
  b.dispose()
  assert.equal(count,2)
})

test('zone, offline, malformed and repeated states cannot leave stale entities or mutate received state',t=>{
  const {scene,m,layer}=mounted(t)
  const s=Object.freeze(foot())
  m.update([peer({...s,scene:'away'}),peer({...s,scene:'roof'},3),peer(null,4),
    peer({...s,x:NaN},5),{...peer(s,6),online:false},peer({...s,right:99},7)],.03)
  assert.equal(layer.children.length,0)
  m.update([peer(s),peer(s)],.03)
  assert.equal(layer.children.length,1)
  const avatar=show(scene,'同行 · 角色').children[0]
  let disposed=0
  for(const item of [avatar.geometry,avatar.material])item.addEventListener('dispose',()=>disposed++)
  m.update([peer({...s,scene:'away'})],.03)
  assert.equal(layer.children.length,0)
  assert.equal(disposed,2)
  m.dispose()
  m.dispose()
  m.update([peer(s)],.03)
  assert.equal(scene.children.length,0)
})
