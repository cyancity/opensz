import {clearTouchBrakePress,dispatchTouchKey} from '../../drive/input.js'

// Read directly from Player's render loop. +x points right, +y forwards.
export const touch={x:0,y:0,run:false}
// Sampled by the driving controller. A centred thumb still owns steering.
export const steering={active:false,axis:0,assist:false}
// An overlay can unmount and restore the controls between physics frames.
// The next driver sample must still see that the old input session ended.
export let touchRevision=0
let drawer=false
const listeners=new Set()
export const isHudDrawerOpen=()=>drawer
export function subscribeHudDrawer(notify){
  listeners.add(notify)
  return ()=>listeners.delete(notify)
}
export function setHudDrawer(open){
  if(drawer===!!open)return
  drawer=!!open
  resetTouch()
  globalThis.window?.dispatchEvent(new Event('sz-controls-release'))
  for(const notify of listeners)notify()
}
let running=false
const directions=new Set()
// A short tap may begin and end before the next simulation frame. Latch
// the intent only for the single-hand controls, never for manual pedals.
let assistIntent=null
export function takeAssistIntent(){
  const intent=assistIntent
  assistIntent=null
  return intent
}

// Keyboard listeners in Player and drive/input live on window. Direct
// delivery reaches both capture and target listeners even inside an iframe.
function send(code,down,cancelled=false){
  const key=code==='Space' ? ' ' : code.slice(3).toLowerCase()
  const event=new KeyboardEvent(down?'keydown':'keyup',{code,key,cancelable:true})
  dispatchTouchKey(window,event,cancelled)
}

export function tap(code){
  const group=held.get(code)
  if(group){
    group.completed=true
    return
  }
  send(code,true)
  send(code,false)
}

// Lifting one finger must not cancel another control holding the same key.
const held=new Map()
const resetListeners=new Set()
// A captured finger can stay on the same mounted button across a photo,
// drawer or focus change. Withdraw its gesture as well as its current keys.
export function onTouchReset(fn){
  resetListeners.add(fn)
  return ()=>resetListeners.delete(fn)
}
function stopListening(){
  window.removeEventListener('blur',releaseHolds)
  window.removeEventListener('sz-controls-release',releaseHolds)
}
function releaseHolds(){
  for(const release of resetListeners)release()
  if(!held.size)return
  stopListening()
  for(const code of held.keys())send(code,false,true)
  held.clear()
}

export function hold(code,source,down,cancelled=false){
  let group=held.get(code)
  if (down) {
    if(!held.size){
      window.addEventListener('blur',releaseHolds)
      window.addEventListener('sz-controls-release',releaseHolds)
    }
    if (!group) {
      group={owners:new Set(),completed:false}
      held.set(code,group)
    }
    if (group.owners.has(source)) return
    group.owners.add(source)
    if(steering.assist&&code==='KeyS')assistIntent='stop'
    if (group.owners.size===1) send(code,true)
  } else if (group?.owners.delete(source)) {
    if(!cancelled)group.completed=true
    if(group.owners.size)return
    held.delete(code)
    if(!held.size)stopListening()
    send(code,false,!group.completed)
  }
}

// A normal up is often followed by implicit capture loss. Only the first
// matching event may finish the gesture or withdraw its unsampled press.
export function buttonReleases(finish){
  function end({currentTarget,pointerId},cancelled){
    if(currentTarget.dataset.ptr!==String(pointerId))return
    delete currentTarget.dataset.ptr
    finish(cancelled)
  }
  const cancel=e=>end(e,true)
  return {onPointerUp:e=>end(e,false),onPointerCancel:cancel,onLostPointerCapture:cancel}
}

export function steerTouch(value,active=true,sensitivity=1,cancelled=false){
  const amount=active&&Number.isFinite(value)?Math.max(-1,Math.min(1,value*sensitivity)):0
  steering.active=active
  steering.axis=amount
  // A stick crossing the centre releases a fallback key while the thumb
  // still owns the axis. Only an actual lift may finish a short tap.
  hold('KeyA','turn',amount<-.02,cancelled||active)
  hold('KeyD','turn',amount>.02,cancelled||active)
}

export function turnButton(side,down,gain=1,cancelled=false){
  if(steering.assist&&down&&!directions.size&&assistIntent!=='stop')assistIntent='start'
  if(down)directions.add(side)
  else directions.delete(side)
  if(directions.size>1&&assistIntent==='start')assistIntent=null
  steerTouch(Number(directions.has(1))-Number(directions.has(-1)),directions.size>0,gain,cancelled)
}

export function lockRun(locked){
  running=locked
  touch.x=0
  touch.y=locked?1:0
  touch.run=locked
}

export function moveStick(x,y,driving,sensitivity=1){
  // A vertical wobble while steering must never open the throttle or reverse.
  if(driving)y=0
  const radius=Math.hypot(x,y)
  // Quantise to a thousandth so sensor noise at the dead-zone edge stays zero.
  const force=Math.round(radius*1000)<=120?0:Math.min(1,(radius-.12)/.88)/radius
  if(driving){
    steerTouch(x*force,true,sensitivity)
    return
  }
  if(running&&y<-.2)running=false
  touch.x=x*force
  touch.y=running&&!force?1:y*force
  touch.run=running||radius>(touch.run ? .7 : .85)
}

export function resetTouch(){
  touchRevision++
  assistIntent=null
  lockRun(false)
  directions.clear()
  steering.axis=0
  steering.active=steering.assist=false
  // A rotation or drawer may cancel the press before physics samples it.
  // Do not turn an aborted gesture into a fresh brake tap on the next frame.
  clearTouchBrakePress()
  releaseHolds()
}

export {wantsTouch,subscribeTouchMode} from './device.js'
