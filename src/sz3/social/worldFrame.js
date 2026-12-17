import {drive} from '../../drive/store.js'
import {getState,sz} from '../store.js'
import {motion} from '../contact.js'
import {gesturePose} from '../avatar/gestures.js'
import {pocket} from '../hand/state.js'
import {publicPose} from '../hand/publicPose.js'
import {roofPose,streetPose} from './pose.js'
import {withReunionGesture} from '../../cars/reunion/gestures.js'
import {signalPose} from '../cycling/session.js'
import {signalRoof} from '../../cars/memento/permit.js'

export function walking(now){
  const {appearance,ride}=getState()
  const car=drive.mode==='drive'?drive.vehicle:null
  const cycle=!car?signalPose():null
  const g=gesturePose,seat=cycle?null:g.seat
  const hands=publicPose(pocket.pose,g,now,!car)
  const state={
    pos:seat?[seat.x,seat.z]:sz.pos,
    y:seat?.floor??(sz.stepFloor??.075)+motion.height,
    cycle,yaw:cycle?sz.yaw:(seat?.yaw??g.face??sz.yaw),ride,appearance,motion,
    pitch:sz.stepPitch,slide:g.slide,moving:sz.moving,running:sz.running,
  }
  return streetPose(state,car,hands)
}
export function terrace(p,pass,roofGesture){
  const hands=publicPose(pocket.pose,null)
  return signalRoof(withReunionGesture(roofPose(p,getState(),hands),roofGesture,pass))
}
