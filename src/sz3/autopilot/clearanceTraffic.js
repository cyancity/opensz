import { trafficLanes } from '../avenue/mobileCollision.js'
import { trafficPose, TYPES } from '../avenue/trafficFlow.js'
import { CollisionGrid } from '../collision/grid.js'
import { BRAKE_DELAY } from './speed.js'

// All distances here are in u. Build only the small local subset, once per
// query, never per bend. Use physical poses (including passing and bus bays).
const pose = {}
export function trafficNear(x, z, range) {
  const lanes = trafficLanes()
  if (!lanes) return null
  // Padding includes the bus corner, nose and lateral tracking error.
  range += 2
  let grid = null
  const motion = []
  for (const { road, cars, dir, lane } of lanes) {
    if (road && (x + range < road.west || x - range > road.east ||
                 z + range < road.zMin || z - range > road.zMax)) continue
    for (let j = 0; j < cars.length; j++) {
      const c = cars[j]
      if (Math.abs(c.x - x) > range) continue
      const p = trafficPose(c, dir, lane, pose)
      if (Math.abs(p.z - z) > range) continue
      grid ??= new CollisionGrid()
      const w = TYPES[c.kind].width * c.scale / 10
      grid.box(p.x, p.z, w * 2, c.half * 2, 1, p.yaw)
      if (c.v > 0) {
        const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw)
        // advanceLane limits speed and emergency deceleration along x.
        // Convert both to distance along the car's heading on sloped lanes.
        const dx=p.x-x, dz=p.z-z
        motion.push({ x:p.x, z:p.z, sn, cs, w, h:c.half, speed:c.v/Math.abs(sn),
          ahead:dx*sn+dz*cs, offset:dx*cs-dz*sn,
          decel:(c.kind==='bus' ? 1.19 : 1.57)/Math.abs(sn) })
      }
    }
  }
  return grid && {grid,motion}
}

// HUD only. A leading car must explain the measured gap. A crossing,
// adjacent lane or projected merge can also limit speed, but isn't following.
export function followsLeader(q) {
  if (!(q.best>0 && q.best<Infinity && q.best===q.trafficGap)) return false
  const sn=Math.sin(q.v.yaw), cs=Math.cos(q.v.yaw)
  for (const c of q.flow.motion) {
    if (c.ahead<=0 || c.sn*sn+c.cs*cs<.965 || Math.abs(c.offset)>q.trafficR+c.w) continue
    // Allow 0.9 m for the difference between a curved route and its tangent.
    if (Math.abs(c.ahead-c.h-q.nose-q.best)<=.18) return true
  }
  return false
}

// A shallow cut-in is avoidable even when only our rear would be hit.
// Work in the other driver's frame: their lateral strip is stationary.
// Yield before entering it, while they can still pass us on the side.
export function mergeGap(q,x,z,tx,tz,length,start) {
  const speed=Math.max(0,q.v.speed||0)/5
  // Keep the first five metres visible even during a stop and restart.
  const horizon=Math.min(q.limit-q.reach,Math.max(1,speed*2))
  if (!q.flow?.motion.length || start>horizon) return Infinity
  let first=Infinity
  for (const c of q.flow.motion) {
    const dot=c.sn*tx+c.cs*tz
    if (dot<.8 || Math.abs(c.offset)<=q.trafficR+c.w) continue
    const side=c.cs*tx-c.sn*tz
    if (Math.abs(side)<1e-6 || side*c.offset<=0) continue
    const along=q.reach+c.h
    if (c.ahead>along) continue
    const lateral=(c.x-x)*c.cs-(c.z-z)*c.sn
    if (lateral*side<=0) continue
    // Include the same lateral buffer as advanceLane so a yielding player
    // can stop outside the strip where the other driver must stop too.
    const width=q.trafficR+c.w+q.reach*Math.abs(side)+.054
    const entry=Math.max(0,(Math.abs(lateral)-width)/Math.abs(side))
    if (entry>length || start+entry>horizon) continue
    // Allow the same reaction time as our own stopping plan. Projecting
    // all the way to entry at crawling speed would block even distant cars.
    const distance=start+entry
    const closing=c.speed-speed*dot
    const timeToEntry=speed>0 ? distance/speed : Infinity
    const delay=closing>0 ? Math.min(BRAKE_DELAY,timeToEntry) : timeToEntry
    if (-c.ahead>along+.1+closing*delay+Math.max(0,closing)**2/(2*c.decel)) continue
    first=Math.min(first,distance)
  }
  return first
}

export function trafficCast(grid, x, z, tx, tz, r, span) {
  if (!grid) return Infinity
  const t = grid.sweep(x, z, x + tx * span, z + tz * span, r, 0, 0)
  return t < 1 ? t * span : Infinity
}

// For crossing traffic only, intersect time intervals on both rectangles'
// four separating axes. A car outside the lane now can arrive during our
// passage. Restrict extrapolation to two seconds and the current segment.
export function crossingGap(q,x,z,tx,tz,length,start) {
  const speed=q.v.speed/5
  if (!q.flow?.motion.length || !(speed>0) || start>=speed*2) return Infinity
  const begin=start/speed, finish=Math.min(2,(start+length)/speed,(q.limit-q.reach)/speed)
  if (finish<begin) return Infinity
  let first=Infinity, enter, leave
  function overlaps(pos,rate,extent) {
    if (Math.abs(rate)<1e-8) return Math.abs(pos)<=extent
    const a=(-extent-pos)/rate, b=(extent-pos)/rate
    enter=Math.max(enter,Math.min(a,b))
    leave=Math.min(leave,Math.max(a,b))
    return enter<=leave
  }
  for (const c of q.flow.motion) {
    const side=c.sn*tz-c.cs*tx, s=Math.abs(side)
    if (s<.4) continue
    const dot=c.sn*tx+c.cs*tz, d=Math.abs(dot)
    const dx=c.x-x, dz=c.z-z
    const across=dx*tz-dz*tx
    if (across*side>=0) continue
    enter=begin
    leave=finish
    const w=q.trafficR, h=q.reach
    if (!overlaps(across,c.speed*side,w+s*c.h+d*c.w)) continue
    const along=dx*tx+dz*tz+start
    if (!overlaps(along,c.speed*dot-speed,h+d*c.h+s*c.w)) continue
    if (!overlaps(dot*along+side*across,c.speed-dot*speed,c.h+d*h+s*w)) continue
    if (!overlaps(dot*across-side*along,side*speed,c.w+s*h+d*w)) continue
    // A rear-only pass cannot be avoided by braking.
    if (along+(c.speed*dot-speed)*enter+d*c.h+s*c.w<0) continue
    first=Math.min(first,speed*enter)
  }
  return first
}
