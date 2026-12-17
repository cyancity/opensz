import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Quaternion,Raycaster,Vector3} from 'three'
import {avatarScale} from '../avatar/appearance.js'
import {makeAvatar} from '../avatar/character.js'
import {gaitState,makeRig,pose,proportions} from '../avatar/skeleton.js'
import {canShowHand,firstPersonPose,handSide,makeMotion,mouthContact,poseHeldArm,sampleAction} from './kinematics.js'
import {propGeometry} from './props.js'
import {fitSleeve,gripGeometry} from './grip.js'
import {makePresentation} from './presentation.js'

const items=['tea','coffee','bag','phone']
const actions=[['tea','receive'],['tea','sip'],['coffee','sip'],['tea','shake'],
  ['bag','lift'],['bag','receive'],['phone','phone'],['phone','photo']]
const close=(a,b,epsilon=1e-5)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b)
function avatar(gender,build,height){
  const size=proportions({gender,build})
  const rig=makeRig(size),gait=gaitState(),model=new Group()
  model.add(rig.joints.hips)
  model.scale.setScalar(avatarScale({height}))
  model.position.set(37.2,.083,-4.9)
  model.rotation.y=-.78
  return {size,rig,gait,model}
}

test('only a valid walking item is visible and action timing is frame-independent',()=>{
  assert.equal(handSide('tea'),-1)
  assert.equal(handSide('bag'),1)
  assert.equal(handSide('phone','left'),1)
  for(const h of [{item:null},{item:'invalid'},{item:'tea',hidden:true}]){
    assert.equal(canShowHand(h,false,false),false)
  }
  const hands={item:'tea',action:'sip',start:500,duration:1500}
  assert.equal(canShowHand(hands,true,false),false)
  assert.equal(canShowHand(hands,false,{}),false)
  const m=makeMotion()
  for(const [now,expected] of [[400,0],[500,0],[1250,1],[2000,0],[8000,0]]){
    assert.equal(sampleAction(m,hands,now).sip,expected)
  }
  assert.equal(sampleAction(m,{...hands,item:'bag'},1250).sip,0)
  assert.equal(sampleAction(m,{...hands,duration:0},500).sip,0)
  assert.equal(sampleAction(m,{...hands,action:'shake'},850).wave!==0,true)
})

test('both hands keep a rigid two-link reach and clear the torso and legs across builds and locomotion',()=>{
  const v=new Vector3(),e=new Vector3(),w=new Vector3(),q=new Quaternion()
  for(const [gender,build,height] of [['female','slim',150],['male','athletic',200],['female','normal',166],['male','normal',180]]){
    for(const side of ['left','right'])for(const [item,action] of actions){
      const actor=avatar(gender,build,height)
      const {rig,gait,model,size}=actor,{spine,head}=rig.joints
      const limb=rig.legs[side==='left'?1:0],other=rig.legs[side==='left'?0:1]
      const m=makeMotion(),hands={item,action,side,start:0,duration:100}
      for(let t=0;t<100;t+=2){
        pose(rig,gait,1/60,t<14?0:4,t>=30,{air:t>=64&&t<78})
        q.copy(other.arm.quaternion)
        sampleAction(m,hands,t)
        poseHeldArm(m,actor)
        model.updateMatrixWorld(true)
        close(q.angleTo(other.arm.quaternion),0)
        e.copy(spine.worldToLocal(limb.elbow.getWorldPosition(v)))
        w.copy(spine.worldToLocal(limb.wrist.getWorldPosition(v)))
        close(e.distanceTo(limb.arm.position),limb.elbow.position.length())
        close(e.distanceTo(w),limb.wrist.position.length())
        close(m.point.clone().add(m.offset).distanceTo(w),0)
        assert.ok(Math.abs(limb.wrist.quaternion.w)>Math.cos(78*Math.PI/360))
        // Conservative swept forearm, using chest radii plus a 6 cm sleeve.
        for(let k=0;k<=8;k++){
          v.copy(e).lerp(w,k/8)
          if(v.y>-15&&v.y<38){
            assert.ok(Math.hypot(v.x/(21*size.chest+6),v.z/(14.4*size.depth+6))>.985)
          }
        }
        if(m.sip===1){
          const contact=mouthContact(v,item).applyQuaternion(m.rotation).add(m.point)
          const lips=w.set(0,5.5,9.58).applyQuaternion(head.quaternion).add(head.position)
          close(contact.distanceTo(lips),0)
        }
        if(item==='bag'){
          for(const x of [-7.25,7.25])for(const z of [-11,11])for(const y of [-34,-12]){
            v.set(x,y,z).applyQuaternion(m.rotation).add(m.point)
            model.worldToLocal(spine.localToWorld(v))
            // Outer edge of a trouser leg (including the running lateral sway).
            assert.ok(m.side*v.x>size.leg+8.4)
            assert.ok(v.y>15)
          }
        }
      }
    }
  }
})

