import {getState,sz} from '../../store.js'
import {drive} from '../../../drive/store.js'
import {motion} from '../../contact.js'
import {cardKey} from './firstDay.js'
import {isPaused} from '../../screen/pause.js'
import {atSite,companion,routeHint} from './sites.js'
import {createNotebook} from './notebook.js'

export function blocked() {
  const s = getState()
  if (isPaused()) return '请返回街景'
  if (drive.mode !== 'walk' || drive.bicycle || drive.vehicle || s.ride) return '下车后再取样'
  if (s.job || s.task?.until || s.delivery) return '先完成手头的工作'
  if (s.portrait || drive.photoActive || motion.air || motion.queued || motion.stun ||
      motion.respawn || motion.height > .04 || s.hp <= 0) return '请站稳再试'
  return ''
}
export const soundWalk = createNotebook({
  key: cardKey,
  here:stage=>atSite(stage,sz.pos,blocked()),
})

export function readScene(stage,getPeers) {
  const heading = sz.viewYaw == null ? sz.yaw : sz.viewYaw + Math.PI
  const reason = blocked()
  const spot = routeHint(stage,sz.pos,heading,reason)
  const peer = reason ? null : companion(getPeers,sz.pos)
  return {spot,peer,blocked:reason,panel:!!getState().panel}
}
