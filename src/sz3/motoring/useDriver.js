import {useLayoutEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {drive} from '../../drive/store.js'
import {wasPressed,resetTransmission} from '../../drive/input.js'
import {hitPlayer} from '../contact.js'
import {getState} from '../store.js'
import {isRestricted} from '../order/law.js'
import {recordOffense} from '../order/authority.js'
import {bindDriverPause,interrupted,restorePausedPose,sampleControls,
  cancelExitBrake,exitBrakeReady,releaseBlockedDriver} from './pauseDriver.js'
import {roadSession} from './roadSession.js'
import {inWheel} from '../movement/useFootInput.js'
import {isHudDrawerOpen,wantsTouch} from '../touch/input.js'

// Input and suspension run before Vehicle. Road contacts are resolved in
// SzDrive immediately after the simulation, before publishing the player pose.
export function useDriver(){
  const session=useMemo(()=>roadSession(hitPlayer,recordOffense),[])
  useLayoutEffect(()=>bindDriverPause(window),[])
  useFrame((_,dt)=>{
    const v=drive.vehicle,state=getState()
    session.switchTo(v)
    sampleDriverInput(v,dt,state,session.sample,document.hidden)
  },-2)
  return session
}
export function sampleDriverInput(v,dt,state,sample,hidden){
  const restricted=v&&parkIfRestricted(v,state)
  const overlay=!!state?.panel||isHudDrawerOpen()||inWheel()
  sampleControls(v,dt,sample,overlay||restricted,hidden)
}
export function blockDriving(state){return isRestricted(state)||isHudDrawerOpen()||inWheel()||interrupted()}

// Consume the edge even when a modal, a blocked driver or a missing car
// prevents the action. A pedestrian's old jump state cannot lock a car door.
export function takeDoorInput(state,driving,motion,bicycle=false){
  const pressed=wasPressed('KeyF')
  if(!pressed&&!driving)return false
  if(isHudDrawerOpen()||inWheel()||state.panel||state.ride||state.job||
    state.task?.until||interrupted()){
    cancelExitBrake()
    return false
  }
  if(!pressed)return false
  return driving||((bicycle||!isRestricted(state))&&!motion.air&&!motion.queued&&!motion.stun&&!motion.respawn)
}

export {exitBrakeReady,releaseBlockedDriver}

export function stopVehicle(v){
  cancelExitBrake()
  resetTransmission(v)
  v.hold=false
  v.speed=v.vx=v.vz=v.yawRate=v.throttle=v.brake=v.pendingImpact=0
  v.controls=v.incident=null
}

// A traffic contact may have nudged the vehicle since the input sample.
// Enforce the same stopped pose before drawing or picking an exit.
export function parkIfRestricted(v,state){
  restorePausedPose(v)
  if(!isRestricted(state)){
    if(v._suspendedAt)v._suspendedAt=null
    return false
  }
  const p=v._suspendedAt??={x:v.x,z:v.z,yaw:v.yaw}
  v.x=v._px=p.x
  v.z=v._pz=p.z
  v.yaw=v._pyaw=v.velYaw=p.yaw
  v.driving=false
  v.paused=true
  stopVehicle(v)
  return true
}

export function blockedExitText(exit,touch=wantsTouch()){
  if(exit.unavailable)return '福田站出口暂时被占，请稍后再试'
  const next=touch?'再次点「下车」':'再次按 F'
  return '车旁没有安全位置，'+next+' 到福田站脱困，车辆留在原地'
}
