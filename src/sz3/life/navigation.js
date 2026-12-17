import {safeSpot} from '../collision/move.js'
import {inSceneBounds} from '../geo/scale.js'
import {routeAround,routeClear} from '../collision/world.js'
import {pedestrianGround} from '../avenue/walkSafety.js'
import {
  dropAt,pickupPassage,pickupIsland,islandPassage,islandCrossing,southSide,insertPickupWaits,canEndNearby,
} from '../roadRules/pickup.js'
import {parkedAt} from '../contact.js'
import { drive } from '../../drive/store.js'
import { autopilot } from '../script/autopilot.js'
import { stepDistance, taskStep } from './contracts.js'
import { set, sz, toast, getState, onPinReplaced } from '../store.js'

export const targetOf=s=>s.route?.target || s.pin || taskStep(s) || s.delivery
export function markPlace(raw,name='我的标记',whileTogether=null){
  if(!inSceneBounds(...raw,2)){toast('这里尚未开放，请选择地图内的地点');return null}
  const pos=safeSpot(...raw)
  const pin=whileTogether?{kind:'pin',name,pos,scope:'companion'}:{kind:'pin',name,pos,raw,scope:'map'}
  if(autopilot.active)autopilot.onTakeover?.()
  set({pin,route:null})
  if(whileTogether){
    const release=whileTogether(()=>{
      if(getState().pin===pin)set({pin:null})
    })
    onPinReplaced(pin,release)
  }
  return pin
}
export function clearPin(){
  const s=getState()
  if(!s.pin)return
  set({pin:null,...(s.route?.target?.kind==='pin'?{route:null}:{})})
}
export {closestStop} from './fares.js'
export const distanceText=(d)=>d>=200?(d/200).toFixed(1)+' km':Math.round(d*5)+' m'

const notParked=(x,z)=>!parkedAt(x,z,.092)
// routeAround samples extra blockers every .08 u. Leave a player's radius
// plus half a sample interval so a smoothed turn cannot skim the asphalt.
const margin=.115
const guided=(x,z)=>pickupPassage(x,z,margin)&&notParked(x,z)
const guarded=(x,z)=>islandPassage(x,z,margin)&&guided(x,z)
// Check the routed terrain and fixtures at a candidate, even when the
// coarser ambient NPC grid has classified this pavement differently.
const openFoot=(x,z)=>pedestrianGround(x,z)&&notParked(x,z)&&routeClear(x,z,x,z,.092)

// A manual crossing or a map pin can start inside a lay-by. Step out to
// nearby pavement, favouring the requested side, without moving the pin.
// The first escape leg must be clear too; never teleport across a barrier.
function approach(p,towards,leaving){
  const [x,z]=p
  if(!dropAt(x,z,margin)||leaving&&pickupPassage(x,z,margin))return p
  const angle=Math.atan2(towards[1]-z,towards[0]-x)
  let best=null,cost=Infinity
  for(let i=1;i<=18&&i*.1<cost;i++){
    const d=i*.1
    for(let j=0;j<24;j++){
      const turn=j*Math.PI/12,score=d+.32*(1-Math.cos(turn))
      if(score>=cost)continue
      const u=x+d*Math.cos(angle+turn),v=z+d*Math.sin(angle+turn)
      if(!openFoot(u,v))continue
      if(leaving&&!routeClear(x,z,u,v,.071,notParked))continue
      best=[u,v]
      cost=score
    }
  }
  return best
}

function plan(start,end,check){
  const wide=routeAround(...start,...end,.092,check)
  return wide.length?wide:routeAround(...start,...end,.071,check)
}

// Only an endpoint stranded on an island may use a short perpendicular
// exit across the service road. Never open that shortcut for through travel.
function apron(p,lane){
  if(!lane)return [p]
  if(lane.exits.length)return islandCrossing(p,lane,(a,b)=>routeClear(...a,...b,.071,guarded))
  const [x,z]=p
  for(let i=1;i<=25;i++){
    const v=z+i*.1
    if(pickupIsland(x,v)||!openFoot(x,v))continue
    if(routeClear(x,z,x,v,.071,notParked))return [p,[x,v]]
  }
  return null
}
function crossIslands(start,end,a,b){
  const first=apron(start,a),last=apron(end,b)
  if(!first||!last)return []
  const path=plan(first.at(-1),last.at(-1),guided)
  if(!path.length)return []
  return [...first.slice(1),...path,...last.slice(0,-1).reverse()]
}
export function routeBetween(from,to){
  const start=approach(from,to,true),end=approach(to,from,false)
  if(!start||!end)return []
  const a=pickupIsland(...start),b=pickupIsland(...end)
  const pocket=a||b
  // On the forecourt, prefer a measured approach over an expensive grid
  // search through a long strip narrower than its 0.25 u finest step.
  const direct=a!==b&&southSide(start)&&southSide(end)
  let path=direct?crossIslands(start,end,a,b):[]
  if(!path.length)path=plan(start,end,pocket?guarded:guided)
  if(!path.length&&pocket&&!direct)path=crossIslands(start,end,a,b)
  if(path.length&&start!==from)path.unshift(start)
  return insertPickupWaits(from,path)
}
export function navigate(target=targetOf(getState())){
  const state=getState()
  if(!target || state.job || state.task?.until)return
  if(target.scope==='companion'&&state.pin!==target)return
  if(drive.mode==='drive'){toast('请先下车，再使用步行带路');return}
  if(autopilot.active)autopilot.onTakeover?.()
  const path=routeBetween(sz.pos,target.pos)
  if(!path.length){toast('通路受阻，试试换个位置或打车');return}
  set({route:{target,path,index:0,blocked:0},...(target.kind!=='pin'&&state.pin?{pin:null}:{}),panel:null})
}
export function stopWalking(){set({route:null})}

export function nextPoint(route,pos){
  const {path,target}=route
  if(stepDistance(target,pos)<.78&&canEndNearby(pos[0],pos[1]))return null
  while(route.index<path.length){
    const p=path[route.index]
    if(Math.hypot(p[0]-pos[0],p[1]-pos[1])>.001)return p
    route.index++
  }
  return null
}
