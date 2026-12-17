import { streetPlace } from '../social/still/places.js'
import { safeAtDoor } from './site.js'
import { isRestricted } from '../order/law.js'
import { gesturePose, itemInMotion } from '../avatar/gestures.js'
import { hands, phoneLens } from '../hand/state.js'
import { isQuickOpen } from '../quick/input.js'

export function canRead(car, state, player, drive, motion) {
  return !phoneLens.active && !isQuickOpen() && !itemInMotion(hands, performance.now()) &&
    available(car, state, player, drive, gesturePose, motion, document)
}

// Keep the stay action and its original "restore UI" affordance in sync.
// Do not claim the button while anything else owns the player's attention.
const overlays = 'dialog[open],[aria-modal="true"],[role="dialog"]:not(dialog):not([hidden]),' +
  '.sz-entry:not([hidden]),.szscript-overlay,.life-mask,.szd-chat,.sz-quick-pinned,.sz-quick-projecting'

export function available(car, state, player, drive, pose, motion, doc) {
  if (isRestricted(state) || pose.id === 'sit' || doc.hidden || !doc.hasFocus() ||
      doc.body.classList.contains('photo-mode') || doc.querySelector(overlays)) return false
  const place = streetPlace(state, player, drive, pose, motion)
  return place?.anchor === car && safeAtDoor(player.pos, car)
}
