import {crossingLegs} from '../avenue/signalLayout.js'
import {exitsBeforeStop} from '../avenue/sideLinks.js'
import {indexSegments} from './network.js'

// A measured bar has one approach, facing the traffic travelling (fx,fz).
// Include enough *downstream* space in the lookup to sweep a long sub-step.
// The driver and planner both intersect the same finite painted segment.
export const streetStops = crossingLegs().flatMap(l => l.stop ? [l.stop] : [])
const grid = indexSegments()
for (const stop of streetStops) {
  const {x,z,fx,fz,length} = stop
  grid.add([x-16*fx,z-16*fz],[x+12*fx,z+12*fz],stop,length/2+.1)
}

export const nearbyBars = (x,z) => grid.at(x,z)

export function crossingFraction(stop,ax,az,bx,bz) {
  const dx=bx-ax, dz=bz-az
  const along=dx*stop.fx+dz*stop.fz
  if (along <= .75*Math.hypot(dx,dz)) return null
  const initial = stop.distance(ax,az)
  if (initial < -1e-8 || initial >= along-1e-8) return null
  const t = Math.max(0, initial/along)
  return stop.contains(ax+t*dx,az+t*dz) ? t : null
}

export function judgeStreetLights(result,motion,moving,dt,last) {
  const {x,z,prevX,prevZ,yaw,speed,now} = motion
  if (!Number.isFinite(now) || now<0 || !Number.isFinite(yaw) || !(speed>=0)) return last
  const list = nearbyBars(x,z)
  if (!list.length) return last
  const time=now/1000, fx=Math.sin(yaw), fz=Math.cos(yaw)
  let crossing=null, earliest=1
  for (const {data:stop} of list) {
    if (fx*stop.fx+fz*stop.fz < .75) continue
    const d=stop.distance(x,z)
    if (d>=-1e-8 && d<=16 && d*5<result.signalDistanceM && stop.contains(x,z) &&
        !exitsBeforeStop(stop,x,z,fx,fz,d)) {
      result.signalDistanceM=Math.max(0,d*5)
      result.redAhead=stop.color(time)==='red'
    }
    if (!moving || !speed || !(dt>0) || stop===last || d>=-1e-8) continue
    const t=crossingFraction(stop,prevX,prevZ,x,z)
    if (t===null || t>=earliest) continue
    const when=time-(1-t)*dt
    if (when>=0 && stop.color(when)==='red') {
      earliest=t
      crossing=stop
    }
  }
  if (crossing) result.events.push('red')
  return crossing || last
}
