import {Vector3,Quaternion,Matrix4,Euler,MathUtils} from 'three'
import {attitude,cm,seatY,seatZ,deck,gripPoint,pedalPoint} from './layout.js'

const {clamp,smoothstep,lerp}=MathUtils
const X=new Vector3(1,0,0),Y=new Vector3(0,1,0)
const bank=new Quaternion(),back=new Quaternion(),chest=new Quaternion(),local=new Quaternion()
const offset=new Vector3(),hip=new Vector3(),point=new Vector3(),delta=new Vector3()
const aim=new Vector3(),pole=new Vector3(),upper=new Vector3(),lower=new Vector3()
const axis=new Vector3(),basis=new Matrix4(),rotation=new Euler()
const end=new Quaternion(),inverse=new Quaternion(),swing=new Quaternion()
const saved=new WeakMap()

// actor.pose resets hips on every frame. A late cleanup must never put the
// previous frame's idle snapshot over a new walk or gesture.
function snapshot(rig){
  const {hips,spine,head}=rig.joints
  let s=saved.get(rig)
  if(!s){
    const bones=[hips,spine,head]
    for(const l of rig.legs)bones.push(l.thigh,l.shin,l.foot,l.arm,l.elbow,l.wrist,l.fingers)
    s={bones,rot:bones.map(()=>new Quaternion()),pos:new Vector3(),size:new Vector3(),
      last:new Vector3(),orientation:new Quaternion(),applied:false}
    s.restore=()=>{
      if(!s.applied)return
      s.applied=false
      if(!hips.position.equals(s.last)||!hips.quaternion.equals(s.orientation))return
      hips.position.copy(s.pos)
      spine.scale.copy(s.size)
      for(let i=0;i<bones.length;i++)bones[i].quaternion.copy(s.rot[i])
    }
    saved.set(rig,s)
  }
  s.restore()
  s.pos.copy(hips.position)
  s.size.copy(spine.scale)
  for(let i=0;i<s.bones.length;i++)s.rot[i].copy(s.bones[i].quaternion)
  return s
}

// Split a target vector into two rigid links in the parent's coordinate
// system. The pole chooses the anatomical side of the bend.
function links(a,b){
  const d=clamp(point.length(),Math.abs(a-b)+.01,a+b-.01)
  aim.copy(point).normalize()
  pole.addScaledVector(aim,-pole.dot(aim)).normalize()
  const along=(a*a+d*d-b*b)/(2*d)
  const height=Math.sqrt(Math.max(0,a*a-along*along))
  upper.copy(aim).multiplyScalar(along).addScaledVector(pole,height)
  lower.copy(aim).multiplyScalar(d).sub(upper).normalize()
  upper.normalize()
  return Math.acos(clamp(upper.dot(lower),-1,1))
}

function leg(l,ratio,shoeScale,pedal,stop){
  const {side,thigh,shin,foot}=l
  const down=side===1?stop:0
  const roll=(.048+.097*side*Math.sin(pedal))*(1-down)
  end.setFromAxisAngle(X,roll)
  pedalPoint(point,side,pedal)
  point.y+=deck
  // Ankle is ten rig centimetres above the outsole. The metatarsals,
  // not the ankle pivot, bear the pedal load.
  delta.set(0,-10,8.4*shoeScale).applyQuaternion(end)
  point.addScaledVector(delta,-ratio)
  if(down){
    delta.set(24,10*ratio,4).sub(offset).applyQuaternion(back)
    point.lerp(delta,down)
    point.x+=Math.sin(down*Math.PI)*7
    end.slerp(back,down)
  }
  point.sub(hip).multiplyScalar(1/ratio).sub(thigh.position)
  pole.set(side*.065,0,1)
  const bend=links(shin.position.length(),foot.position.length())
  // -Y is the thigh; +X is the knee hinge. Keep shin Y/Z zero since
  // walking animates just the X rotation on this particular skeleton.
  upper.negate()
  axis.crossVectors(upper,pole).normalize()
  pole.crossVectors(axis,upper)
  thigh.quaternion.setFromRotationMatrix(basis.makeBasis(axis,upper,pole))
  shin.rotation.set(bend,0,0)
  inverse.copy(thigh.quaternion).multiply(shin.quaternion).invert()
  foot.quaternion.multiplyQuaternions(inverse,end)
}

