import {drive} from '../../../drive/store.js'
import {motion,parkedAt} from '../../../sz3/contact.js'
import {gesturePose} from '../../../sz3/avatar/gestures.js'
import {getPedestrians,keepSpeaker,waveBack} from '../../../sz3/avatar/crowdMotion.js'
import {streetFrame} from '../../../sz3/postcard/street.js'
import {sweepAt} from '../../../sz3/collision/world.js'
import {blockedByTraffic} from '../../../sz3/avenue/mobileCollision.js'
import {streetId} from '../../identity.js'
import {gap} from './frame.js'

export function canTalk(s,car=drive,body=motion,pose=gesturePose){
  return !s.ride&&!s.portrait&&!s.job&&!s.task?.until&&s.camMode!=='overlook'&&
    car.mode==='walk'&&!car.bicycle&&!car.photoActive&&!body.stun&&!body.air&&!body.respawn&&
    !pose.slide&&!pose.slideJump
}

// The only source of subjects is the local pedestrian simulation. Room
// participants and postcard subjects never enter the matching path.
export function matchSpeaker(source,identity,people){
  if(!identity?.friend||!streetId(identity.id)||!Number.isInteger(source?.generation))return null
  const b=people.find(p=>p.id===source.id)
  if(!b||b.generation!==source.generation||b.status==='recovering'||!Number.isFinite(b.yaw)||
    b.look!==source.look||b.friendId!==source.friendId||b.residentId!==source.residentId||
    b.friendId!=null&&b.friendId!==identity.id||b.residentId!=null&&b.residentId!==identity.id)return null
  return b
}

// The next proximity shortcut can continue a conversation even when a
// passer-by crosses between us. Explicit taps never use this preference.
export function photoPartner(recent,pos,now,encounters,people){
  if(!recent||now<recent.at||now-recent.at>3500||!encounters.current(recent.identity)||
    !(Math.hypot(pos[0]-recent.x,pos[1]-recent.z)<.14))return null
  return matchSpeaker(recent.person,recent.identity,people)
}

function occupied(x,z,h){
  return parkedAt(x,z,.035,h)||blockedByTraffic(x,z,.035,h)
}
function throughCar(a,b,y0,y1){
  const steps=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.13))
  for(let i=0;i<=steps;i++){
    const t=i/steps
    if(occupied(a.x+t*(b.x-a.x),a.z+t*(b.z-a.z),y0+(y1-y0)*t))return true
  }
  return false
}
export function safeStanding(a,b,camera){
  const reason=gap(a,b)
  if(reason)return reason
  for(const p of [a,b]){
    const frame=streetFrame({x:p.x,z:p.z,camera})
    if(!frame?.safe||Math.abs(frame.floor-p.y)>.04)return '到旁边的人行道站稳，我们再拍。'
  }
  if(sweepAt(a.x,a.z,b.x,b.z,.018,.22,.22)<1||throughCar(a,b,.18,.18))
    return '我们中间有东西挡着，换个地方试试。'
  return ''
}
export function unobstructed(eye,p,people){
  const start=eye.y-p.y,offset=p.offset||0
  const shoulder=offset+p.height*.68
  if(start<.065||sweepAt(eye.x,eye.z,p.x,p.z,.02,start,offset+p.height*.91)<1||
    sweepAt(eye.x,eye.z,p.x,p.z,.02,start,shoulder)<1||
    throughCar(eye,p,start,shoulder))return false
  const dx=p.x-eye.x,dz=p.z-eye.z,len2=dx*dx+dz*dz
  for(const n of people){
    if(n.id===p.id||n.status==='recovering')continue
    const x=n.x-eye.x,z=n.z-eye.z
    const t=(x*dx+z*dz)/len2
    if(t<=0||t>=1||(x-dx*t)**2+(z-dz*t)**2>.066**2)continue
    const height=eye.y+t*(p.y+offset+p.height*.85-eye.y)
    if(height>n.y&&height<n.y+n.height*1.04)return false
  }
  return true
}

export const selfOffset=()=>gesturePose.eyeOffset||0
export function streetPair(current,encounters,sz,state){
  if(current.pending||!encounters.current(current.identity)||gesturePose.seat||!canTalk(state))return null
  const people=getPedestrians()
  const b=matchSpeaker(current.person,current.identity,people)
  if(!b)return null
  const a={x:sz.pos[0],z:sz.pos[1],y:sz.stepFloor,height:state.appearance?.height/500,offset:selfOffset()}
  return {a,b,clear:(eye,p)=>unobstructed(eye,p,people)}
}
export function greet({a,b}){
  return waveBack(a.x,a.z,0,1.6,b)!==null
}
// Renew the existing short conversation only for this exact walker.
// The second point is a gaze target in front of them, never a move.
export function faceLens({a,b},eye){
  if(!keepSpeaker(b,a.x,a.z))return false
  if(!eye)return true
  const yaw=Math.atan2(eye.x-b.x,eye.z-b.z)
  return keepSpeaker(b,b.x+.045*Math.sin(yaw),b.z+.045*Math.cos(yaw),.08)
}
export const releaseSpeaker=person=>keepSpeaker(person,0,0,0)
