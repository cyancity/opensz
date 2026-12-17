import {Vector3} from 'three'
import {lookInput} from '../../../perf/look.js'
import {eyeLevel} from '../appearance.js'
import {hands} from '../../hand/state.js'
import {gripMask,RIGHT} from '../../hand/handMask.js'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
const signed=v=>Math.atan2(Math.sin(v),Math.cos(v))
const smooth=v=>v*v*(3-2*v)
const probe={position:new Vector3()}
const desired=new Vector3()
const greeting={id:'wave'}

// Test both the shoulder and the line from the speaker's eyes. Never move
// through a wall just to keep a face centred. These probes run once on open.
function chooseSide(f,person,x,z,head,floor,yaw,clip){
  const sn=Math.sin(yaw+f.orbit),cs=Math.cos(yaw+f.orbit)
  for(let i=0;i<2;i++){
    desired.set(x+sn*f.arm+cs*f.side,head+f.rise,z+cs*f.arm-sn*f.side)
    if(clip(probe,x,z,head,desired,floor)===1&&
       clip(probe,person.x,person.z,f.eye,desired,person.y)===1)return true
    f.side=-f.side
  }
  return false
}

function arrange(person,x,z,head,floor,yaw,pitch,clip){
  const dx=x-person.x,dz=z-person.z
  const distance=Math.hypot(dx,dz)
  const eye=person.y+person.height*eyeLevel/180
  const orbit=signed(Math.atan2(dx,dz)-yaw)
  // The nearby key can select a person behind the player. Such a conversation
  // stays entirely manual. It cannot spin the player around or change mode.
  if(!(distance>=.115&&distance<=1.61&&Number.isFinite(eye))||
     Math.abs(orbit)>.96||Math.abs(pitch)>.64)return null
  // Our waving hand can pass straight across the other person's eyes.
  // Pick the quiet shoulder before either person waves. If both hands are
  // occupied, gripMask applies the same temporary release as PlayerAvatar.
  const quiet=gripMask(hands,greeting,performance.now())===RIGHT?1:-1
  let side=quiet*(.17+.032*clamp((.33-distance)/.20,0,1))
  if(Math.abs(orbit+Math.atan2(side,distance+.18))>.96)side=-side
  const f={person,x,z,yaw,pitch,eye,orbit,progress:0,weight:0,input:lookInput.sequence,
    arm:.18,side,
    rise:clamp(.018+.54*(eye-head),.016,.071),deltaYaw:0,deltaPitch:0}
  if(!chooseSide(f,person,x,z,head,floor,yaw,clip))return null
  return f
}

// Framing belongs to the mounted walking camera, never the movement yaw,
// player's preferred field of view, save, or NPC identity. A drag wins on
// the current frame. Its deltas keep flowing during the short return blend.
export function conversationFrame(framing,person,dt,mode,yaw,pitch,x,z,head,floor,blocked,manual,clip){
  let f=framing.street
  if(blocked||framing.reduce?.matches||mode!=='third'){
    if(!person)framing.street=null
    else if(f?.person!==person||!f.stopped||f.progress)
      framing.street={person,stopped:true,progress:0}
    return null
  }
  if(f?.person!==person&&!f?.progress)f=framing.street=null
  if(!f&&person){
    f=framing.street=arrange(person,x,z,head,floor,yaw,pitch,clip)
      ??{person,stopped:true,progress:0}
  }
  if(!f||(f.stopped&&!f.progress))return null
  if(Math.hypot(x-f.x,z-f.z)>.7){
    framing.street=null
    return null
  }
  if(manual||lookInput.sequence!==f.input||Math.abs(signed(yaw-f.yaw))>.001||Math.abs(pitch-f.pitch)>.001)
    f.manual=true
  if(f.manual||f.person!==person)f.stopped=true
  const seconds=f.manual?.32:f.stopped?.51:.65
  f.progress=clamp(f.progress+(f.stopped?-1:1)*clamp(dt,0,.1)/seconds,0,1)
  if(!f.progress){
    if(f.person!==person)framing.street=null
    return null
  }
  f.weight=smooth(f.progress)
  return f
}

export function shoulder(f,position,x,z,head,yaw){
  const sn=Math.sin(yaw+f.orbit),cs=Math.cos(yaw+f.orbit)
  desired.set(x+sn*f.arm+cs*f.side,head+f.rise,z+cs*f.arm-sn*f.side)
  // Ease the long follow boom in depth so apparent size does not jump just
  // before the camera arrives. The caller still sweeps the whole boom.
  position.lerp(desired,f.weight*(1.94-.94*f.weight))
}

export function lookAtSpeaker(f,camera,yaw,pitch,width=globalThis.innerWidth){
  if(!f.manual){
    const dx=camera.position.x-f.person.x,dz=camera.position.z-f.person.z
    const distance=Math.max(.07,Math.hypot(dx,dz))
    const tan=Math.tan(camera.fov*Math.PI/360)
    // Match nearbyTalk.css. The card sits left on wide views, low on phones.
    const side=(camera.aspect>=1&&(width??500)>=500)||width>=1065
    const offset=side?Math.atan(.12*tan*camera.aspect):0
    const target=Math.atan2(f.eye-camera.position.y,distance*Math.cos(offset))
    f.deltaYaw=clamp(signed(Math.atan2(dx,dz)+offset-yaw),-1.1,1.1)
    f.deltaPitch=clamp(target-Math.atan((side?.2:.34)*tan)-pitch,-.83,.83)
  }
  camera.rotation.set(clamp(pitch+f.deltaPitch*f.weight,-1.49,1.51),yaw+f.deltaYaw*f.weight,0,'YXZ')
}
