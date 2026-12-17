import {field} from '../../mods/activities/ui/field.js'
import {nearestPedestrian} from '../avatar/crowdMotion.js'
import {motion} from '../contact.js'
import {LOC_MAP} from '../locations.js'
import {gesturePose} from '../avatar/gestures.js'
import {seatNear} from '../avatar/seats.js'
import {solidAt,sweepAt} from '../collision/world.js'
import {repairSeconds} from '../carCondition.js'
import {getPeers} from '../stories/bridge.js'
import {view} from '../guide/camera.js'
import {Vector3} from 'three'

// Only street frames exposed by the visibility-filtered bridge. Never use
// the room roster or keep a member ID/position in the HUD snapshot.
const projected=new Vector3()
export function playerInView([x,z],camera=view.camera){
  if(!camera)return false
  const eye=camera.position
  let peers
  try{peers=getPeers()}catch{return false}
  return Array.isArray(peers)&&peers.some(peer=>{
    const s=peer?.state
    if(peer?.hidden||peer?.online===false||s?.scene!=='street'||s.car!==0||!Number.isFinite(s.height))return false
    if(!(Math.hypot(s.x-x,s.z-z)<=1.6)||Math.hypot(s.x-eye.x,s.z-eye.z)<.058)return false
    // Street units are 5 m. Match the head clearance used by the name badge.
    const head=s.y+s.height/500*.89
    projected.set(s.x,head,s.z).project(camera)
    return Math.abs(projected.x)<=1&&Math.abs(projected.y)<=1&&Math.abs(projected.z)<=1&&
      sweepAt(eye.x,eye.z,s.x,s.z,.008,eye.y-.075,head-.075)>=1
  })
}

// Poll at HUD cadence. Keep the last snapshot so a walker changing IDs
// inside the interaction radius never forces a render on each simulation tick.
export function personNearby([x,z]){
  return !!nearestPedestrian(x,z,1.6)
}
export function seatAction([x,z]){
  if(gesturePose.id==='sit')return '起身'
  if(motion.air||motion.queued)return ''
  return seatNear(x,z,solidAt)?'坐下':''
}

// 只缩写步行交互已经选中的地点，不另找最近店铺或依赖浮标距离。
export function interactionPlace(near,around,task){
  if(around.step)return
  if(!near){
    if(around.stamp)return '打卡'
    if(around.person)return '对话'
    return
  }
  const loc=LOC_MAP[near]
  if(loc?.front)return loc.name.replace('餐厅','')
  if(task||around.vehicle||around.blocked||loc?.type!=='shop')return
  if(loc.name.endsWith('便民店'))return '便民店'
  if(loc.name.endsWith('便利店'))return '便利店'
  if(loc.name.endsWith('花店'))return '花店'
}

export function nearbyActions(state,atStep,previous){
  const stamp=field.canInteract()
  const blocked=!!(motion.stun||motion.respawn)
  const car=state.nearVehicleState
  const bicycle=car?.kind==='bicycle'
  const seconds=!bicycle&&car?.condition===0?Math.max(1,repairSeconds(car)):0
  const vehicle=bicycle||!!state.nearVehicle,step=!!atStep,seat=seatAction(state.pos),person=personNearby(state.pos)
  const talkPlace=person&&playerInView(state.pos)?'街坊对话':undefined
  if(previous&&previous.blocked===blocked&&previous.stamp===stamp&&previous.seconds===seconds&&
    previous.vehicle===vehicle&&previous.step===step&&
    previous.bicycle===bicycle&&previous.seat===seat&&previous.person===person&&previous.talkPlace===talkPlace)return previous
  return {vehicle,bicycle,seconds,step,seat,person,stamp,talkPlace,blocked}
}
