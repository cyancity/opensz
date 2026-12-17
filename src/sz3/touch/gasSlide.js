import {drive,onDrive} from '../../drive/store.js'
import {hold,onTouchReset,steering} from './input.js'

// Use the unpressed layout diameter in CSS pixels. Active styles shrink the
// visible circle, but the pull and return positions must not move underneath it.
export function pullDistance(diameter){
  return Math.min(24,Math.max(16,diameter*.32))
}
export function pullState(held,up,side,threshold){
  if(!Number.isFinite(up)||!Number.isFinite(side))return held
  return held?up>threshold*.5:up>threshold&&up>Math.abs(side)*1.5
}

// This is only another way to hold Space. Leave speed, steering angle, gear,
// grip and the minimum sampled brake duration to the existing simulation.
export function mayPull(vehicle,now=performance.now()){
  return !!vehicle&&vehicle.kind==='car'&&vehicle.driving&&!vehicle.paused&&
    !vehicle._suspendedAt&&!vehicle.autoDriving&&!vehicle.controls?.hold&&
    !vehicle.incident&&vehicle.condition>30&&!vehicle.limp&&
    !(vehicle.hitStopUntil>now)
}

// Called before KeyW reaches the pilot. If this press takes over the steering
// wheel or cancels a pending exit it must remain a plain throttle press.
export function beginGasSlide(e,diameter,allowed,cancel){
  const {currentTarget:el,pointerId:id,clientX:x,clientY:y}=e
  if(e.pointerType!=='touch'||!el.hasPointerCapture?.(id)||
    !Number.isFinite(x+y+diameter)||diameter<=0)return null
  const car=drive.vehicle
  const threshold=pullDistance(diameter)
  const session=()=>drive.vehicle===car&&drive.mode==='drive'&&!drive.photoActive&&
    !steering.assist&&!globalThis.document?.hidden&&allowed()
  if(!session()||!mayPull(car))return null
  let pulled=false,closed=false,frame
  function set(next,cancelled=false){
    if(pulled===next)return
    pulled=next
    el.dataset.gasSlide=next?'held':'ready'
    hold('Space','gas-slide',next,cancelled)
  }
  function end(cancelled){
    if(closed)return
    closed=true
    offDrive()
    offReset()
    if(frame!==undefined)cancelAnimationFrame(frame)
    set(false,cancelled)
  }
  function abort(){
    if(closed)return
    end(true)
    cancel({currentTarget:el,pointerId:id})
  }
  function verify(){
    if(closed)return false
    if(el.dataset.ptr!==String(id)||!el.hasPointerCapture(id)||!session()){
      abort()
      return false
    }
    // An active combination cannot keep feeding an incident. If this was a
    // plain pedal hold, don't turn ordinary throttle into a new key release.
    if(!mayPull(car)){
      if(pulled)abort()
      else end(true)
      return false
    }
    return true
  }
  const offDrive=onDrive(verify)
  const offReset=onTouchReset(abort)
  // Vehicle state changes in place. A stopped thumb produces no pointermove.
  // Only an active pull needs a per-frame check for incidents and forced stops.
  function watch(){
    frame=undefined
    if(pulled&&verify())frame=requestAnimationFrame(watch)
  }
  function move(event){
    if(event.pointerId!==id||!verify())return
    const next=pullState(pulled,y-event.clientY,event.clientX-x,threshold)
    if(next===pulled)return
    set(next)
    if(next&&!closed&&frame===undefined)frame=requestAnimationFrame(watch)
  }
  return {move,end}
}
