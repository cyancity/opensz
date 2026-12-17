import {Euler,Quaternion,Vector3} from 'three'
import {clamp,smooth} from '../avatar/modeling.js'
import {biteTip} from './shoppingProps.js'

// The rig faces +Z, so its anatomical right is -X. All authored distances
// here and in the props are centimetres on the same 180 cm reference body.
export function handSide(item,side){
  if(side==='left')return 1
  if(side==='right')return -1
  return item==='bag'?1:-1
}

export function canShowHand(hands,driving,riding){
  const item=hands.item
  return !hands.hidden&&!driving&&!riding&&(item==='tea'||item==='coffee'||item==='bag'||item==='phone')
}

export function makeMotion(){
  return {
    point:new Vector3(),rotation:new Quaternion(),grip:new Quaternion(),offset:new Vector3(),
    target:new Vector3(),upper:new Vector3(),pole:new Vector3(),direction:new Vector3(),tip:new Vector3(),
    turn:new Quaternion(),joint:new Quaternion(),angles:new Euler(),turnPole:new Vector3(),
    meal:0,bite:0,swallow:false,weight:0,
    item:null,side:0,receive:0,sip:0,shake:0,lift:0,phone:0,photo:0,wave:0,roll:0,carry:0,tuck:0,
  }
}

// Evaluated from the UI's monotonic start time, not a frame counter. A slow
// frame or tab suspension therefore cannot leave a hand raised indefinitely.
export function sampleAction(m,hands,now,cupTuck=0){
  const {item,action,start,duration}=hands
  m.side=handSide(item,hands.side)
  m.item=item
  const u=duration>0?(now-start)/duration:-1
  const active=u>=0&&u<1
  const t=active?u:0
  const drink=item==='tea'||item==='coffee'
  const raised=smooth(0,.34,t)*(1-smooth(.66,1,t))
  m.receive=action==='receive'?smooth(0,.22,t)*(1-smooth(.36,1,t)):0
  m.sip=drink&&action==='sip'?raised:0
  m.shake=drink&&action==='shake'?smooth(0,.17,t)*(1-smooth(.77,1,t)):0
  m.tuck=drink?cupTuck:0
  m.carry=drink?(1-m.tuck)*(1-m.shake)*(1-smooth(0,.53,m.sip)):0
  m.lift=item==='bag'&&action==='lift'?raised:0
  m.weight=clamp(((hands.pack?.length||1)-1)*.25)
  m.meal=action==='eat'?smooth(0,.23,t)*(1-smooth(.78,1,t)):0
  m.bite=action==='eat'?smooth(.23,.47,t)*(1-smooth(.6,.85,t)):0
  m.swallow=action==='eat'&&(t<.205||t>=.56)
  m.phone=item==='phone'&&action==='phone'?raised:0
  m.photo=item==='phone'&&action==='photo'?smooth(0,.56,t):0
  m.wave=m.shake*Math.sin(t*Math.PI*7)
  m.roll=m.shake*Math.sin(t*Math.PI*7-.93)
  return m
}

// Rim or straw tip, measured from the grip. Keep in sync with the cup profile.
export function mouthContact(point,item){
  return item==='tea'?point.set(0,16,-2.3):point.set(0,6.76,-4.1)
}

const forward=new Vector3(0,1,0)
const handleAxis=new Vector3(0,0,1)
const quarterTurn=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-Math.PI/2)
export function gripPose(m){
  const s=m.side
  m.grip.copy(m.rotation)
  if(m.item==='bag'){
    // Pivot the palm around the cord as it comes forward. The bag hangs
    // vertically while the forearm lifts, avoiding a right-angle wrist bend.
    m.grip.multiply(m.turn.setFromAxisAngle(handleAxis,s*(m.lift+.85*m.receive)*.98))
    if(m.seated)m.grip.multiply(m.turn.setFromAxisAngle(m.turnPole.set(1,0,0),-.91))
    m.offset.set(s*2.2,8.38,-1.34).applyQuaternion(m.grip)
    return
  }
  if(m.item==='bowl'||m.item==='bite'){
    const bowl=m.item==='bowl'
    m.offset.set(s*(bowl?10.2:5.8),bowl?-3.64:-3.1,bowl?-8.65:-4.68).applyQuaternion(m.rotation)
    m.grip.multiply(m.turn.setFromAxisAngle(forward,bowl?-.48:.38+.43*m.bite))
    m.grip.multiply(quarterTurn)
    return
  }
  const phone=m.item==='phone'
  // Roll around the cup when sipping, so the wrist passes the outside of
  // the chin. Without the roll the forearm would go straight through the chest.
  m.turn.setFromAxisAngle(forward,-s*(phone?.08:.15+.96*m.sip-.36*m.carry))
  m.grip.multiply(m.turn)
  if(phone)m.offset.set(s*5.05,-3.8,-4.7)
  else m.offset.set(s*5.94,-.65,-9.08)
  m.offset.applyQuaternion(m.grip)
  m.grip.multiply(quarterTurn)
}

