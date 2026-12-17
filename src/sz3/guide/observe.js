import {keys} from '../../drive/input.js'
import {drive,onDrive} from '../../drive/store.js'
import {touch,steering} from '../touch/input.js'
import {sz,getState} from '../store.js'
import {gesturePose} from '../avatar/gestures.js'
import {view} from './camera.js'
import {observeActions} from './lessons.js'

export function trackInput(learn) {
  const abort=new AbortController()
  const listen=(type,fn)=>window.addEventListener(type,fn,{capture:true,passive:true,signal:abort.signal})
  let pointer=null, dragUntil=0, exitUntil=0, interactUntil=0
  const canvas=e=>view.canvas ? e.target===view.canvas : e.target?.tagName==='CANVAS' && !e.target.closest('.city-street')
  listen('pointerdown',e=>{
    if (canvas(e) && e.button===0) pointer=e.pointerId
  })
  listen('pointermove',e=>{
    if (pointer===e.pointerId && canvas(e)) dragUntil=performance.now()+160
  })
  listen('mousemove',e=>{
    if (document.pointerLockElement && canvas(e) && (e.movementX || e.movementY))
      dragUntil=performance.now()+160
  })
  const release=e=>{ if (pointer===e.pointerId) pointer=null }
  listen('pointerup',release)
  listen('pointercancel',release)
  listen('blur',()=>{pointer=null; dragUntil=exitUntil=interactUntil=0})
  listen('keydown',e=>{
    if (e.repeat || getState().panel || e.target?.isContentEditable ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return
    if (e.code==='KeyF' && drive.mode==='drive') exitUntil=performance.now()+600
    if (e.code==='KeyE' && drive.mode==='walk') interactUntil=performance.now()+250
  })
  function sample() {
    const now=performance.now(), s=getState(), v=drive.vehicle
    const driving=drive.mode==='drive' && !!v
    const blocked=!!(s.panel || s.job || s.ride || s.route || s.portrait || s.task?.until || document.hidden)
    return {
      panel:s.panel,near:s.near,driving,blocked,
      riding:drive.mode==='walk' && !!drive.bicycle,
      x:sz.pos[0],z:sz.pos[1],yaw:sz.viewYaw ?? sz.startYaw ?? -1.05,pitch:view.camera?.rotation.x ?? 0,
      taskOpen:!!document.querySelector('.city-task-toggle[aria-expanded="true"]'),
      interacting:now<interactUntil,exiting:now<exitUntil,dragging:now<dragUntil && sz.travelYaw==null,
      moving:!!(touch.x || touch.y || keys.left || keys.right || keys.throttle || keys.brake),
      slide:gesturePose.slide>.05,slideJump:gesturePose.slideJump>.05,lean:Math.abs(gesturePose.lean)>.05,
      assist:steering.assist,
      gas:!blocked && keys.throttle && v?.throttle>0,
      brake:!blocked && keys.brake && v?.brake>0
    }
  }
  let prev=sample()
  function observe() {
    const current=sample()
    observeActions(learn,prev,current)
    prev=current
    return current
  }
  const off=onDrive(observe)
  return {observe,dispose(){abort.abort();off()}}
}
