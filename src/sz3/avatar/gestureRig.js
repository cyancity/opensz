import {Mesh,MeshStandardMaterial,Quaternion,Vector3} from 'three'
import {makeMotion,gripPose,solveArm} from '../hand/kinematics.js'
import {propGeometry} from '../hand/props.js'

const lerp=(a,b,t)=>a+(b-a)*t
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const setUpper=(bone,x,y,z,k)=>{
  const a=bone.rotation
  a.set(lerp(a.x,x,k),lerp(a.y,y,k),lerp(a.z,z,k))
}

// Contact envelope of the heel, tread and upturned toe in trousers.js.
// With a pitched sole the ankle also moves around the planted end.
function soleLift(roll,scale){
  const c=Math.cos(roll),s=Math.sin(roll)*scale
  return Math.max(8.34*(-s)+10*c,14.2*s+10.08*c,19.6*s+9.12*c)-10
}

// Solve the ankle at every intermediate hip height. Simply rotating the
// thighs from standing to seated pushes both heels through the pavement.
function legs(rig,g,scale,angles){
  const {hips,spine,head}=rig.joints
  const t=g.time,slide=g.slide,jump=g.slideJump
  const kind=jump+slide>.001?'slide':g.id
  const k=kind==='slide'?Math.min(1,jump+slide):g.weight
  const flight=jump/(jump+slide||1)
  g.eyeOffset=0
  if(!k||!['sit','crouch','dance','slide'].includes(kind))return
  const bench=kind==='sit'&&g.seat
  let height,torso,spread=.05
  if(kind==='sit'){
    height=bench?g.seat.height/scale+12.47:12.58
    torso=bench?.094:-.134
    spread=bench?.06:.17
  }else if(kind==='crouch'){
    height=39.5;torso=.46;spread=.19
  }else if(kind==='dance'){
    height=91+3.7*Math.sin(t*8.64);torso=.082
    hips.position.x+=Math.sin(t*4.32)*4.8*k
  }else{
    height=lerp(16.5,77,flight)
    torso=lerp(-.67,.45,flight)
    spread=lerp(.18,.08,flight)
  }
  const actual=lerp(hips.position.y,height,k)
  hips.position.y=actual
  if(kind==='sit'||kind==='crouch')g.eyeOffset=(height-95.38-44*(1-Math.cos(torso)))*scale*k
  // Bank onto the trailing side, keep the eyes forward and unwind in the air.
  const bank=kind==='slide'?1-flight:0
  setUpper(spine,torso,-.49*bank,-.31*bank,k)
  setUpper(head,-torso*.8,.39*bank,.24*bank,k)
  for(const limb of rig.legs){
    const s=limb.side
    let reach=0,lift=0,roll=0
    if(kind==='sit'){
      reach=bench?45+3*s:59+8*s
      // On a fixed-height bench a shorter rider plants the toes instead of
      // driving the back of the thigh down through the front slat.
      roll=bench?Math.asin(clamp((g.seat.height/scale-43.5)/15.8,0,.75)):-.35
    }else if(kind==='crouch')reach=7+4*s
    else if(kind==='slide'){
      reach=lerp(s<0?85.4:29,s<0?53:-12,flight)
      lift=flight*(s<0?39:28)
      roll=lerp(s<0?-.86:-.27,s<0?-.35:.46,flight)
    }else{
      reach=6*s*Math.cos(t*4.32)
      lift=Math.max(0,s*Math.sin(t*4.32))**3*5
    }
    roll=lerp(limb.roll,roll,k)
    const sole=soleLift(roll,rig.shoeScale)
    const base=limb.roll<0?Math.sin(-limb.roll)*8.4:Math.sin(limb.roll)*16.8
    const h=actual-10-lerp(Math.max(0,limb.lift-base),lift,k)-sole
    const z=lerp(limb.z,reach,k)
    const knee=Math.acos(clamp((z*z+h*h-44*44-42*42)/(2*44*42),-.999,.9999))
    const hip=-Math.atan2(z,h)-Math.atan2(42*Math.sin(knee),44+42*Math.cos(knee))
    const turn=s*spread-(s<0?.20*bank:0)
    limb.thigh.quaternion.setFromEuler(angles.set(hip,turn*k,0,'YXZ'))
    limb.shin.rotation.x=knee
    limb.foot.rotation.set(roll-hip-knee,.058*s,0)
  }
}

export function gestureUsesBothHands(id){
  return id==='heart'||id==='clap'||id==='dance'||id==='stretch'||id==='call'||id==='selfie'||id==='browse'
}