test('jacket and upper arm leave the carried cup and straw visible from the normal rear camera',()=>{
  const ray=new Raycaster(),v=new Vector3(),m=makeMotion()
  for(const [gender,build] of [['female','slim'],['male','normal'],['male','athletic']]){
    const actor=makeAvatar({gender,build,bag:true})
    try{
      const scale=avatarScale({gender,build})
      const camera=new Vector3(0,167.2+(-.02+1.55*Math.sin(.105))/scale,-1.55*Math.cos(.105)/scale)
      for(const side of ['left','right']){
        actor.pose(1/60,0)
        sampleAction(m,{item:'tea',side},0)
        poseHeldArm(m,actor)
        actor.mesh.updateMatrixWorld(true)
        for(const height of [0,6,12]){
          v.set(0,height,0).applyQuaternion(m.rotation).add(m.point)
          actor.rig.joints.spine.localToWorld(v)
          ray.far=v.distanceTo(camera)-4
          ray.set(camera,v.sub(camera).normalize())
          assert.equal(ray.intersectObject(actor.mesh,false).length,0,[gender,build,side,height].join(' '))
        }
      }
    }finally{actor.dispose()}
  }
})

test('first person fits desktop, phone portrait and landscape without near-plane clipping or blocking aim',()=>{
  const point=new Vector3(),m=makeMotion()
  for(const item of items){
    const geometry=propGeometry(item)
    const p=geometry.attributes.position
    for(const [fov,aspect] of [[72,16/9],[91,390/844],[60,390/844],[85,844/390],[90,3/4]]){
      const camera=new PerspectiveCamera(fov,aspect,.045,480)
      const proj=camera.projectionMatrix.elements
      for(const side of ['left','right']){
        sampleAction(m,{item,side,action:null},0)
        firstPersonPose(m,camera,0)
        let low=1,high=-1
        for(let i=0;i<p.count;i++){
          point.fromBufferAttribute(p,i).applyQuaternion(m.rotation).add(m.point)
          assert.ok(point.z>camera.near*500)
          const x=m.side*point.x*proj[0]/point.z,y=point.y*proj[5]/point.z
          assert.ok(x>.12&&x<.98)
          low=Math.min(low,y)
          high=Math.max(high,y)
        }
        assert.ok(low>-1.04&&high<.09&&high-low>.21,[item,aspect,low,high].join(' '))
      }
    }
    geometry.dispose()
  }
})

