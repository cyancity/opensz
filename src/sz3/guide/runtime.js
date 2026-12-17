import {drive} from '../../drive/store.js'
import {sz,getState,set,atStep} from '../store.js'
import {isRestricted} from '../order/law.js'
import {scopedKey} from '../life/profiles.js'
import {wantsTouch} from '../touch/input.js'
import {nearby} from './nearby.js'
import {createLessons} from './lessons.js'
import {arrivalText,boardingCar} from './targets.js'
import {trackInput} from './observe.js'
import {painter} from './paint.js'

const busy='.sz-entry:not([hidden]),.city-drawer,.city-balance[aria-expanded="true"],.city-vitals[hidden],body.photo-mode,.sz-fullscreen-note,.hand-receipt,dialog[open],.meet-trip:not([data-voyage=available])'

export function mountGuide(layer,setTip,{getTouchSettings,subscribeTouchSettings}={}) {
  let storage
  try { storage=window.localStorage } catch { /* Continue with in-memory lessons. */ }
  let mobile=wantsTouch()
  const lessons=createLessons(storage,scopedKey('opensz-guide-v1'),mobile)
  const input=trackInput(lessons.learn)
  const paint=painter(layer)
  let frame, next=0, called=null, previous=null, name, checkDevice=0

  function update(now) {
    const s=getState(), a=input.observe()
    // The five-second acceptance notice can outlive a walk across the site boundary.
    if (s.task?.id==='welcome' && s.task.index===0 && s.toast?.text.startsWith('已接单 · ') &&
        atStep()!==s.toast.text.includes('已到现场')) set({toast:null})
    const settings=getTouchSettings?.() ?? {}
    const {onboarding=true,contextTips=true}=settings
    if (now>=checkDevice) { mobile=wantsTouch(); checkDevice=now+250 }
    const quiet=document.querySelector('.city-vitals[data-quiet="true"]')
    const restricted=isRestricted(s)
    if (a.driving || (a.riding && !sz.calledVehicle) || (called && drive.vehicles.length && !drive.vehicles.includes(called))) called=null
    const summoned=restricted ? null : called ?? sz.calledVehicle
    const hidden=!!((quiet&&!summoned)||document.hidden || a.taskOpen || s.panel || s.job || s.task?.until || s.ride ||
      s.portrait || drive.photoActive || document.querySelector(busy))
    // doors() selects the actual F target, including a bike parked away from its dock.
    const byBike=!a.driving && !a.riding && sz.nearVehicleState?.kind==='bicycle'
    const car=restricted || byBike || a.riding ? null : a.driving ? drive.vehicle : boardingCar(sz.pos,drive.vehicles,summoned)
    // 沿用检修时的引导规则，跳过叫车、上车和踏板提示，保留下车与步行引导。
    const broken=restricted || car?.condition===0
    const toast=document.querySelector('.szhud-toast')
    // Use the safe-area layout chosen by TouchControls, including after rotation.
    const needsLayout=mobile && onboarding && !a.driving && !a.riding && (!lessons.has('move') || !lessons.has('look'))
    const portrait=needsLayout && document.querySelector('.sz-touch')?.dataset?.portrait==='true'
    const tip=lessons.tick(now,{hidden,toast,onboarding,driving:a.driving,assist:a.assist,touch:mobile,settings,portrait,
      byBike,riding:a.riding,speed:car?.speed,boardable:!!car && !broken,broken,called:!!summoned && summoned.condition!==0})
    // SzDrive may turn the camera toward the parking spot on the next frame.
    // Keep the bearing and metres current without restarting the five seconds.
    const text=tip?.id==='arrival'
      ? arrivalText(sz.pos,a.yaw,summoned,name,mobile,!onboarding || lessons.has('board'))
      : tip?.text
    if (previous?.id!==tip?.id || previous?.text!==text) {
      previous=tip ? {id:tip.id,text} : null
      setTip(previous)
    }
    if (layer.hidden!==hidden) layer.hidden=hidden
    if (hidden) return
    const points=a.driving || a.riding ? [] : nearby(sz.pos,s,car,summoned,contextTips)
    paint(now,toast,tip,points,sz.pos,a.yaw)
  }

  function arrive(e) {
    const {vehicle:v}=e.detail ?? {}
    if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.z) || v.condition===0 || isRestricted(getState())) return
    called=v
    name=e.detail.name
    if (getState().toast?.text.startsWith('已接单 · ')) set({toast:null})
    lessons.arrive()
    // A newly mounted button pulses three times via touch.css. Replay that
    // same pseudo-element animation when the player was already beside a car.
    const button=document.querySelector('.sz-touch [data-key="KeyF"][data-pulse]:enabled')
    if (button && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const pulse=button.getAnimations?.({subtree:true}).find(a=>a.animationName==='sz-enter-pulse')
      if (pulse) pulse.currentTime=0
      else button.animate?.([{boxShadow:'0 0 0 1px #8bf5da'},{boxShadow:'0 0 0 12px #8bf5da00'}],
        {duration:1000,iterations:3,easing:'ease-out'})
    }
    update(performance.now())
  }
  function run(now) {
    if (now>=next) { update(now); next=now+40 }
    frame=requestAnimationFrame(run)
  }
  const refresh=()=>update(performance.now())
  const unsubscribe=subscribeTouchSettings?.(refresh)
  document.addEventListener('visibilitychange',refresh)
  window.addEventListener('sz-car-arrived',arrive)
  frame=requestAnimationFrame(run)
  return ()=>{
    cancelAnimationFrame(frame)
    unsubscribe?.()
    document.removeEventListener('visibilitychange',refresh)
    window.removeEventListener('sz-car-arrived',arrive)
    input.dispose()
  }
}
