import {parkingNear} from '../avenue/parking.js'
import {exitSpot} from '../avenue/exitSpot.js'
import {pedestrianGround} from '../avenue/walkSafety.js'
import {blockedByTraffic} from '../avenue/mobileCollision.js'
import {getPedestrians,personRadius} from '../avatar/crowdMotion.js'
import {solidAt,sweepAt} from '../collision/world.js'
import {inSceneBounds,METERS_PER_U as M} from '../geo/scale.js'
import {SPAWN} from '../locations.js'
import {streetTerrain} from '../../maps/streetGrid.js'

// 玩家用场景单位，车辆状态用米。不能隔墙、越界或隔着很远叫车。
export function accessible(pos,v){
  const [x,z]=pos,u=v.x/M,w=v.z/M
  return [x,z,v.x,v.z,v.yaw].every(Number.isFinite)&&
    inSceneBounds(x,z,-2)&&inSceneBounds(u,w,-4)&&streetTerrain(x,z)&&
    !solidAt(x,z,.071)&&!blockedByTraffic(x,z,.071)&&
    Math.hypot(x-u,z-w)*M<=8&&sweepAt(x,z,u,w,.05)===1
}

// 与街头召车共用停车约束。修理厂接车区在福田站南侧，随车到达时
// 另找安全的步行落点。拖车只挪车，预留原地玩家的站位。
export function rescueParking(shop,pos,yaw,target,fleet){
  const people=getPedestrians()
  const occupied=(x,z,r=.34)=>
    blockedByTraffic(x,z,r)||
    fleet.some(v=>v!==target&&Math.hypot(x-v.x/M,z-v.z/M)<.61+r)||
    people.some(p=>Math.hypot(x-p.x,z-p.z)<personRadius+r)||
    (!shop&&Math.hypot(x-pos[0],z-pos[1])<.08+r)
  const bay=parkingNear(shop?SPAWN:pos,shop?-1.05:yaw,(x,z,r)=>
    occupied(x,z,r)||(!shop&&Math.hypot(x-target.x/M,z-target.z/M)<.36))
  if(!bay)return null
  const {x,z}=bay,b=target.bound
  if(b&&!(x*M>=b.xmin+1.2&&x*M<=b.xmax-1.2&&z*M>=b.zmin+1.2&&z*M<=b.zmax-1.2))return null
  const foot=shop?exitSpot(x,z,bay.yaw,occupied,target):pos
  if(!foot||shop&&(!pedestrianGround(...foot)||solidAt(...foot,.071,.32)))return null
  return {x:x*M,z:z*M,yaw:bay.yaw,foot,look:Math.atan2(foot[0]-x,foot[1]-z)}
}
