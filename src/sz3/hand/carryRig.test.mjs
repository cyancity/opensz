import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {gaitState,makeRig,pose,proportions} from '../avatar/skeleton.js'
import {createGestureRig} from '../avatar/gestureRig.js'
import {gesturePose} from '../avatar/gestures.js'
import {createHands} from './state.js'
import {makeMotion,poseHeldArm,sampleAction,firstPersonPose} from './kinematics.js'
import {biteTip} from './shoppingProps.js'
import {propGeometry} from './props.js'
import {fitSleeve,gripGeometry} from './grip.js'
import {makePresentation} from './presentation.js'

const builds=[['female','slim'],['male','athletic'],['female','normal'],['male','normal']]
const kit=(gender,build)=>{
  const size=proportions({gender,build}),rig=makeRig(size),model=new Group()
  model.add(rig.joints.hips)
  model.scale.setScalar(.002)
  return {rig,size,gait:gaitState(),model}
}
const food={item:'bowl',side:'left',action:'eat',duration:100,start:0}
const bite={...food,item:'bite',side:'right'}
const cluster=n=>({...food,item:'bag',action:'lift',pack:Array.from({length:n},()=>({color:'#dd8833'}))})

test('饭碗和筷子跟随各自身形的手腕。取食、送入口与坐姿保持肩肘长度和嘴部接触',()=>{
  const g=createGestureRig(),p=new Vector3(),a=new Vector3(),b=new Vector3(),m=makeMotion()
  for(const [gender,build] of builds)for(const sitting of [false,true]){
    const actor=kit(gender,build),{rig,size,gait}=actor,{spine,head}=rig.joints
    for(let t=0;t<100;t+=2){
      pose(rig,gait,1/60,sitting||t<12?0:4,!sitting&&t>30,{air:!sitting&&t>63&&t<76})
      if(sitting)g.apply(actor,{...gesturePose,id:'sit',weight:1,seat:{height:.09}},.002)
      for(const slot of [food,bite]){
        sampleAction(m,slot,t)
        poseHeldArm(m,actor)
        actor.model.updateMatrixWorld(true)
        const limb=rig.legs[m.side<0?0:1]
        a.copy(spine.worldToLocal(limb.elbow.getWorldPosition(p)))
        b.copy(spine.worldToLocal(limb.wrist.getWorldPosition(p)))
        assert.ok(Math.abs(a.distanceTo(limb.arm.position)-limb.elbow.position.length())<1e-5)
        assert.ok(Math.abs(a.distanceTo(b)-limb.wrist.position.length())<1e-5)
        assert.ok(p.copy(m.point).add(m.offset).distanceTo(b)<1e-5)
        assert.ok(Math.abs(limb.wrist.quaternion.w)>Math.cos(78*Math.PI/360))
        for(let i=0;i<=8;i++){
          p.copy(a).lerp(b,i/8)
          if(p.y> -15&&p.y<38)assert.ok(Math.hypot(p.x/(21*size.chest+6),p.z/(14.4*size.depth+6))>.985)
        }
        if(slot===bite&&m.bite===1){
          const tip=p.fromArray(biteTip).applyQuaternion(m.rotation).add(m.point)
          const lips=a.set(0,5.5,9.58).applyQuaternion(head.quaternion).add(head.position)
          assert.ok(tip.distanceTo(lips)<1e-5)
        }
      }
    }
  }
  g.dispose()
})

