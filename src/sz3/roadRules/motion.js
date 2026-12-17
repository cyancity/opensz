import {METERS_PER_U} from '../geo/scale.js'

// speed 是子步末的带符号车速。零速也可能因解穿透而换位置，不能据此记越线。
export function hasTravel(s,dt) {
  return dt>0 && Number.isFinite(s.speed) && s.speed!==0 &&
    (s.x!==s.prevX || s.z!==s.prevZ)
}

// 路网切线不一定是单位向量。用路缘修正后的位移，倒车和漂移都不再翻转车头角。
export function againstLane(s,lane,dt) {
  if (lane.junction || lane.tx==null || Math.abs(s.speed)<3) return false
  const dx=s.x-s.prevX,dz=s.z-s.prevZ
  const back=-(dx*lane.tx+dz*lane.tz)/Math.hypot(lane.tx,lane.tz)
  return back*METERS_PER_U>=3*dt-1e-9 && back>.65*Math.hypot(dx,dz)
}
