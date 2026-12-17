import {drive,onDrive} from '../../drive/store.js'
import {bindDriveContext,keys,wasPressed,samplePaddles,releaseInputs} from '../../drive/input.js'
import {cancelLaunch} from '../../drive/transmission.js'
import {playHorn} from '../../audio/vehicleFx.js'
import {isPaused,onPauseChange} from '../screen/pause.js'
import {isHudDrawerOpen,resetTouch,steering,wantsTouch} from '../touch/input.js'
import {inWheel} from '../movement/useFootInput.js'
import {isRestricted} from '../order/law.js'
import {getState,set,toast} from '../store.js'
import {updateAssist} from './assist.js'

// One local driver. Install the brake after assist samples the steering axis,
// then check the resolved speed at the doors, after physics and road contacts.
const DIRECT_EXIT_SPEED=1.5 // m/s, same low-speed allowance as pilot engagement
let stopping=null

export function cancelExitBrake(){
  if(!stopping)return
  const {vehicle,input,notice}=stopping
  stopping=null
  if(vehicle.controls===input)vehicle.controls=null
  if(notice&&getState().toast===notice)set({toast:null})
}

function throttleEdge(){
  return wasPressed('KeyW')
}

function applyExitBrake(v){
  const {input}=stopping
  // Neither a pedal held before F nor single-hand cruise is a new press.
  // Also catch a tap that began and ended between two samples.
  if(throttleEdge()||keys.throttle&&!stopping.held)stopping.takeover=true
  stopping.held=keys.throttle
  if(stopping.takeover){
    if(v.controls===input)v.controls=null
    return
  }
  v.controls=input
}

export function exitBrakeReady(v,pressed,now){
  if(stopping&&stopping.vehicle!==v)cancelExitBrake()
  if(!v||(!pressed&&!stopping))return false
  if(v.paused&&!v._suspendedAt){
    cancelExitBrake()
    return false
  }
  const speed=Math.max(Math.abs(v.speed),Math.hypot(v.vx,v.vz))
  // A new impact freeze or forced stop supersedes an earlier exit request.
  // A fresh press at a stationary wreck or suspended car still opens the door.
  if(stopping&&(!v.driving||v.condition===0||v.autoDriving||
    (v.hitStopUntil>now&&v.hitStopUntil!==stopping.hitStop)||(v.collided&&speed<.02))){
    cancelExitBrake()
  }
  if(stopping){
    applyExitBrake(v)
    if(pressed||stopping.takeover){
      cancelExitBrake()
      toast('已取消下车')
      return false
    }
    // The powertrain snaps to rest below .02 m/s with brake + hold.
    if(!(speed<.02))return false
    cancelExitBrake()
    return true
  }
  if(!pressed)return false
  if(v.autoDriving)v.onManualTakeover?.('driver')
  if(speed<=DIRECT_EXIT_SPEED||v.condition===0||v._suspendedAt)return true
  if(!v.driving)return false
  throttleEdge()
  const input={throttle:0,brake:1,hold:true,handbrake:false,steer:v.controls?.steer}
  const request={vehicle:v,input,held:keys.throttle,hitStop:v.hitStopUntil}
  stopping=request
  v.controls=input
  const touch=wantsTouch(),action=touch?'再点「下车」':'再按 F'
  const pedal=touch&&steering.assist?'':'或踩油门'
  toast('正在刹车，停稳后下车 · '+action+pedal+'取消')
  request.notice=getState().toast
  return false
}

let blurred=false,scriptOverlays,menuPaused=null
export const choosingControls=()=>isHudDrawerOpen()||inWheel()
const menuOpen=()=>!!getState().panel||choosingControls()
// A menu freezes the pedals, not the shared viewpoint. Use the same
// sampled reason as v.paused, even on the frame just after the menu closes.
export const pausedByMenu=v=>!!v&&menuPaused===v&&!interrupted(globalThis.document?.hidden)
// ScriptEntry mounts the same overlay for the editor and the offline report.
// A background script without either surface leaves the driver in control.
export function interrupted(hidden=false){
  return !!(hidden||blurred||isPaused()||drive.photoActive||
    (scriptOverlays ? scriptOverlays.length : globalThis.document?.querySelector?.('.szscript-overlay')))
}

// Moving traffic has its own resolver, independent of advanceVehicleFrame.
// Restore its writes before publishing the pose and before resuming physics.
const frozen=new WeakMap()
const fields=['x','z','yaw','speed','vx','vz','yawRate','impact','collided',
  'suspPitch','suspRoll','lean','wheelie','stoppie']