test('the entire first-person sleeve cap stays beyond the frame for both hands throughout each action',()=>{
  const m=makeMotion(),v=new Vector3()
  const cameras=[[72,16/9],[91,390/844],[60,390/844],[85,844/390],[90,3/4],[105,32/9],[55,4/3],[101,.365]]
    .map(([fov,aspect])=>new PerspectiveCamera(fov,aspect,.045,480))
  for(const [item,action] of [...actions,['coffee','shake'],['coffee','receive']]){
    for(const side of ['left','right']){
      const hands={item,action,side,start:0,duration:100}
      const geometry=gripGeometry(item,handSide(item,side))
      const {anchor,radial,rings}=geometry.userData.sleeve
      const {position,normal}=geometry.attributes
      const fixed=position.array.slice(0,(anchor+radial)*3)
      for(const camera of cameras){
        const proj=camera.projectionMatrix.elements
        for(let step=0;step<=100;step++){
          sampleAction(m,hands,step)
          firstPersonPose(m,camera,step*15,1)
          fitSleeve(geometry,m,camera)
          for(let r=0;r<=rings;r++)for(let j=0;j<radial;j++){
            v.fromBufferAttribute(position,anchor+r*radial+j).applyQuaternion(m.rotation).add(m.point)
            const x=v.x*proj[0]/v.z,y=v.y*proj[5]/v.z
            if(r===rings)assert.ok(y< -1.1)
            if(Math.abs(x)<1&&Math.abs(y)<1)assert.ok(v.z>camera.near*500)
            assert.ok(Number.isFinite(x+y))
          }
        }
      }
      assert.deepEqual(position.array.subarray(0,fixed.length),fixed)
      assert.ok(normal.array.every(Number.isFinite))
      assert.equal(position.updateRanges.length,1)
      assert.equal(position.updateRanges[0].count,radial*rings*3)
      geometry.dispose()
    }
  }
})

test('indexed props and hand meshes have bounded cost and need neither texture nor skin buffers',()=>{
  for(const item of items){
    for(const geometry of [propGeometry(item),gripGeometry(item,-1),gripGeometry(item,1)]){
      assert.ok(geometry.index.count/3<3900)
      assert.equal(geometry.groups.length,0)
      assert.deepEqual(Object.keys(geometry.attributes).sort(),['color','normal','position'])
      const count=geometry.attributes.position.count
      assert.ok(geometry.index.array.every(n=>n<count))
      for(const a of Object.values(geometry.attributes)){
        assert.equal(a.count,count)
        assert.ok(a.array.every(Number.isFinite))
      }
      geometry.dispose()
    }
  }
})

test('one item survives a view switch, without a detached hand in photos, vehicles, rides or close camera clips',()=>{
  const actor=avatar('female','slim',158),camera=new PerspectiveCamera(72,1.6,.045,480)
  const kit=makePresentation(),state={camMode:'third'},pos=[12,5]
  const hands={item:'tea',side:'right',action:'receive',start:0,duration:800}
  const tick=(now,driving=false)=>{
    pose(actor.rig,actor.gait,1/60,0)
    kit.frame(hands,actor,actor.model,camera,state,driving,pos,'#fcdcc5','#5c727e',now,1/60)
    kit.root.updateMatrixWorld(true)
    return kit.root.visible
  }
  assert.ok(tick(40))
  const handle=kit.root.children[0],prop=handle.children[0]
  assert.equal(handle.children.length,1)
  state.camMode='first'
  actor.model.visible=false
  camera.position.set(-100,7,22)
  camera.rotation.set(.55,1.31,0,'YXZ')
  assert.ok(tick(110))
  assert.equal(handle.children[0],prop)
  assert.ok(handle.children[1].visible)
  const screen=camera.worldToLocal(prop.getWorldPosition(new Vector3()))
  assert.ok(screen.x>0&&screen.y<0&&screen.z<-camera.near)
  hands.item='phone'
  hands.action='photo'
  assert.ok(tick(340))
  hands.hidden=true
  assert.equal(tick(450),false)
  hands.hidden=false
  assert.equal(tick(530,true),false)
  state.ride={}
  assert.equal(tick(610),false)
  state.ride=null
  state.camMode='third'
  assert.equal(tick(670),false)
  actor.model.visible=true
  assert.ok(tick(820))
  assert.equal(handle.children[1].visible,false)
  kit.dispose()
  assert.equal(handle.children.length,0)
})
