import {streetTerrain as walkable,XMIN,XMAX,ZMIN,ZMAX} from '../../maps/streetGrid.js'
import {sweepAt} from '../collision/world.js'
import {expoGround} from '../geo/centralPlazaLayout.js'
import {onMallCourt} from './parkingBays.js'
import {EDGE,onAvenue,junctionAt,roadZ,slopeAt} from './axis.js'
import {clearOfBay} from './boulevardDetails.js'
import {pedestrianGround} from './walkSafety.js'
import {kerbStopBlocked} from './curbside/layout.js'
import {exitSpot} from './exitSpot.js'
import {halfLength,halfWidth} from '../motoring/vehicleFootprint.js'

// 5 m/u. The verge hedge ends at +.36 and the tactile strip starts at +1.09.
// Reserve a 2.2 m wide space in between, parallel to the nearest carriageway.
const KERB=.72, HALF_WIDTH=.22, HALF_LENGTH=.485

// Reject the whole traffic corridor, including temporarily empty lanes.
// The same off-road mask is used for ordinary calls and workshop previews.
export function parkingNear(pos,yaw,blocked=()=>false,vehicle=null) {
  const [x,z]=pos
  const length=vehicle?halfLength(vehicle)*.2:HALF_LENGTH
  const width=vehicle?halfWidth(vehicle)*.2:HALF_WIDTH
  const valid=(p)=>{
    const distance=Math.hypot(p.x-x,p.z-z)
    if (distance>3.9 || distance<.8) return false
    const dx=Math.sin(p.yaw),dz=Math.cos(p.yaw)
    // Check both sides of both bumpers as well as the centre. No diagonal
    // fallback across the tactile path, bus stop, median or a turning lane.
    for(const offset of [-length,0,length]){
      const px=p.x+dx*offset,pz=p.z+dz*offset
      for(const side of [-width,0,width]){
        const u=px+dz*side,v=pz-dx*side
        if(u<XMIN+4||u>XMAX-4||v<ZMIN+4||v>ZMAX-4||!walkable(u,v)||
          !pedestrianGround(u,v)||onMallCourt(u,v)||expoGround(u,v)>.001)return false
        if(onAvenue(u,v,2)){
          const d=v>roadZ(u,1)?1:-1
          if(!clearOfBay(u,d)||Math.abs(v-roadZ(u,d))>=EDGE+1.07)return false
        }
      }
    }
    // Sweep continuously through thin posts, bushes and walls, reserving
    // space to pull forward. Do not put the car across a hedge from the player.
    if(sweepAt(p.x-dx*length,p.z-dz*length,p.x+dx,p.z+dz,.27)<1 ||
       sweepAt(x,z,p.x,p.z,.068)<1)return false
    for(const offset of [-length,0,length]){
      // Only the centre sample passes the full candidate pose. Door checks
      // below retain their own walking radius and never stand in for a car.
      if(kerbStopBlocked(p.x+dx*offset,p.z+dz*offset)||
        blocked(p.x+dx*offset,p.z+dz*offset,undefined,offset===0?p:undefined))return false
    }
    const exit=exitSpot(p.x,p.z,p.yaw,blocked,vehicle)
    return !!exit && !!pedestrianGround(...exit) && sweepAt(p.x,p.z,...exit,.074)===1
  }
  if(onAvenue(x,z,2.7)){
    const d=Math.abs(z-roadZ(x,1))<Math.abs(z-roadZ(x,-1))?1:-1
    for(const off of [1.55,2.8,-1.55,-2.8,3.65,-3.65,0]){
      const u=x+d*off
      if(junctionAt(u,1))continue
      const p={x:u,z:roadZ(u,d)+d*(EDGE+KERB),yaw:Math.atan2(d,d*slopeAt(u,d))}
      if(valid(p))return p
    }
  }
  // Changing the camera by a few degrees must not hide the only open space.
  const unit=Math.PI/6, first=Math.round(yaw/unit)
  for(const dist of [1.55,2.8,3.7]){
    for(const step of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
      const angle=(first+step)*unit
      const p={x:x-Math.sin(angle)*dist,z:z-Math.cos(angle)*dist,yaw:angle+Math.PI}
      if(valid(p))return p
    }
  }
  return null
}
