import {drive} from '../../../drive/store.js'
import {getState,sz,atStep,isPaused} from '../../../sz3/store.js'
import {motion} from '../../../sz3/contact.js'
import {gesturePose} from '../../../sz3/avatar/gestures.js'
import {phoneLens} from '../../../sz3/hand/state.js'
import {freeStep} from '../../../sz3/avatar/crowdGround.js'
import {visitPedestriansIn} from '../../../sz3/avatar/crowdMotion.js'
import {autopilot} from '../../../sz3/script/autopilot.js'
import {isHudDrawerOpen,wantsTouch} from '../../../sz3/touch/input.js'
import {locate,placeAt} from './route.js'

function free(x,z) {
  if (!freeStep(x,z,0)) return false
  let clear=true
  visitPedestriansIn(x-.12,z-.12,x+.12,z+.12,(a,b,y)=>{
    if (Math.abs(y-sz.stepFloor)<.3 && Math.hypot(a-x,b-z)<.12) clear=false
  })
  return clear
}

function obstacle(s,camera) {
  if (isPaused() || s.hp<=0) return '街头操作已暂停'
  if (drive.mode!=='walk' || drive.bicycle || drive.vehicle || s.ride) return '下车后继续'
  if (s.job || s.task?.until || s.delivery) return '先完成手头的工作'
  if (s.route || autopilot.active) return '请先停止带路'
  if (motion.air || motion.queued || motion.stun || motion.respawn ||
      Math.abs(motion.height)>.04 || gesturePose.slide || gesturePose.slideJump) return '请站稳'
  if (s.portrait || drive.photoActive || s.camMode==='overlook' || gesturePose.streetCardOpen ||
      gesturePose.wheelOpen || isHudDrawerOpen()) return '请回到街头'
  if (camera) return phoneLens.active && s.panel==='phone' ? '' : '请打开手机拍照'
  return s.panel || phoneLens.active ? '请回到街头' : ''
}

export function street(run,camera,scan,getPeers) {
  const state=getState(), blocked=obstacle(state,camera)
  const seat=gesturePose.seat
  const actor={pos:seat?[seat.x,seat.z]:sz.pos,stepFloor:seat?.floor??sz.stepFloor,
    viewYaw:sz.viewYaw,yaw:seat?.yaw??gesturePose.face??sz.yaw}
  const site=locate(run.point,actor,free)
  const pair=run.binding?.template==='companion'
  const upright=gesturePose.id!=='sit' && gesturePose.id!=='crouch'
  const peers=pair && !blocked && site.reachable ? scan(getPeers,actor,free) : null
  if (peers && !upright) peers.person=null
  return {...site,...peers,blocked,walkFree:!blocked,
    atStep:atStep(),near:!!state.near || (site.reachable && !!placeAt(...actor.pos)),
    hidden:!!(state.panel || drive.mode!=='walk' || drive.bicycle || state.ride || state.portrait ||
      phoneLens.active || drive.photoActive || isPaused() || isHudDrawerOpen()),
    touch:wantsTouch()}
}
