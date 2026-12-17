import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {makeAvatar} from './character.js'
import {avatarScale} from './appearance.js'
import {createGestureRig,gestureUsesBothHands} from './gestureRig.js'
import {gesturePose,gestureList,setLocomotion,startGesture,stopGesture,tickGesture,itemInMotion} from './gestures.js'
import {createHands} from '../hand/state.js'
import {seatNear,benches} from './seats.js'
import {solidAt} from '../collision/world.js'

const resting={moving:false,blocked:false,occupied:false,handBusy:false}
const fresh=()=>({...gesturePose})
test('Ten selectable poses, a quiet eight seconds, then either a stretch or a phone glance',()=>{
  assert.deepEqual(gestureList.map(a=>a.label),['挥手','点赞','比心','鼓掌','自拍','跳舞','打电话','伸懒腰','蹲下','坐下'])
  for(const [r,id] of [[.025,'stretch'],[.8,'browse']]){
    const g=fresh()
    assert.equal(startGesture('browse',{},g),false)
    assert.equal(startGesture('__proto__',{},g),false)
    for(let i=0;i<79;i++)tickGesture(.1,resting,g,()=>r)
    assert.equal(g.id,null)
    tickGesture(.1,resting,g,()=>r)
    assert.equal(g.id,id)
    assert.equal(g.auto,true)
    tickGesture(.1,{...resting,moving:true},g)
    assert.equal(g.id,null)
    for(let i=0;i<100;i++)tickGesture(.1,{...resting,occupied:true},g)
    assert.equal(g.id,null)
  }
})
test('The camera holds a selected pose. Leaving the camera, walking and taking a sip cancel it',()=>{
  const g=fresh()
  startGesture('clap',{photo:true},g)
  for(let i=0;i<110;i++)tickGesture(.1,{...resting,photo:true},g)
  assert.equal(g.id,'clap')
  assert.equal(g.weight,1)
  tickGesture(.1,resting,g)
  assert.equal(g.id,null)
  const h=createHands()
  h.receive({id:'naicha',name:'茶',price:18},{},0)
  assert.ok(itemInMotion(h.pose,420))
  assert.ok(!itemInMotion(h.pose,801))
  assert.ok(startGesture('heart',{},g))
  assert.ok(gestureUsesBothHands(g.id))
  assert.ok(h.use('sip',1000))
  tickGesture(.1,{...resting,handBusy:itemInMotion(h.pose,1010)},g)
  assert.equal(g.id,null)
  assert.equal(h.pose.action,'sip')
  assert.equal(h.carried.item,'tea')
  assert.equal(gestureUsesBothHands('wave'),false)
  startGesture('sit',{seat:benches[0]},g)
  for(let i=0;i<120;i++)tickGesture(.1,resting,g)
  assert.ok(g.seat)
  tickGesture(.1,{...resting,moving:true},g)
  assert.equal(g.seat,null)
  stopGesture(g)
})
test('The actual Futian benches align with collision, from the front and never through the back panel',()=>{
  const station=benches.filter(b=>b.name==='福田站')
  assert.equal(station.length,6)
  for(const b of station){
    const dx=Math.sin(b.yaw)*.18,dz=Math.cos(b.yaw)*.18
    assert.ok(solidAt(b.x,b.z,.035))
    assert.ok(!solidAt(b.x+dx,b.z+dz,.071))
    const seat=seatNear(b.x+dx,b.z+dz,solidAt)
    assert.equal(seat.name,b.name)
    assert.ok(Math.hypot(seat.x-b.x,seat.z-b.z)<1e-6)
    assert.equal(seatNear(b.x-dx,b.z-dz),null)
    assert.equal(seatNear(b.x+dx,b.z+dz,()=>true),null)
  }
})

