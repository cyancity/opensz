import {bridgeHeightAt} from '../collision/fixtures.js'
import {avenueHeight} from '../avenue/axis.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {Y} from '../geo/surfaceLevels.js'

// Stationary cars rest on the same paving as pedestrians. Keep the cached
// footprint local to this street, independent of physics and saved vehicles.
const road=.061
const parked=new WeakMap()
function measure(v,x,z){
  const prior=parked.get(v)
  if(prior&&prior.x===x&&prior.z===z)return prior.y
  // Never lift a car onto an exhibition staircase or another walkable roof.
  const floor=streetFloorAt(x,z)
  const y=floor<=Y.curb?floor:road
  parked.set(v,{x,z,y})
  return y
}

export function vehicleFloor(v,driving){
  const x=v.x*.2,z=v.z*.2
  const lift=driving?v._curb||0:0
  const fixed=avenueHeight(x,z)||bridgeHeightAt(x,z)
  if(fixed>Y.curb)return fixed+lift
  // Blend out the kerb correction smoothly while pulling away. Use the old
  // continuous road plane at speed so seams cannot shake the camera.
  const speed=driving?Math.max(Math.hypot(v.vx||0,v.vz||0),Math.abs(v.speed||0)):0
  if(speed>=3||lift)return Math.max(fixed,road)+lift
  const t=speed/3,y=measure(v,x,z)
  return Math.max(fixed,y+(road-y)*t*t*(3-2*t))
}

// Hide a single parent, keeping individual cockpit masks, skid lifetimes,
// saved cars and the local traffic simulation intact for the return trip.
export function showLocalFleet(group,panel){
  if(group)group.visible=panel!=='scenic'
}
