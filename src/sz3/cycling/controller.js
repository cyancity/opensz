export {rider} from './session.js'
import {drive,emitDrive} from '../../drive/store.js'
import {rider,nearBike,checkIn,checkOut,touchesBike} from './session.js'
import {hitRide,stepRide} from './dynamics.js'
import {advanceWalker,safeSpot} from '../collision/move.js'
import {sweepAt} from '../collision/world.js'
import {motion} from '../contact.js'
import {space,landing,crowdedBike} from './landing.js'
import {avoidPeople,nearestPedestrian} from '../avatar/crowdMotion.js'
import {stopGesture,setLocomotion,gesturePose} from '../avatar/gestures.js'
import {clearMoves} from '../movement/slide.js'
import {wantsTouch} from '../touch/input.js'
import {toast,set,sz} from '../store.js'

const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
function release(){
  stopGesture()
  setLocomotion()
  motion.queued=false
  motion.launch=null
  sz.nearVehicle=sz.nearVehicleState=null
  globalThis.window?.dispatchEvent?.(new Event('sz-controls-release'))
  drive.bicycle=rider.active
  emitDrive()
}
function placeAfterReturn(pos){
  if(pos&&touchesBike(pos[0],pos[1],.071)){
    const open=safeSpot(pos[0],pos[1])
    pos[0]=open[0];pos[1]=open[1]
  }
}
export function clearRide(pos){
  if(!checkIn(null))return
  placeAfterReturn(pos)
  release()
}

function onFoot(pos){
  const spot=landing(...pos,rider.yaw)
  if(spot){
    pos[0]=spot.foot[0];pos[1]=spot.foot[1]
  }
  const parked=spot?.bike
  const metres=Math.round(rider.distance)
  checkIn(parked)
  placeAfterReturn(pos)
  release()
  toast((parked?'已停好单车':'单车已归还站点')+(metres>=5?' · 骑行 '+metres+' 米':''))
}

function boarding(pos,moves,cam,pitch,frozen){
  const request=rider.request
  rider.request=null
  if(!request||frozen||motion.air||motion.queued||motion.height>.055||gesturePose.streetCardOpen)return
  const [x,z]=pos
  const fresh=nearBike(x,z,sz.stepFloor??.075)
  if(fresh!==request||crowdedBike(x,z,fresh)){
    toast('车旁有点挤，换一辆或靠近再试')
    return
  }
  if(!checkOut(fresh))return
  pos[0]=fresh.x;pos[1]=fresh.z
  clearMoves(moves)
  release()
  set({route:null,portrait:false,near:null})
  cam.current+=angle(fresh.yaw+Math.PI-cam.current)
  pitch.current=-.12
  toast('共享单车 · 沿街慢骑，留意行人')
}

function followBike(cam,dt){
  const yaw=cam.current
  // Preserve intentional camera drag while following a bend. Only the
  // heading of the vehicle controls the front wheel, never the camera.
  if(rider.look!=null&&Math.abs(angle(yaw-rider.look))>.0005)rider.hold=1.25
  else rider.hold=Math.max(0,rider.hold-dt)
  if(!rider.hold&&Math.abs(rider.speed)>.42)cam.current+=angle(rider.yaw+Math.PI-yaw)*(1-Math.exp(-dt*6.3))
  rider.look=cam.current
}

export function roll(pos,moves,cam,pitch,dt,ix,iy,sprint,keys,frozen,eye){
  if(rider.request)boarding(pos,moves,cam,pitch,frozen)
  if(!rider.active)return false
  const x=pos[0],z=pos[1],stop=rider.stopping
  rider.dt=dt
  rider.liftToast=Math.max(0,(rider.liftToast||0)-dt)
  if(frozen)hitRide(rider)
  const lift=keys.KeyC||keys.cycleLift
  keys.cycleLift=false
  const brake=frozen||stop||!!keys.Space
  const {dx,dz,liftHint}=stepRide(rider,{forward:brake?0:iy,steer:brake?0:ix,
    brake,sprint:!!sprint,lift:!frozen&&!stop&&!!lift},dt)
  if(liftHint&&rider.liftToast<=0){
    const touch=wantsTouch()
    if(liftHint==='slow'){
      toast(touch?'先骑起来再按住「抬轮」翘头':'先骑起来再按住 C 翘头')
      rider.liftToast=1.2
    }else if(liftHint==='over'){
      toast(touch?'翘太高了，松一下油门或点刹车稳住':'翘太高了，松油或点刹车控一下')
      rider.liftToast=1.6
    }
  }

  // Sweep both wheels as well as the centre, and never move a pedestrian
  // to make space. A rider may always push the bike back out of a corner.
  const reverse=rider.speed<0?-1:1
  const vx=Math.sin(rider.yaw)*reverse,vz=Math.cos(rider.yaw)*reverse
  const noseX=x+vx*.136,noseZ=z+vz*.136
  const reach=Math.hypot(dx,dz)
  const blocked=reach>0&&(
    (!space(noseX+dx,noseZ+dz,.053)&&space(noseX,noseZ,.053))||
    (sweepAt(x,z,noseX+dx,noseZ+dz,.046,.125,.125)<1&&sweepAt(x,z,noseX,noseZ,.046,.125,.125)>=1)||
    !!nearestPedestrian(noseX+dx,noseZ+dz,.14)
  )
  advanceWalker(pos,blocked?0:dx,blocked?0:dz,dt,eye*180/167.2)
  if(!frozen)avoidPeople(pos,x,z,motion.height)
  const travelled=Math.hypot(pos[0]-x,pos[1]-z)
  if(blocked||(reach>.00005&&travelled<reach*.2))hitRide(rider)
  rider.distance+=Math.min(travelled,reach)*5
  sz.yaw=rider.yaw
  followBike(cam,dt)
  if(stop&&Math.abs(rider.speed)<.05&&!motion.air&&!frozen)onFoot(pos)
  return true
}