// Positions are in the authored centimetre rig, relative to the spine pivot.
// Reuse the prop IK, and blend from the fresh gait so gestures never drift.
export function createGestureRig(){
  const m=makeMotion(),bias=new Vector3(),rest=Array.from({length:4},()=>new Quaternion())
  let phone=null,activeLimb=null,k=0
  function reach(x,y,z,pitch,yaw,roll,curl=.05,bend=.72,lift=-1,forward=-.75){
    const limb=activeLimb,s=limb.side
    m.item='hand';m.side=s
    m.point.set(x,y,z)
    m.offset.set(0,0,0)
    m.grip.setFromEuler(m.angles.set(pitch,yaw,roll,'ZYX'))
    solve(limb,curl,bend,lift,forward)
  }
  function solve(limb,curl,bend,lift,forward){
    const {arm,elbow,wrist,fingers}=limb
    rest[0].copy(arm.quaternion);rest[1].copy(elbow.quaternion)
    rest[2].copy(wrist.quaternion);rest[3].copy(fingers.quaternion)
    solveArm(m,limb,bias.set(limb.side*bend,lift,forward))
    fingers.rotation.z=-limb.side*curl
    arm.quaternion.slerp(rest[0],1-k);elbow.quaternion.slerp(rest[1],1-k)
    wrist.quaternion.slerp(rest[2],1-k);fingers.quaternion.slerp(rest[3],1-k)
  }
  function holdPhone(id,t){
    const s=activeLimb.side
    m.side=s;m.item='phone'
    const call=id==='call',selfie=id==='selfie'
    if(call){
      m.point.set(s*12.75,52.4,4)
      m.rotation.setFromEuler(m.angles.set(-.12,s*1.47,-s*.19,'YXZ'))
      m.offset.set(s*6.4,-8.7,4.4)
      m.grip.setFromEuler(m.angles.set(-2.81,s*.32,s*.39,'ZYX'))
    }else{
      m.point.set(s*(selfie?24:14),selfie?53:19+Math.sin(t*3)*.65,selfie?50:35)
      m.rotation.setFromEuler(m.angles.set(selfie?-.09:.55,-s*(selfie?.42:.25),-.032*s,'XYZ'))
      gripPose(m)
    }
    solve(activeLimb,.88,.54,-.95,-.58)
    if(!phone){
      phone=new Mesh(propGeometry('phone','#284456'),new MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.11}))
      phone.name='动作 · 手机'
    }
    if(phone.parent!==activeLimb.wrist)activeLimb.wrist.add(phone)
    const inverse=m.joint.copy(m.grip).invert()
    phone.position.copy(m.offset).negate().applyQuaternion(inverse)
    phone.quaternion.multiplyQuaternions(inverse,m.rotation)
    phone.scale.setScalar(Math.min(1,k*3.4))
    phone.visible=true
  }
  function apply(actor,g,scale=.002,occupied=0){
    if(phone)phone.visible=false
    const {rig}=actor,{spine,head}=rig.joints
    legs(rig,g,scale,m.angles)
    const total=g.slide+g.slideJump
    const id=total>.001?'slide':g.id
    const flight=g.slideJump/(total||1)
    k=id==='slide'?Math.min(1,total):g.weight
    const t=g.time,beat=Math.sin(t*4.32),swing=Math.sin(t*10.7)
    if(id&&k){
      if(id==='wave')setUpper(head,-.044,.086*beat,-.10,k)
      if(id==='like')setUpper(head,.069+.078*Math.sin(t*4),.14,-.09,k)
      if(id==='heart')setUpper(head,.054,.0,-.135,k)
      if(id==='clap')setUpper(head,.033+.032*swing,0,0,k)
      if(id==='stretch')setUpper(spine,-.14,.066,.084*beat,k)
      if(id==='selfie')setUpper(head,.024,-.29,.16,k)
      if(id==='call')setUpper(head,.065+.045*beat,-.075,.09,k)
      if(id==='browse')setUpper(head,.33,-.19,0,k)
      if(id==='dance'){
        setUpper(spine,.087,.31*beat,.124*Math.cos(t*4.32),k)
        setUpper(head,-.075+.098*beat,-.14*beat,-.054,k)
      }
      for(const limb of rig.legs){
        const s=limb.side
        if(occupied===s)continue
        const leading=s===(occupied===-1?1:-1)
        activeLimb=limb
        if(id==='wave'&&leading)reach(s*(38+6.1*swing),52+1.7*beat,19,-2.98,s*1.37,s*.44*swing,.014,1,-.38,-.38)
        else if(id==='like'&&leading)reach(s*14,35+1.4*beat,43,-1.63,-.13*s,.074*s,1.86)
        else if(id==='heart'){
          // A mirrored arc above the sternum. Close the fingertips and the
          // thumbs independently so the centre stays open as the hands rise.
          const inset=1-(rig.handScale??1)
          reach(s*(8.35-2*inset),25.7+Math.sin(t*2.7),28,2.256,s*.793,-s*.405,1.55-1.64*inset,1.48,-.71,-.31)
          limb.thumb?.rotation.set(-.921*k,0,-s*(1.03+inset)*k,'ZYX')
        }
        else if(id==='clap')reach(s*(3.4+18*(.5+.5*swing)),25,34,-2.44,.028*s,-s*.027,.035)
        else if(id==='stretch')reach(s*(20+5*beat),86.3,2,-3.03,.48*s,-.32*s,.1,.92,.02,-1)
        else if(id==='dance')reach(s*(35+13.8*beat*s),40+34*beat*s,16.4,-2.32,-.49*s,-.48*beat,1.36)
        else if((id==='selfie'||id==='browse'||id==='call')&&leading)holdPhone(id,t)
        else if(id==='selfie')reach(31,42,24,-2.57,.86,.25,.19)
        else if(id==='crouch')reach(s*21,-1,36,-.62,.034*s,-s*.27,.34)
        else if(id==='sit')reach(s*17,-3,29,-1.31,.31*s,-s*.31,.31)
        else if(id==='slide')reach(s*lerp(s<0?44:36,41,flight),
          lerp(s<0?8:-12,16,flight),lerp(s<0?13:-9,s*26,flight),
          lerp(.13,-1.55,flight),s*(.51-.21*flight),s*(.28-.13*flight),.22+.22*flight)
      }
    }
    if(g.lean){
      spine.rotation.z+=g.lean*.29
      head.rotation.z+=g.lean*.16
      head.rotation.y-=g.lean*.15
    }
  }
  function dispose(){
    if(!phone)return
    phone.removeFromParent()
    phone.geometry.dispose();phone.material.dispose()
    phone=null
  }
  return {apply,dispose}
}
