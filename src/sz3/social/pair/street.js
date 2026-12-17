import {drive} from '../../../drive/store.js'
import {getState,set} from '../../store.js'
import {motion} from '../../contact.js'
import {isRestricted} from '../../order/law.js'
import {choosingControls,pausedByMenu} from '../../motoring/pauseDriver.js'
import {pedestrianGround} from '../../avenue/walkSafety.js'
import {solidAt} from '../../collision/world.js'
import {autopilot} from '../../script/autopilot.js'
import {phoneLens} from '../../hand/state.js'
import {walking} from '../worldFrame.js'
import {streetHost} from './host.js'

let buffering=false
const updates=new Set()
export function watchStream(fn){updates.add(fn);return ()=>updates.delete(fn)}
export const isBuffering=()=>buffering
const clear=()=>window.dispatchEvent(new Event('sz-controls-release'))

export const ride=streetHost({
  drive,read:getState,walking:(now=performance.now())=>walking(now),
  safe:({x,z})=>pedestrianGround(x,z)>0&&!solidAt(x,z)&&
    !document.querySelector('dialog[open]:not(.sz-quick-wheel),.szscript-overlay,.szd-overlay,[aria-modal=true]'),
  blocked:s=>s.camMode==='overlook'||autopilot.active||autopilot.teleportTo||motion.air||
    motion.queued||motion.stun||motion.respawn||document.hidden||phoneLens.active||
    isRestricted(s),
  choosing:choosingControls,pausedByMenu,
  enter(){
    clear()
    set({panel:'scenic'})
    if(document.pointerLockElement)document.exitPointerLock?.()
  },
  leave(){
    clear()
    if(getState().panel==='scenic')set({panel:null})
  },
  stalled(value){
    buffering=value
    for(const fn of updates)fn()
  },
})