test('二至五袋的袋身互不相交，合为一个有界网格。五袋摆动有惯性，坐姿提起不碰长椅',()=>{
  const g=createGestureRig(),v=new Vector3(),m=makeMotion()
  for(let count=2;count<=5;count++){
    const h=cluster(count)
    const geo=propGeometry('bag',null,h.pack)
    const p=geo.attributes.position
    assert.ok(geo.index.count/3<3900)
    assert.equal(geo.groups.length,0)
    assert.equal(p.count%count,0)
    const stride=p.count/count
    let previous=-Infinity
    for(let n=0;n<count;n++){
      let low=Infinity,high=-Infinity
      for(let k=n*stride;k<(n+1)*stride;k++){
        if(p.getY(k)> -15)continue
        low=Math.min(low,p.getX(k))
        high=Math.max(high,p.getX(k))
      }
      assert.ok(low>previous+.55&&high-low>4)
      previous=high
    }
    for(const seat of [null,{height:.09}]){
      const actor=kit('male','athletic'),{rig,size,gait}=actor
      for(let t=0;t<100;t+=10){
        pose(rig,gait,1/60,0)
        g.apply(actor,{...gesturePose,id:'sit',weight:1,seat},.002,1)
        sampleAction(m,h,t)
        m.seated=true
        poseHeldArm(m,actor)
        actor.model.updateMatrixWorld(true)
        assert.ok(Math.abs(rig.legs[1].wrist.quaternion.w)>Math.cos(78*Math.PI/360))
        for(let i=0;i<p.count;i+=3){
          v.fromBufferAttribute(p,i).applyQuaternion(m.rotation).add(m.point).applyMatrix4(rig.joints.spine.matrixWorld)
          assert.ok(v.y>(seat?.height||0)+.002)
          assert.ok(v.x>(size.leg+8.4)*.002)
        }
      }
    }
    geo.dispose()
  }
  const actor=kit('female','normal'),one=makeMotion(),five=makeMotion()
  pose(actor.rig,actor.gait,.05,4,true)
  sampleAction(one,cluster(1),120)
  sampleAction(five,cluster(5),120)
  poseHeldArm(one,actor)
  poseHeldArm(five,actor)
  assert.ok(five.point.y<one.point.y)
  assert.ok(five.rotation.angleTo(one.rotation)>.001)
  g.dispose()
})

test('第一人称四种横竖屏下饭碗、筷子、五袋提物不切近裁面，袖口在屏外',()=>{
  const m=makeMotion(),p=new Vector3()
  for(const slot of [food,bite,cluster(2),cluster(5)]){
    const geometry=propGeometry(slot.item,null,slot.pack)
    const sleeve=gripGeometry(slot.item,slot.side==='right'?-1:1)
    for(const [fov,aspect] of [[72,16/9],[60,390/844],[85,844/390],[101,.365]]){
      const camera=new PerspectiveCamera(fov,aspect,.045,480),proj=camera.projectionMatrix.elements
      for(let t=0;t<100;t+=5){
        sampleAction(m,slot,t)
        firstPersonPose(m,camera,t*15,.98)
        fitSleeve(sleeve,m,camera)
        const pos=geometry.attributes.position
        for(let k=0;k<pos.count;k+=3){
          p.fromBufferAttribute(pos,k).applyQuaternion(m.rotation).add(m.point)
          assert.ok(p.z>camera.near*500)
          assert.ok(Math.abs(p.x*proj[0]/p.z)<1)
        }
        const {anchor,radial,rings}=sleeve.userData.sleeve
        for(let k=0;k<radial;k++){
          p.fromBufferAttribute(sleeve.attributes.position,anchor+rings*radial+k)
            .applyQuaternion(m.rotation).add(m.point)
          assert.ok(p.y*proj[5]/p.z< -1.1)
        }
      }
    }
    geometry.dispose()
    sleeve.dispose()
  }
})

test('切换镜头复用道具，进食时左右手临时改为饭碗筷子，咽下后还原饮品和提袋',()=>{
  const h=createHands(),body=kit('female','slim'),kit3d=makePresentation()
  const camera=new PerspectiveCamera(85,844/390,.045,480)
  const state={camMode:'third'},root=kit3d.root
  const tick=now=>{
    pose(body.rig,body.gait,1/60,0)
    kit3d.frame(h.pose,body,body.model,camera,state,false,[12,4],'#fcdcc5','#5c727e',now,.016)
    root.updateMatrixWorld(true)
    return root.children.filter(a=>a.visible)
  }
  h.receive({id:'lemon'},{},0)
  for(let i=0;i<5;i++)h.receive({id:'zhujiao'},{},i)
  const handles=tick(900)
  const first=handles.map(a=>a.children[0])
  assert.deepEqual(handles.map(a=>a.name),['右手','左手'])
  assert.ok(h.use('eat',1000))
  const meal=tick(1980)
  assert.deepEqual(meal.map(a=>a.name),['饭碗','筷子'])
  const chop=meal[1].children[0].geometry
  assert.equal(chop.drawRange.count,chop.index.count)
  state.camMode='first'
  tick(2450)
  assert.equal(chop.drawRange.count,chop.userData.sticks)
  assert.ok(meal.every(h=>h.children.length===2))
  assert.equal(tick(3500).length,2)
  assert.ok(handles.every((a,i)=>a.visible&&a.children[0]===first[i]))
  kit3d.dispose()
  assert.ok(root.children.every(a=>a.children.length===0))
})