// Shoulder and elbow are rigid links. Project an outward, downward pole onto
// the reachable circle. Clamp the wrist first and translate the prop with it,
// which keeps the grip shut even at full extension in a running stride.
export function solveArm(m,limb,elbowBias=null){
  const {arm,elbow,wrist,fingers}=limb
  const {direction,target,pole,upper,joint}=m
  const a=elbow.position.length(),b=wrist.position.length()
  target.copy(m.point).add(m.offset)
  direction.subVectors(target,arm.position)
  const reach=Math.min(a+b-.38,Math.max(Math.abs(a-b)+1,direction.length()))
  direction.normalize()
  target.copy(arm.position).addScaledVector(direction,reach)
  m.point.subVectors(target,m.offset)
  if(elbowBias)pole.copy(elbowBias)
  else pole.set(m.side*(m.item==='bag'?.61:.49+.16*m.sip-.66*m.carry),-.99,-.87+.81*m.sip)
  pole.addScaledVector(direction,-pole.dot(direction)).normalize()
  const along=(reach*reach+a*a-b*b)/(2*reach)
  upper.copy(direction).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
  direction.multiplyScalar(reach).sub(upper).normalize()
  arm.quaternion.setFromUnitVectors(pole.copy(elbow.position).normalize(),upper.normalize())
  direction.applyQuaternion(joint.copy(arm.quaternion).invert())
  elbow.quaternion.setFromUnitVectors(pole.copy(wrist.position).normalize(),direction)
  wrist.quaternion.multiplyQuaternions(arm.quaternion,elbow.quaternion).invert().multiply(m.grip)
  if(m.item==='bite'&&m.bite>0){
    // Let the forearm pronate about its own axis. The inverse at the
    // wrist keeps fingertip contact and the mouth target unchanged.
    m.turn.setFromAxisAngle(m.turnPole.copy(wrist.position).normalize(),.94*m.bite)
    elbow.quaternion.multiply(m.turn)
    wrist.quaternion.premultiply(m.turn.invert())
  }
  fingers.rotation.set(0,0,-m.side*(m.item==='bag'?1.58:m.item==='bite'?1.18:m.item==='phone'?.86:.51))
}

// Follow the chopstick tip from the near edge of the rice to the animated lip.
function biteGrip(m){
  m.rotation.setFromEuler(m.angles.set(-.05,.15,-.55+.73*m.bite))
  m.point.sub(m.target.fromArray(biteTip).applyQuaternion(m.rotation))
}

// Updated after the normal gait. Work in spine space so the result follows
// torso turns, breathing, changes of stature, jumps and the feet on slopes.
export function poseHeldArm(m,actor){
  const {gait,rig}=actor
  const {head}=rig.joints
  const s=m.side,t=gait.time
  const walk=gait.move*(1-gait.air),pace=Math.sin((gait.phase+.18)*Math.PI*2)*walk
  const bob=Math.sin(2.28*t)*.41+Math.sin(gait.phase*Math.PI*4)*walk*.63
  const incoming=m.receive
  if(m.item==='bag'){
    const lift=m.seated?.83+.17*m.lift:m.lift+incoming*.85,load=m.weight
    const lag=load?Math.sin((gait.phase+.18)*Math.PI*2-.62*load)*walk:pace
    m.point.set(s*(34.4+2.3*lift+3*load),-26.4+bob+lift*(29-load*3)+gait.air*5-load*1.7,
      10+pace*s*(6-2*load)+lift*26)
    if(m.seated){m.point.y+=22;m.point.z+=12}
    m.rotation.setFromEuler(m.angles.set(-(.09+.083*load)*lag*s-.12*lift-rig.joints.spine.rotation.x,
      -(m.seated?.59:1.23-.62*load)*s*lift,.037*s+.02*pace))
  }else if(m.item==='bowl'||m.item==='bite'){
    const lift=m.meal
    m.point.set(22-14*lift,8+12*lift+bob,35+lift)
    if(m.item==='bowl')m.rotation.setFromEuler(m.angles.set(-.07,0,.016))
    else{
      head.rotation.x+=.135*lift
      head.rotation.y*=1-m.bite
      m.tip.set(0,5.5,9.58).applyQuaternion(head.quaternion).add(head.position)
      m.point.x-=4.2+15*(1-lift)
      m.point.y+=5.8
      m.point.lerp(m.tip,m.bite)
      m.point.y+=3.5*Math.sin(m.bite*Math.PI)
      biteGrip(m)
    }
  }else if(m.item==='phone'){
    const raised=.68*m.phone+m.photo
    m.point.set(s*(17.2-10*raised),16+bob+33*raised+6*incoming,37+4*raised+13*incoming)
    m.rotation.setFromEuler(m.angles.set(.58-.52*raised+.012*pace,-s*(.32-.17*raised),-.044*s))
    head.rotation.x+=.17+.09*m.phone-.16*m.photo
    head.rotation.y+=s*.16*(1-raised)
  }else{
    const coffee=m.item==='coffee'
    const tilt=(coffee?-.89:-.48)*m.sip+.145*m.roll+.017*pace
    m.rotation.setFromEuler(m.angles.set(tilt,0,-s*.118*m.wave))
    // Carry just outside the jacket silhouette so the cup stays legible from
    // behind. Bring it back in as the shoulder rises to shake or sip.
    const shoulder=Math.abs(rig.legs[0].arm.position.x)
    const clearance=Math.max(0,shoulder-19.37)*1.46*m.carry
    // Bring the resting grip to the shoulder line. The same carry weight
    // adjusts wrist roll and elbow pole, then the sip lerp takes over.
    m.point.set(s*(34-16*m.tuck+clearance-9*m.shake+2.9*m.wave),14+bob+8*incoming+6*m.shake+4.8*m.wave,
      34+pace*1.42+16*incoming+3*m.shake+10*Math.sin(m.sip*Math.PI))
    if(m.sip>0){
      head.rotation.x+=(coffee?-.086:.075)*m.sip
      head.rotation.y*=1-m.sip
      // The lips are a little below the eyes and 9.6 cm in front of the head pivot.
      m.tip.set(0,5.5,9.58).applyQuaternion(head.quaternion).add(head.position)
      m.tip.sub(mouthContact(m.target,m.item).applyQuaternion(m.rotation))
      m.point.lerp(m.tip,m.sip)
    }
  }
  gripPose(m)
  const bias=m.item==='bite'?m.turnPole.set(-1.07,-.6,-.16):m.item==='bowl'?m.turnPole.set(.61,-.95,-.84):null
  solveArm(m,rig.legs[s===-1?0:1],bias)
}

