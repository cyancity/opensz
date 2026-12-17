import {pedestrianGround} from '../avenue/walkSafety.js'
import {blockedByTraffic} from '../avenue/mobileCollision.js'
import {nearestPedestrian} from '../avatar/crowdMotion.js'
import {solidAt,sweepAt} from '../collision/world.js'
import {playerFloorAt} from '../geo/streetFloor.js'
import {streetTerrain} from '../../maps/streetGrid.js'
import {parkedAt} from '../contact.js'
import {nearBike,touchesBike} from './session.js'

export function space(x,z,r=.076){
  return !solidAt(x,z,r)&&!parkedAt(x,z,r)&&!touchesBike(x,z,r)&&!blockedByTraffic(x,z,r)
}

// Prefer stepping off to the side. In a row of bikes both handlebars
// can be blocked, so the player may instead walk the bike out lengthwise.
const steps=[[.22,0],[-.22,0],[0,.305],[0,-.305],[.16,.24],[-.16,.24],
  [.16,-.24],[-.16,-.24],[.32,0],[-.32,0],[0,.41],[0,-.41]]
export function landing(x,z,yaw){
  if(!pedestrianGround(x,z)||!space(x,z)||nearestPedestrian(x,z,.14))return null
  const c=Math.cos(yaw),s=Math.sin(yaw),y=playerFloorAt(x,z,yaw)
  for(const [side,along] of steps){
    const u=x+c*side+s*along,v=z-s*side+c*along
    if(!pedestrianGround(u,v)||!streetTerrain(u,v)||!space(u,v)||nearestPedestrian(u,v,.14))continue
    const floor=playerFloorAt(u,v,yaw)
    if(Math.abs(floor-y)>=.04||sweepAt(x,z,u,v,.063,.12,.12)<1)continue
    const other=nearBike(u,v,floor)
    if(other&&(other.x-u)**2+(other.z-v)**2<=side**2+along**2)continue
    return {foot:[u,v],bike:[x,z,y]}
  }
  return null
}

// 上车前确认车位没被墙、车流、别的停车或行人挤住。
export function crowdedBike(x,z,bike){
  return sweepAt(x,z,bike.x,bike.z,.048,.13,.13)<1||blockedByTraffic(bike.x,bike.z,.09)||
    parkedAt(bike.x,bike.z,.074)||!!nearestPedestrian(bike.x,bike.z,.133)
}
