import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {makeAvatar} from '../avatar/character.js'
import {avatarScale} from '../avatar/appearance.js'
import {gestureList,gesturePose,startGesture,stopGesture,tickGesture} from '../avatar/gestures.js'
import {createGestureRig} from '../avatar/gestureRig.js'
import {createHands} from './state.js'
import {createPortrait} from '../social/portrait/permit.js'
import {framePairSelfie} from '../social/portrait/framing.js'
import {activeStreetPair,createPairPose} from './pairPose.js'

const dt=1/60
const local=b=>[...b.position,...b.quaternion,...b.scale]
const world=b=>b.getWorldPosition(new Vector3())
const forward=b=>b.getWorldDirection(new Vector3())

function fixture(t,appearance={}){
  const actor=makeAvatar(appearance),scale=avatarScale(appearance)
  const actions=createGestureRig(),model=new Group(),body=new Group()
  t.after(()=>{actions.dispose();actor.dispose()})
  model.position.set(-12,.135,7)
  model.rotation.y=2.93
  model.add(body)
  body.scale.setScalar(scale)
  body.add(actor.mesh)
  const camera=new PerspectiveCamera(58,.65,.045,480)
  function aim(yaw=0,y=168){
    camera.position.set(320*Math.sin(yaw),y,320*Math.cos(yaw))
    body.localToWorld(camera.position)
  }
  aim()
  const frame={reduced:{matches:false},photo:true,moving:false,blocked:false,handBusy:false,occupied:false}
  const g={...gesturePose},player={},motion={}
  const lens={active:true,selfie:true,pair:{started:true,valid:()=>true}}
  const apply=createPairPose({frame,gesture:g,player,motion})
  function base(step=dt,speed=0){
    actor.pose(step,speed,!!player.running,motion)
    actions.apply(actor,g,scale)
  }
  const overlay=(step=dt)=>apply(actor,camera,step,activeStreetPair(lens))
  function settle(){
    for(let i=0;i<24;i++){
      base()
      assert.ok(overlay())
    }
  }
  const snapshot=()=>[model,body,actor.mesh,camera,...actor.rig.bones].map(local)
  function unchanged(label){
    const before=snapshot()
    assert.equal(overlay(),false,label)
    assert.deepEqual(snapshot(),before,label)
  }
  return {actor,j:actor.rig.joints,model,body,camera,frame,g,player,motion,lens,base,aim,overlay,settle,unchanged}
}

test('默认正面合影转肩、回头、松肘，原位保留眨眼、鞋底和全部下肢',t=>{
  const {actor,j,model,body,camera,base,overlay}=fixture(t)
  const fixed=[model,body,actor.mesh,camera,j.hips,j.eyes,j.bag,j.tail]
  for(const limb of actor.rig.legs)fixed.push(limb.thigh,limb.shin,limb.foot,limb.wrist,limb.fingers)
  const feet=()=>actor.rig.legs.map(l=>world(l.foot).toArray())
  let blink=false,previous=0
  for(let i=0;i<210;i++){
    base()
    const before=fixed.map(local),soles=feet()
    const baseline=j.spine.rotation.y
    assert.ok(overlay())
    assert.deepEqual(fixed.map(local),before)
    assert.deepEqual(feet(),soles)
    if(j.eyes.scale.y<.2)blink=true
    const turn=Math.abs(j.spine.rotation.y-baseline)
    assert.ok(turn>=previous-1e-8&&turn-previous<.02&&turn<.23)
    previous=turn
  }
  assert.ok(blink&&previous>.18)
  assert.ok(j.head.rotation.y*j.spine.rotation.y<0)
  assert.ok(forward(j.head).angleTo(forward(model))<.025)
  assert.ok(Math.abs(j['elbow1'].rotation.x-j['elbow-1'].rotation.x)>.06)
  assert.ok(Math.abs(world(j['arm1']).y-world(j['arm-1']).y)>.001)
  for(const limb of actor.rig.legs){
    const hand=body.worldToLocal(world(limb.fingers))
    assert.ok(hand.y<85&&Math.hypot(hand.x,hand.z)<28)
  }
})

test('真实双人构图按镜头相对本人的方向回看，父级旋转与身高生效',t=>{
  const {j,model,body,camera,settle}=fixture(t,{gender:'female',build:'slim',height:153})
  const self={...model.position,height:.32,width:.137}
  const friend=Object.freeze({...model.localToWorld(new Vector3(-.23,0,.02)),height:.39,width:.14})
  const view=framePairSelfie({camera,self,partner:friend,yaw:model.rotation.y})
  assert.ok(view.ok,view.status)
  camera.position.copy(view.position)
  camera.lookAt(view.target.x,view.target.y,view.target.z)
  const before=local(camera)
  settle()
  const eye=world(j.eyes),ray=camera.position.clone().sub(eye)
  assert.ok(forward(j.head).angleTo(ray)<.035)
  assert.deepEqual(local(camera),before)
  for(const name of ['knuckles1','knuckles-1','elbow1','elbow-1']){
    const p=world(j[name])
    assert.ok(Math.hypot(p.x-friend.x,p.z-friend.z)>friend.width/2)
    assert.ok(Math.abs(body.worldToLocal(p).x)<25)
  }
})

