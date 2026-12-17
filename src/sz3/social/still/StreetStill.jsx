import {drive} from '../../../drive/store.js'
import {getState,sz} from '../../store.js'
import {gesturePose} from '../../avatar/gestures.js'
import {motion} from '../../contact.js'
import {phoneLens} from '../../hand/state.js'
import {isQuickOpen} from '../../quick/input.js'
import {streetPlace} from './places.js'
import {StillButton,useStill} from './Still.jsx'
import {BenchCue} from './BenchCue.jsx'
import {isPaused} from '../../screen/pause.js'

// In CityDock: entry belongs in the secondary grid. Keep restore outside
// the conditional drawer, beside .city-tools, so closing it never hides exit.
export function useStreetStill({enabled=false,menu}){
  function read(fromMenu){
    if(phoneLens.active||isQuickOpen()||menu.drawer&&!(fromMenu&&menu.drawer==='menu'))return null
    return streetPlace(getState(),sz,drive,gesturePose,motion)
  }
  const still=useStill(enabled,read)
  function enter(){
    if(still.start(true))menu.close()
  }
  const free=()=>getState().camMode==='third'&&!isPaused()&&!!read(false)
  return {
    start:enter,
    entry:enabled&&!still.active&&menu.drawer==='menu'&&read(true)?
      <StillButton scene="street" onClick={enter}>看风景</StillButton>:null,
    restore:<>
      {enabled&&<BenchCue active={still.active} quiet={menu.quiet||!!menu.drawer} free={free} enter={enter}/>}
      {still.active&&<StillButton scene="street" active onClick={still.stop}/>}
    </>
  }
}
