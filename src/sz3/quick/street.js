import {drive} from '../../drive/store.js'
import {getState,set,sz} from '../store.js'
import {view} from '../guide/camera.js'
import {quick} from '../movement/useFootInput.js'
import {gesturePose} from '../avatar/gestures.js'
import {hands} from '../hand/state.js'
import {motion} from '../contact.js'
import {rider} from '../cycling/session.js'
import {resetTouch,tap,wantsTouch} from '../touch/input.js'
import {actions,activate,available,streetMode} from './actions.js'
import {isQuickOpen} from './input.js'

export const mode=()=>streetMode(drive)
export const canvas=()=>view.canvas
export const menu=()=>actions(getState(),drive,sz,motion,gesturePose,hands,performance.now(),rider)
export const allowed=(script,kind)=>mode()===kind&&available(getState(),drive,script)&&
  !gesturePose.wheelOpen&&!wantsTouch()

const emit=name=>window.dispatchEvent(new Event(name))
export function release(){
  quick.open=isQuickOpen()
  resetTouch()
  emit('sz-controls-release')
}
export const perform=item=>activate(item,{emit,panel:panel=>set({panel}),tap})
