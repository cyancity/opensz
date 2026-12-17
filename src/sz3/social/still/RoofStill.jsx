import {getState} from '../../store.js'
import {roofPlace} from './places.js'
import {StillButton,useStill} from './Still.jsx'
export {wasStillEscape} from './session.js'

// Replace the walk cafe title only. Controls belong to Showroom, which
// resets the walk object in place on day changes and navigation.
export function RoofStill({enabled=false,controls,view,children}){
  const live=enabled&&view==='walk'
  const still=useStill(live,()=>getState().panel?null:roofPlace(view,controls))
  if(still.active)return <StillButton scene="roof" active seated={still.seated} onClick={still.stop}/>
  // The embedded action has its own accessible name. Keep the place name
  // when a screen reader navigates by headings, even with the HUD enabled.
  return <h2 aria-label={children}>{live?<StillButton scene="roof" onClick={()=>still.start()}>{children}</StillButton>:children}</h2>
}