function fixture(t,appearance={}){
  const actor=makeAvatar(appearance),layer=createGestureRig()
  t.after(()=>{layer.dispose();actor.dispose()})
  const scale=avatarScale(appearance)
  const {mesh}=actor,pos=mesh.geometry.attributes.position
  const point=new Vector3()
  function apply(g,occupied=0){
    actor.pose(1/60,0,false,null)
    layer.apply(actor,g,scale,occupied)
    mesh.updateMatrixWorld(true)
    return actor.rig.joints
  }
  function support(){
    let ground=Infinity,seat=Infinity
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i)
      mesh.applyBoneTransform(i,point)
      ground=Math.min(ground,point.y)
      if(Math.abs(point.z*scale)<.046)seat=Math.min(seat,point.y)
    }
    return {ground:ground*scale*500,seat:seat*scale*500}
  }
  return {actor,layer,apply,support}
}
test('Heart closes the two fingertip arcs above the thumbs and releases the grip',t=>{
  for(const [gender,height,build] of [['male',180,'athletic'],['female',150,'slim'],['female',170,'athletic'],['male',200,'slim']]){
    const {actor,apply}=fixture(t,{gender,height,build})
    const {geometry,applyBoneTransform}=actor.mesh
    const {position,skinIndex,skinWeight}=geometry.attributes
    const {ids,joints,legs}=actor.rig
    const v=new Vector3()
    const tips=legs.flatMap(({side})=>['thumb','knuckles'].map(name=>{
      const id=ids[name+side],verts=[]
      for(let i=0;i<position.count;i++){
        if(skinIndex.getX(i)===id&&skinWeight.getX(i)>.98||
          skinIndex.getY(i)===id&&skinWeight.getY(i)>.98)verts.push(i)
      }
      assert.ok(verts.length>=7,name)
      return {name,side,verts}
    }))
    for(const time of [.02,.58,1.65]){
      apply({...fresh(),id:'heart',weight:1,time})
      const contact=[]
      for(const {side,name,verts} of tips){
        let gap=Infinity,h=0
        for(const i of verts){
          v.fromBufferAttribute(position,i)
          applyBoneTransform.call(actor.mesh,i,v)
          joints.spine.worldToLocal(v)
          if(side*v.x<gap){gap=side*v.x;h=v.y}
        }
        // Check final skinned vertices in centimetres, not wrist targets.
        assert.ok(gap>=-.1&&gap<.22,[gender,side,name,gap].join(' '))
        contact.push(h)
      }
      assert.ok(contact[1]-contact[0]>4.7&&contact[3]-contact[2]>4.7)
      assert.ok(Math.abs(contact[0]-contact[2])<.3&&Math.abs(contact[1]-contact[3])<.3)
    }
    apply(fresh())
    for(const {thumb} of legs)assert.ok(Math.abs(thumb.quaternion.w-1)<1e-6)
  }
})
test('Bodies from 150 to 200 cm make contact with both the 45 cm seat and pavement',t=>{
  for(const [gender,height] of [['male',150],['female',150],['female',166],['male',180],['female',200]]){
    const {apply,support}=fixture(t,{height,gender})
    const g={...fresh(),id:'sit',seat:benches[0],weight:1}
    apply(g)
    const {seat,ground}=support()
    assert.ok(Math.abs(seat-45)<.65,gender+' '+height+' seat '+seat)
    assert.ok(Math.abs(ground)<.52,gender+' '+height+' sole '+ground)
    assert.ok(g.eyeOffset<-.03)
  }
})
test('Ground poses and slide leave shoes and hands above ground. Slide jumps tuck the legs',t=>{
  const {apply,support}=fixture(t)
  for(const id of ['slide','sit','crouch','slideJump']){
    for(const weight of [.35,.75,1]){
      const g={...fresh(),id,weight}
      if(id==='slide'||id==='slideJump')g[id]=weight
      apply(g)
      const {ground}=support()
      if(id==='slideJump')assert.ok(ground>2)
      else assert.ok(ground>=-.58&&ground<1.1,id+' '+weight+' '+ground)
    }
  }
  setLocomotion(Infinity,-1,2)
  assert.equal(gesturePose.slide,0)
  assert.equal(gesturePose.slideJump,0)
  const right=apply(gesturePose).head.getWorldPosition(new Vector3()).x
  setLocomotion(0,0,-1)
  const left=apply(gesturePose).head.getWorldPosition(new Vector3()).x
  assert.ok(left>10&&right< -10)
  setLocomotion()
})
test('The slide banks sideways with one extended heel and preserves the occupied arm',t=>{
  for(const appearance of [{height:150,gender:'female'},{height:200,build:'athletic'}]){
    const {apply,actor,layer,support}=fixture(t,appearance)
    const g={...fresh(),slide:1}
    const joints=apply(g)
    const world=name=>joints[name].getWorldPosition(new Vector3())
    // Authored centimetres. The leading shoe should be visible past the
    // torso from behind, with the trailing knee raised and one hand low.
    const lead=world('foot-1'),rear=world('foot1')
    assert.ok(lead.z-rear.z>44&&lead.x< -35)
    assert.ok(world('shin1').y-world('shin-1').y>24)
    assert.ok(world('head').x-world('hips').x>8)
    assert.ok(world('wrist-1').y-world('wrist1').y>18)
    assert.ok(Math.abs(support().ground)<.52)
    for(const side of [-1,1]){
      actor.pose(.016,0,false)
      const arm=joints['arm'+side],before=arm.quaternion.clone()
      layer.apply(actor,g,avatarScale(appearance),side)
      assert.ok(before.angleTo(arm.quaternion)<1e-6)
    }
  }
})
test('All gesture joints stay finite, waving leaves the full hand untouched, props detach cleanly',t=>{
  const {apply,actor,layer}=fixture(t)
  const g=fresh(),hand=new Vector3()
  for(const {id} of gestureList){
    startGesture(id,{},g)
    g.weight=1;g.time=1
    const rig=apply(g)
    for(const joint of actor.rig.bones){
      assert.ok(joint.matrixWorld.elements.every(Number.isFinite),id+' '+joint.name)
      assert.ok(Math.abs(joint.quaternion.length()-1)<1e-6)
    }
    if(id==='wave')assert.ok(rig['wrist-1'].getWorldPosition(hand).y>150)
    if(id==='selfie'||id==='call')assert.ok(actor.mesh.getObjectByName('动作 · 手机')?.visible)
  }
  actor.pose(.016,0,false)
  const arm=actor.rig.joints['arm-1']
  const before=arm.quaternion.clone()
  layer.apply(actor,{...fresh(),id:'wave',weight:1,time:1},.002,-1)
  assert.ok(before.angleTo(arm.quaternion)<1e-6)
  actor.mesh.updateMatrixWorld(true)
  assert.ok(actor.rig.joints.arm1.children[0].children[0].getWorldPosition(hand).y>150)
  assert.equal(actor.mesh.getObjectByName('动作 · 手机').visible,false)
  layer.dispose()
  assert.equal(actor.mesh.getObjectByName('动作 · 手机'),undefined)
})
