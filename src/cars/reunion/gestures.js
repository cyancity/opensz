import {gestureNames, poseNames, rightNames} from '../../sz3/social/pose.js'
import {publicPose} from '../../sz3/hand/publicPose.js'

const durations = {wave:1800,sit:1200,stretch:2100,sip:1740}
const drinks = ['coffee','tea','lemon']

export function canToast(pass,right) {
  return pass?.paid === true || drinks.includes(right)
}

// This adapter is local to the HUD. The pose protocol still only sees the
// ordinary public hand slots and the short 'sip' animation. In particular,
// a tucked drink must never surface on a timer or from a stale tap.
export function roofDrinks(hands) {
  function read() {
    const {right}=publicPose(hands.pose,null)
    const busy=!!hands.pose.hidden||hands.pose.item==='phone'||
      (hands.display&&!!hands.drink&&!drinks.includes(right))
    return {right,busy,stored:!busy&&!hands.display&&drinks.includes(hands.drink?.variant)}
  }
  return {read,take(){
    if(!read().stored)return null
    hands.take()
    return read().right
  }}
}

// Apply after roofPose. Its seated projection normally replaces every
// gesture with 'sit'. propPose can animate a sip while keeping pose = sit.
export function withReunionGesture(frame,id,pass) {
  if (frame?.scene !== 'roof' || !Object.hasOwn(durations,id)) return frame
  const seated = poseNames[frame.pose] === 'sit'
  const gesture = gestureNames.indexOf(id)
  if (id === 'sip') {
    const right = rightNames[frame.right]
    if (!canToast(pass,right)) return frame
    return {...frame,gesture,right:drinks.includes(right) ? frame.right : rightNames.indexOf('coffee')}
  }
  if (seated !== (id === 'sit')) return frame
  return {...frame,gesture,left:0,right:0}
}

export function gestureTimer(emit,clock=globalThis) {
  let timer, active = null
  function clear() {
    if (!active) return
    clock.clearTimeout(timer)
    active = null
    emit(null)
  }
  function play(id) {
    if (!Object.hasOwn(durations,id) || active === id) return false
    clock.clearTimeout(timer)
    active = id
    timer = clock.setTimeout(clear,durations[id])
    emit(id)
    return true
  }
  return {play,clear}
}