function arm(l,ratio,turn,brake,spine){
  const {side,arm,elbow,wrist,fingers}=l
  // Rotate the palm down with its fingers pointing forward, then curl the
  // knuckles around the grip. Steering changes wrist position AND orientation.
  end.setFromAxisAngle(Y,-turn)
    .multiply(swing.setFromAxisAngle(X,-Math.PI/2))
    .multiply(swing.setFromAxisAngle(Y,-side*Math.PI/2))
  gripPoint(point,side,turn)
  delta.set(-side*2.7,-6.8,.7).applyQuaternion(end)
  point.sub(hip).multiplyScalar(1/ratio).sub(delta).sub(spine.position)
  point.applyQuaternion(local).sub(arm.position)
  pole.set(side*.57,-1,-.83)
  links(elbow.position.length(),wrist.position.length())
  arm.quaternion.setFromUnitVectors(axis.copy(elbow.position).normalize(),upper)
  inverse.copy(arm.quaternion).invert()
  elbow.quaternion.setFromUnitVectors(axis.copy(wrist.position).normalize(),lower.applyQuaternion(inverse))
  inverse.copy(chest).multiply(arm.quaternion).multiply(elbow.quaternion).invert()
  wrist.quaternion.multiplyQuaternions(inverse,end)
  fingers.rotation.set(0,0,-side*(brake?1.21:1.04))
}

function noop(){}

// model is the outer PlayerAvatar group. Its translation and yaw are already
// authoritative. All offsets live below it on the skeleton in bind units.
export function ridePose(actor,model,scale,frame={}){
  const rig=actor?.rig
  if(!rig)return noop
  if(frame.active===false||!model||!(scale>0)){
    saved.get(rig)?.restore()
    return noop
  }
  const s=snapshot(rig)
  const {hips,spine,head}=rig.joints
  const {pedal=0,speed=0,turn=0,lift=0,brake=false}=frame
  const ratio=scale/cm
  const stop=1-smoothstep(Math.abs(speed),.07,.85)
  const effort=smoothstep(Math.abs(speed),.5,6)
  const stroke=Math.sin(pedal)*(1-stop)
  attitude(bank,offset,frame)
  back.copy(bank).invert()
  // Small riders slide off the saddle onto the step-through area to reach
  // the ground. The outside knee clears the pedal during the transition.
  const y=seatY+11.5*ratio
  const slide=smoothstep(y-91*ratio,0,3)
  const short=1-smoothstep(ratio,.83,1)
  hip.set(stroke*.72+stop*2,lerp(y,Math.min(y,91*ratio),stop*stop),
    seatZ+1+stop*(4+21*slide)+short*5*(1-stop))
  hips.position.copy(hip).applyQuaternion(bank).add(offset).multiplyScalar(1/ratio)
  hips.quaternion.copy(bank)
  spine.scale.setScalar(1)
  const liftLean=Math.min(lift*.34,.24-.1*short)
  const pitch=.39+.12*effort+.055*Math.abs(Math.sin(pedal))*effort+
    .21*Math.abs(turn)-stop*(.07+.23*slide)+(brake?.046:0)-liftLean+short*.074*(1-stop)
  chest.setFromEuler(rotation.set(pitch,-.48*turn,-.025*stroke,'YXZ'))
  local.copy(chest).invert()
  spine.quaternion.copy(chest)
  head.quaternion.copy(local).multiply(swing.setFromEuler(rotation.set(lift*.88+.035,-turn*.32,0,'YXZ')))
  for(const limb of rig.legs){
    leg(limb,ratio,rig.shoeScale,pedal,stop)
    arm(limb,ratio,turn,brake,spine)
  }
  s.last.copy(hips.position)
  s.orientation.copy(hips.quaternion)
  s.applied=true
  return s.restore
}
