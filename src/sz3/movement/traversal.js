import {advanceWalker,safeSpot} from '../collision/move.js'
import {sweepAt} from '../collision/world.js'
import {avoidPeople} from '../avatar/crowdMotion.js'
import {gesturePose,setLocomotion} from '../avatar/gestures.js'
import {jump,canLift,isPhotoJumpBlocked,motion,resetMotion} from '../contact.js'
import {tryLift,clearMoves,contactSlide,updateMoves,visibleLean} from './slide.js'
import {cancelPendingJump,leanInput} from './useFootInput.js'

export {safeSpot,gesturePose}
export {newMoves} from './slide.js'
export function resetMoves(m){
  resetMotion()
  clearMoves(m)
  setLocomotion()
}
export function advanceOnFoot(pos,m,dt,dx,dz,frozen,run,yaw,eye){
  if(frozen||isPhotoJumpBlocked())cancelPendingJump(m)
  else tryLift(m,canLift(),jump)
  const buffered=m.queued
  updateMoves(m,dt,dx,dz,leanInput(),!motion.air&&!motion.queued,frozen,run)
  const oldX=pos[0],oldZ=pos[1]
  advanceWalker(pos,m.dx,m.dz,dt,eye*180/167.2)
  // At 30 Hz an input 110 ms before touchdown can be 133 ms old by
  // the end of the landing frame. Test the exact sub-step contact time.
  if(buffered>0&&!motion.air&&motion.landedAt<buffered&&m.queued<=0)m.queued=buffered-motion.landedAt
  if(!frozen)avoidPeople(pos,oldX,oldZ,motion.height)
  contactSlide(m,pos[0]-oldX,pos[1]-oldZ)
  const lean=visibleLean(m,pos[0],pos[1],yaw,eye+motion.height+gesturePose.eyeOffset,sweepAt)
  setLocomotion(m.slide,m.jump,lean)
}
