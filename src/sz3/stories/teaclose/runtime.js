import {getState, sz} from '../../store.js'
import {drive} from '../../../drive/store.js'
import {scopedKey} from '../../life/profiles.js'
import {motion, parkedAt} from '../../contact.js'
import {blockedByTraffic} from '../../avenue/mobileCollision.js'
import {isPaused} from '../../screen/pause.js'
import {companion} from '../cardstage/sites.js'
import {createTea} from './notebook.js'
import {atCounter, spot} from './route.js'

function blocked(s) {
  if (isPaused()) return '请返回街景'
  if (drive.mode !== 'walk' || drive.bicycle || drive.vehicle || s.ride) return '先下车再来茶档'
  if (s.job || s.task?.until || s.delivery) return '忙完手头的事再来'
  if (s.route) return '等带路结束再来'
  if (s.camMode === 'overlook' || s.portrait || drive.photoActive) return '请回到步行视角'
  if (motion.air || motion.queued || motion.stun || motion.respawn || motion.height > .04 || s.hp <= 0)
    return '请站稳再试'
  if (parkedAt(...sz.pos,.071) || blockedByTraffic(...sz.pos,.071)) return '挪到车旁的空地'
  return ''
}

export const teaClose = createTea({
  key:scopedKey('opensz-futian-teaclose-v1'), events:globalThis.window,
  here:() => getState().panel === 'phone' && atCounter(sz.pos, blocked(getState())),
})

export function readScene(getPeers) {
  const s = getState(), reason = blocked(s)
  const heading = sz.viewYaw == null ? sz.yaw : sz.viewYaw + Math.PI
  const place = spot(sz.pos, heading, reason)
  const peer = place.ready && s.panel === 'phone' ? companion(getPeers,sz.pos) : null
  // A gesture is visible to the local reader. Never turn it into an order or
  // invent a line of dialogue from a real person.
  return {...place, reason, peer, hidden:!!(reason || s.panel || s.task || s.route || s.job || s.delivery)}
}