export function restorePausedPose(v){
  const pose=frozen.get(v)
  if(pose)Object.assign(v,pose)
}

function releaseTouch(){
  // Photo mode hides the mounted panel with CSS. Keep its selected layout.
  const assist=steering.assist
  resetTouch()
  steering.assist=assist
}

function clearInputs(){
  releaseTouch()
  globalThis.window?.dispatchEvent?.(new Event('sz-controls-release'))
}

// Keep the car at the failed exit point for a second, explicit rescue press.
// A new steering gesture or pedal press can still drive away immediately.
export function releaseBlockedDriver(){
  clearInputs()
  updateAssist(null)
}

export function bindDriverPause(win){
  blurred=win.document?.hasFocus?.()===false
  // Live collection: no selector traversal in the frame loop.
  scriptOverlays=win.document?.getElementsByClassName?.('szscript-overlay')
  // v.paused describes the last frame. Check the live UI before queueing a
  // press so a menu tap cannot become a takeover, even within a single frame.
  const offContext=bindDriveContext(win,code=>{
    const vehicle=drive.vehicle
    if(!vehicle)return {vehicle:null}
    const blocked=interrupted(win.document?.hidden)||menuOpen()||
      (code!=='KeyF'&&isRestricted(getState()))
    return {vehicle,blocked,resuming:vehicle===menuPaused}
  })
  let photo=drive.photoActive
  let seated=drive.vehicle
  function change(){
    const v=drive.vehicle
    if(!v)return
    if(interrupted())sampleControls(v,0,null,false,true)
    else clearInputs()
  }
  function blur(){blurred=true;change()}
  function focus(){blurred=false;change()}
  const offPage=onPauseChange(paused=>{
    // A BFCache restore can arrive without a separate window focus event.
    if(!paused&&win.document?.hasFocus)blurred=!win.document.hasFocus()
    change()
  })
  const offDrive=onDrive(()=>{
    if(stopping&&(drive.mode!=='drive'||drive.vehicle!==stopping.vehicle))cancelExitBrake()
    if(seated!==drive.vehicle){
      if(seated)cancelLaunch(seated)
      seated=drive.vehicle
      menuPaused=null
      releaseInputs()
    }
    if(photo===drive.photoActive)return
    photo=drive.photoActive
    change()
  })
  function cancelPending(){
    cancelExitBrake()
    if(drive.vehicle)cancelLaunch(drive.vehicle)
  }
  win.addEventListener('blur',blur)
  win.addEventListener('focus',focus)
  win.addEventListener('sz-controls-release',cancelPending)
  return ()=>{
    cancelExitBrake()
    offDrive()
    offPage()
    win.removeEventListener('blur',blur)
    win.removeEventListener('focus',focus)
    win.removeEventListener('sz-controls-release',cancelPending)
    offContext()
    menuPaused=null
    blurred=false
    scriptOverlays=undefined
  }
}

export function sampleControls(v,dt,sample,blocked,hidden){
  const horn=wasPressed('KeyH')
  if(stopping&&stopping.vehicle!==v)cancelExitBrake()
  if(!v){menuPaused=null;samplePaddles(null);updateAssist(null);return}
  const interrupt=interrupted(hidden)
  const paused=blocked||interrupt
  menuPaused=blocked&&!interrupt&&menuOpen()?v:null
  if(stopping&&(paused||v.condition===0||v.autoDriving))cancelExitBrake()
  // A legal suspension owns its stopped pose, even if it begins mid-photo.
  if(!interrupt||v._suspendedAt)frozen.delete(v)
  else if(!frozen.has(v)){
    const pose={}
    for(const name of fields)pose[name]=v[name]
    frozen.set(v,pose)
    clearInputs()
  }
  v.paused=paused
  v.driving=!paused
  if(paused){
    if(interrupt&&v.autoDriving)v.onManualTakeover?.('driver')
    if(steering.active||steering.axis)releaseTouch()
    for(const k in keys)keys[k]=false
    wasPressed('Space')
    v.throttle=v.brake=v.steer=v.wheelAngle=v.brakeTap=0
    v.hold=v.handbrake=v.brakeArmed=false
    v.controls=null
  }else if(horn)playHorn(v)
  const assist=updateAssist(v,Math.min(.05,dt),sample,keys)
  if(stopping){
    stopping.input.steer=assist?.steer
    applyExitBrake(v)
  }
  samplePaddles(v,paused,steering.assist)
}
