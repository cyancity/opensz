import {seatFront} from './meetingSeat.js'
import {solidAt,routeClear} from '../collision/world.js'
import {pedestrianGround} from '../avenue/walkSafety.js'
import {parkedAt} from '../contact.js'
import {touchesBike} from '../cycling/session.js'
import {blockedByTraffic} from '../avenue/mobileCollision.js'

const body=.071,approach=.092 // walking body and the navigator's preferred clearance
const paved=(x,z)=>!!pedestrianGround(x,z)&&!parkedAt(x,z,body)&&!touchesBike(x,z,body)
function occupied(x,z,r,foot=0){
  return solidAt(x,z,r,foot)||parkedAt(x,z,r,foot)||touchesBike(x,z,r,foot)||blockedByTraffic(x,z,r,foot)
}

// A bearing is never a suggested road crossing. Check the end first, then
// only a short straight segment, on demand while the sheet is visible.
// No A* search per member, no promise that a distant path is unobstructed.
export function meetingPath(from,point){
  if(!point||!from)return {note:'等朋友更新位置'}
  const [x,z]=point,[a,b]=from
  if(!paved(x,z)||blockedByTraffic(x,z,body)||!routeClear(x,z,x,z,body)){
    return {note:'约在人行道上碰面'}
  }
  const metres=Math.hypot(x-a,z-b)*5
  const mark=metres>=6
  if(!paved(a,b))return {note:'先回人行道',mark}
  if(metres>25)return {note:'看地图找步道',mark}
  if(!routeClear(a,b,x,z,body,paved))return {note:'别直穿 · 找步道绕行',mark}
  return {note:mark?'可沿步道靠近':'可走近 · 在同行发短语',mark}
}

// Only the local click handler needs the exact endpoint. The sheet retains
// the direction, hint and availability, never the coordinate or an old pose.
export function companionTarget(circle,id,from,heading){
  const where=circle.relative(id,{heading})
  if(where.scene!=='street'||!from||(!where.checkWalk&&!where.checkSeat))return where
  const current=circle.position(id)
  if(!current)return {scene:'away'}
  let point=current
  if(where.checkSeat){
    // Neither stepping away from the bench nor a stale local pose should
    // turn an encounter inside six metres into a distant navigation target.
    if(Math.hypot(current[0]-from[0],current[1]-from[1])*5<6)return where
    point=seatFront(current,occupied)
    if(!point||!pedestrianGround(...point)||occupied(...point,approach)||!routeClear(...point,...point,approach)){
      return {...where,note:'朋友坐着 · 座前暂时不通'}
    }
  }
  const path=meetingPath(from,point)
  if(where.checkSeat&&!path.mark)return where
  const note=where.checkSeat?'座前碰面 · '+path.note:path.note
  return {...where,note,point:path.mark?point:null}
}
