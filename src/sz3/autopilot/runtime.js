import {createPilot} from './control.js'
import {planDrive,driveSignal} from './graph.js'
import {createFollower} from './follow.js'
import {clearance} from './clearance.js'
import {isRestricted} from '../order/law.js'
import {toast} from '../store.js'
import {scopedKey} from '../life/profiles.js'

const modeKey=scopedKey('opensz-pilot-mode-v1')
let mode
try{mode=globalThis.window?.localStorage?.getItem(modeKey)}catch{/* 使用默认档 */}

export const pilot=createPilot({
  mode,onModeChange(next){
    try{globalThis.window?.localStorage?.setItem(modeKey,next)}catch{/* 本次驾驶仍可切换 */}
  },
  plan:planDrive,follow:createFollower,sense:{signal:driveSignal,clearance},
  host:globalThis.window,notify:toast,
  blocked:state=>isRestricted(state)||!!(state.ride||state.job||state.task?.until),
})