// In eye view the actual grip would intersect the camera near plane. Frame
// the same model against the camera's live projection. Limit its screen size
// independently on each axis, including very narrow portrait screens.
export function firstPersonPose(m,camera,now,step=0){
  const proj=camera.projectionMatrix.elements
  const bag=m.item==='bag', phone=m.item==='phone'
  const raise=clamp(m.phone*.67+m.photo)
  const bob=step*Math.sin(now*.014)*.022+Math.sin(now*.0022)*.008
  const dx=step*Math.sin(now*.007)*.017
  if(m.item==='bowl'||m.item==='bite'){
    const depth=Math.max(camera.near*500+31,43*proj[5],36*proj[0])
    m.point.set((.39-.19*m.meal+dx)*depth/proj[0],(-.6+.23*m.meal+bob)*depth/proj[5],depth)
    if(m.item==='bowl')m.rotation.setFromEuler(m.angles.set(-.36,0,.016))
    else{
      m.point.x-=4.2+12*(1-m.meal)
      m.point.y+=5.5
      m.tip.set(-.035*depth/proj[0],-.61*depth/proj[5],depth*.78)
      m.point.lerp(m.tip,m.bite)
      m.point.y+=3.5*Math.sin(m.bite*Math.PI)
      biteGrip(m)
    }
    return
  }
  let x,y,tilt,yaw,roll
  if(bag){
    x=.54-.087*m.lift
    y=-.11+.32*m.lift+.19*m.receive
    tilt=-.08-.14*m.lift+.061*m.weight*step*Math.sin(now*.012-.9)
    yaw=-(.73-.37*m.weight)*m.side
    roll=m.side*.082+dx*2
  }else if(phone){
    x=.55-.33*raise
    y=-.48+.33*raise+.09*m.receive
    tilt=.27-.22*raise
    yaw=-m.side*(.24-.2*raise)
    roll=-.063*m.side*(1-raise)
  }else{
    const portrait=smooth(.98,.46,camera.aspect)
    x=.55-(.29-.04*portrait)*m.sip+.042*m.wave
    y=-.54-.014*m.sip+.17*m.shake+.096*m.wave+.165*m.receive+portrait*(.105+.015*m.sip)
    tilt=-.083-(m.item==='tea'?.28:.57)*m.sip+.17*m.roll
    yaw=0
    roll=-m.side*(.036+.124*m.wave)
  }
  const depth=Math.max(camera.near*500+24,(bag?48:34)*proj[5],(bag?36+24*Math.sqrt(m.weight):22)*proj[0])
    *(1+.13*m.receive-.12*m.sip-.06*raise)
  m.point.set((m.side*x+dx)*depth/proj[0],(y+bob)*depth/proj[5],depth)
  m.rotation.setFromEuler(m.angles.set(tilt,yaw,roll))
}