test('高壮体型的实际蒙皮不扩大站姿半径，仍在全身取景范围内',t=>{
  const {actor,aim,settle,base,overlay}=fixture(t,{build:'athletic',height:200})
  const {mesh}=actor,points=mesh.geometry.attributes.position
  const v=new Vector3(),scale=avatarScale({height:200})
  const radius=.137/2*scale/.002
  function extent(){
    mesh.updateMatrixWorld(true)
    let max=0
    for(let i=0;i<points.count;i++){
      v.fromBufferAttribute(points,i)
      mesh.applyBoneTransform(i,v)
      max=Math.max(max,(v.x*v.x+v.z*v.z)*scale*scale)
    }
    return Math.sqrt(max)
  }
  aim(.21)
  settle()
  for(const yaw of [.21,-.26,.86]){
    aim(yaw)
    base()
    const before=extent()
    assert.ok(overlay())
    const after=extent()
    assert.ok(after<radius,`半径 ${after}，取景半径 ${radius}`)
    assert.ok(after<=before,`原地伸展半径 ${before} → ${after}`)
  }
})

test('跨过镜头中线不换肩，大角度限幅，背面和无效镜头退让',t=>{
  const {j,aim,base,settle,overlay,unchanged}=fixture(t)
  aim(-.18,195)
  settle()
  assert.ok(j.spine.rotation.y>.18&&j.head.rotation.y<-.25&&j.head.rotation.x<0)
  for(const yaw of [-.001,.001,.18]){
    aim(yaw,140)
    base()
    assert.ok(overlay())
    assert.ok(j.spine.rotation.y>.18&&j.head.rotation.x>0)
  }
  for(const yaw of [-1.1,.94,1.2]){
    aim(yaw,520)
    base()
    assert.ok(overlay())
    assert.ok(Math.abs(j.head.rotation.y)<=.701&&Math.abs(j.head.rotation.x)<=.211)
    assert.ok(Math.abs(j.spine.rotation.y)<=.251)
  }
  for(const yaw of [Math.PI,NaN]){
    aim(yaw)
    base()
    unchanged('镜头不可用')
  }
})

test('真实合影许可仅拍摄者同意生效后启用，撤回当帧复原，单人不接管',t=>{
  const {lens,base,settle,unchanged}=fixture(t)
  let view
  const permit=createPortrait({now:()=>1000,clock:()=>1000,next:()=>7,near:()=>true,
    send:()=>true,notify:v=>{view=v}})
  assert.ok(permit.ask())
  lens.pair.valid=()=>permit.allowed(view)
  base()
  unchanged('等待同意')
  permit.receive([2,7,1000,25000])
  const ready=view
  lens.pair.valid=()=>permit.allowed(ready)
  settle()
  permit.receive([3,7,1000,0])
  base()
  unchanged('撤回')
  const pair={started:true,valid:()=>true}
  for(const patch of [{active:false},{selfie:false},{pair:null},{guest:{}},{pair:{...pair,started:false}},
    {pair:{...pair,hint:()=>'有点重叠'}}]){
    Object.assign(lens,{active:true,selfie:true,guest:null,pair},patch)
    unchanged(JSON.stringify(patch))
  }
})

test('全部轮盘动作及其起始帧、坐姿、滑铲、侧身保留原动作骨骼',t=>{
  const {frame,g,base,unchanged}=fixture(t)
  for(const {id} of gestureList){
    assert.ok(startGesture(id,{photo:true},g))
    base()
    unchanged(id+' 起始帧')
    for(let i=0;i<24;i++)tickGesture(dt,frame,g)
    base()
    unchanged(id)
    stopGesture(g)
  }
  for(const patch of [{wheelOpen:true},{seat:{}},{slide:.5},{slideJump:.7},{lean:-.3},{face:0}]){
    Object.assign(g,gesturePose,patch)
    base()
    unchanged(JSON.stringify(patch))
  }
})

test('可见手持、行走和落地余势、减少动画即时退让，隐藏的取景手机不占手',t=>{
  const {frame,player,motion,base,unchanged,settle,j,overlay}=fixture(t)
  const pocket=createHands()
  pocket.use('phone',0)
  function hands(){
    frame.occupied=pocket.pose.item&&!pocket.pose.hidden
  }
  hands()
  base()
  unchanged('手持手机')
  pocket.hide(true)
  hands()
  settle()
  for(const [obj,keys] of [[frame.reduced,['matches']],[frame,['moving','blocked','handBusy','occupied']],
    [player,['running','moving']],[motion,['land','height','air','stun','respawn','queued']]]){
    for(const key of keys){
      obj[key]=true
      base()
      unchanged(key)
      obj[key]=false
    }
  }
  base(dt,1.2)
  unchanged('步态')
  base()
  unchanged('步态余势')
  for(let i=0;i<60;i++)base()
  assert.ok(overlay())
  assert.ok(Math.abs(j.spine.rotation.y)<.005)
})
