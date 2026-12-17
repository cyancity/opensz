import {project} from '../../session.js'
import {walkable} from '../../../maps/streetGrid.js'
import {SPAWN,nearestLocation} from '../../../sz3/locations.js'
import {inSceneBounds,sceneDistanceMeters} from '../../../sz3/geo/scale.js'
import {streetFloorAt} from '../../../sz3/geo/streetFloor.js'
import {pedestrianGround} from '../../../sz3/avenue/walkSafety.js'
import {WALK_Y} from '../../../sz3/avenue/axis.js'
import {Y} from '../../../sz3/streetData.js'
import {solidAt,sweepAt} from '../../../sz3/collision/world.js'
import {directionTo} from '../../../sz3/hud/markers.js'

const anchor = {x:SPAWN[0],z:SPAWN[1],yaw:0}
export const target = point => project(point,anchor)
export const placeAt = (x,z) => nearestLocation(x,z,3.5**2)

function pavement(x,z) {
  if (!inSceneBounds(x,z,-2) || !walkable(x,z) || !pedestrianGround(x,z)) return false
  const y=streetFloorAt(x,z)
  return y===WALK_Y || (y>=Y.sidewalk && y<=Y.paving)
}

export function routeIssue(work,mission) {
  const route=work.missions[mission]
  if (!route) return '路线不存在'
  for (const [step,point] of route.steps.entries()) {
    const b=work.activities.find(row=>row.mission===mission && row.step===step)
    const prefix='第 '+(step+1)+' 站'
    if (b?.template==='wavePair' && !b.solo) return prefix+'需要双人互挥，当前版本暂不支持'
    const {x,z}=target(point)
    if (!pavement(x,z) || solidAt(x,z,.071)) return prefix+'没有安全落脚点'
    if (b?.template==='checkIn' && placeAt(x,z)) return prefix+'与地点交互重叠'
  }
  return ''
}

// Only a short, level, unobstructed approach counts. Recheck live traffic
// along the segment, even when both ends are on the same pavement.
export function clearPath([x,z],to,floor,free) {
  const dx=to.x-x, dz=to.z-z
  if (!Number.isFinite(floor) || !pavement(x,z) || !pavement(to.x,to.z) ||
      Math.abs(floor-streetFloorAt(x,z))>.035 || Math.abs(floor-streetFloorAt(to.x,to.z))>.035 ||
      sweepAt(x,z,to.x,to.z,.065)<1) return false
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.06))
  for (let i=0;i<=n;i++) {
    const a=x+dx*i/n, b=z+dz*i/n
    if (!free(a,b) || !pavement(a,b) || Math.abs(floor-streetFloorAt(a,b))>.035) return false
  }
  return true
}

export function locate(point,{pos,yaw,viewYaw,stepFloor},free) {
  const to=target(point)
  const metres=sceneDistanceMeters(pos[0],pos[1],to.x,to.z)
  const heading=viewYaw==null?yaw:viewYaw+Math.PI
  const arrow=directionTo(pos,[to.x,to.z],heading)
  const reachable=metres<2.8 && clearPath(pos,to,stepFloor,free)
  return {metres,reachable,arrow}
}
