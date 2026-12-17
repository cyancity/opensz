// The renderer reads the city's time of day. Only the explicit art lab can
// pin it or run its accelerated demo clock. Normal games own the clock.
import {getState, set as updateCity} from '../sz3/store.js'
export {getState}
const demo=new URLSearchParams(globalThis.location?.search).get('artdemo')==='1'
export function set(patch){
  if(demo && Number.isFinite(patch?.minute))updateCity({minute:patch.minute})
}
