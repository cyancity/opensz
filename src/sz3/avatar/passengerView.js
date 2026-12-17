import { createPassengerCrowd } from './passengerCrowd.js'
import { scenicView } from '../social/pair/scenery.js'
import { SPAWN_POINT } from '../streetData.js'

// Each instanced crowd owns its scratch data. The original walkers stay local
// and keep advancing at the saved position even when the camera is elsewhere.
export function createStreetCrowdView(candidates,paths,safety,near){
  const project=createPassengerCrowd({candidates,paths,safety,near,origin:SPAWN_POINT})
  return (state,level,x,z)=>project(state,scenicView.read(),level,x,z)
}
