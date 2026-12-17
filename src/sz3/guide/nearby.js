import {nearestPedestrian} from '../avatar/crowdMotion.js'
import {motion} from '../contact.js'
import {seatNear} from '../avatar/seats.js'
import {gesturePose} from '../avatar/gestures.js'
import {solidAt} from '../collision/world.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {LOC_MAP} from '../locations.js'
import {taskStep} from '../life/contracts.js'
import {atStep} from '../store.js'
import {targets,RANGE} from './targets.js'
import {resolveInteract} from '../movement/interactTarget.js'

// Use the targets actually selected by E, the gesture wheel and the touch
// context buttons. Never label the adjacent shop through a wall.
export function nearby(pos, state, car, called, contextTips=true) {
  // A requested vehicle is the result of a player action, even with hints off.
  if (!contextTips) return called ? targets(pos,car===called ? car : null,called) : []
  const [x,z]=pos
  const place=atStep() ? taskStep(state) : LOC_MAP[state.near]
  const person=nearestPedestrian(x,z,RANGE)
  const mobile=person&&document.documentElement.classList.contains('city-touch')
  const talk=mobile&&document.querySelector('.sz-touch [data-slot="talk"]:enabled')
  const seat=motion.air||gesturePose.id==='sit' ? null : seatNear(x,z,solidAt)
  // 店和街坊同时在旁边时，只有 E 真正会给的那一个写 E。
  const keyTalk=!!person&&resolveInteract({state,pos,person,atStep:atStep()})?.kind==='talk'
  return targets(pos,car,called,place,person,streetFloorAt,seat,mobile?(talk?'对话':'点街坊'):keyTalk?'E 交谈':'交谈')
}
