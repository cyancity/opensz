import {useEffect} from 'react'
import {field} from '../../mods/activities/ui/field.js'
import {isHudDrawerOpen,touch} from '../touch/input.js'
export {isHudDrawerOpen,touch} from '../touch/input.js'
import {attachLook,footPitchRange,radiansForDrag,tiltPitch} from '../../perf/look.js'
import {stopWalking} from '../life/navigation.js'
import {sz,set,getState,atStep,toast} from '../store.js'
import {jump,motion,canLift,isPhotoJumpBlocked} from '../contact.js'
import {drive} from '../../drive/store.js'
import {attachPortrait,adjustPortrait,turnPortrait} from '../portrait.js'
import {autopilot} from '../script/autopilot.js'
import {gesturePose} from '../avatar/gestures.js'
import {beginSlide,clearMoves,queueLift,tryLift} from './slide.js'
import {resolveInteract} from './interactTarget.js'

export const WALK_SPEED=1,RUN_SPEED=2.2
export const keys=Object.create(null)
export const quick={open:false}
export const inWheel=()=>gesturePose.wheelOpen||quick.open
// 按键可能已把请求从落地缓存交给物理队列。只撤销未消费的请求，保留空中速度和离台宽限。
export function cancelPendingJump(moves){
  moves.queued=moves.bufferX=moves.bufferZ=0
  motion.queued=false
  motion.launch=null
}
export function leanInput(){
  const right=keys.KeyX||keys.KeyE&&!getState().near&&!atStep()
  return Number(!!right)-Number(!!(keys.KeyZ||keys.KeyQ))
}
export function useFootInput({gl,portrait,spring,moves,camYawRef,pitchRef,onInteractRef}){
  useEffect(()=>attachFootInput({gl,portrait,spring,moves,camYawRef,pitchRef,onInteractRef}),
    [gl,portrait,spring,moves,camYawRef,pitchRef,onInteractRef])
}

export function attachFootInput({gl,portrait,spring,moves,camYawRef,pitchRef,onInteractRef}){
  const canvas = gl.domElement

  // 输入框打字时不劫持按键
  const typing = (e) => {
    const t = e.target
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
  }

  const onKeyDown = (e) => {
    if (typing(e)||getState().panel||isHudDrawerOpen()||e.isComposing||inWheel()||e.altKey||e.metaKey) return
    if(e.ctrlKey||e.code.startsWith('Control'))return
    // 抽屉开关和失焦都会清键。系统连发只能延续本次按下，不能重新启动输入。
    if(e.repeat&&!keys[e.code])return
    // 驾驶捕获也会取消街景空格的默认行为，不能靠 defaultPrevented 区分按钮和跳跃。
    if(e.code==='Space'&&e.target?.closest?.('button,[role=button],summary,[data-paddle]'))return
    if((e.code==='Space'||e.code==='KeyC')&&isPhotoJumpBlocked())return
    if(getState().portrait&&(e.code==='Escape'||e.code==='KeyV'||e.code==='Space'||e.code==='KeyF'||e.code==='KeyG'||/^Key[WASD]$/.test(e.code))){
      set({portrait:false})
      if(e.code==='Escape'||e.code==='KeyV'){e.preventDefault();return}
    }
    if (e.code.startsWith('Arrow')){e.preventDefault();return}
    keys[e.code] = true
    // ---- 城市脚本挂机接管（script/autopilot）----
    // 挂机中玩家按移动键：通知 runtime 暂停脚本；按键不拦截，移动权自然回到玩家
    if (autopilot.active && !e.repeat) {
      const c = e.code
      if (c === 'KeyW' || c === 'KeyA' || c === 'KeyS' || c === 'KeyD' ) {
        autopilot.onTakeover?.()
      }
    }
    if (e.repeat || getState().panel || motion.stun || motion.respawn) return
    // 驾驶中：V 归 SzDriveCamera（摩托视角）、E 不触发步行交互
    const driving = drive.mode === 'drive' && drive.vehicle
    if (driving && (e.code === 'KeyV' || e.code === 'KeyE')) return
    if(drive.bicycle){
      if(e.code==='KeyC'||e.code==='Space'){
        e.preventDefault()
        if(e.code==='KeyC')keys.cycleLift=true
        return
      }
      if(e.code==='KeyE'){toast('先靠边停车，再与附近的人和地点互动');return}
    }
    if((e.code==='Space'||e.code==='KeyC')&&!driving){
      if(getState().job||getState().task?.until||getState().ride)return
      e.preventDefault()
      const iy=touch.y+Number(!!(keys.KeyW))-Number(!!(keys.KeyS))
      const ix=touch.x+Number(!!(keys.KeyD))-Number(!!(keys.KeyA))
      const speed=(keys.ShiftLeft||keys.ShiftRight||touch.run?RUN_SPEED:WALK_SPEED)/Math.max(1,Math.hypot(ix,iy))
      const sn=Math.sin(camYawRef.current),cs=Math.cos(camYawRef.current)
      const vx=(ix*cs-iy*sn)*speed,vz=(-iy*cs-ix*sn)*speed
      if(e.code==='KeyC'){
        const sprint=!!(keys.ShiftLeft||keys.ShiftRight||touch.run)
        const runIn=moves.runIn>0&&!(sprint&&(ix||iy))
        if(!beginSlide(moves,runIn?moves.runX:vx,runIn?moves.runZ:vz,sprint||runIn,motion.air||motion.queued)){
          if(!moves.speed&&!motion.air&&!moves.cool)toast('先跑起来，再按滑铲')
          return
        }
      }else{
        queueLift(moves,vx,vz)
        tryLift(moves,canLift(),jump)
      }
      if(getState().route)stopWalking()
    } else if (e.code === 'KeyV') {
      // 切换第三/第一人称
      set({ camMode: getState().camMode === 'third' ? 'first' : 'third' })
    } else if (e.code === 'KeyE') {
      // 交互：一次 E 只给一个目标。地点、任务点、打卡和交谈共用这个键，
      // 裁决在 interactTarget 里做，靠近谁就给谁。
      const s = getState()
      if(!s.job && !s.panel && !s.task?.until){
        const target = resolveInteract({
          state: s,
          pos: sz.pos,
          fieldCanInteract: field.canInteract(),
          atStep: atStep(),
        })
        if(target?.kind==='step'){
          set({panel:'step',route:null})
        }else if(target?.kind==='place'){
          onInteractRef.current(target.near)
        }else if(target?.kind==='stamp'){
          field.interact(e.repeat)
        }else if(target?.kind==='talk'){
          // 把选中的街坊一起送过去，免得卡片再选一次人而选到别人。
          window.dispatchEvent(new CustomEvent('sz-npc-talk',{detail:{person:target.person}}))
        }
      }
    }
  }
  const onKeyUp = (e) => { keys[e.code] = false }
  const onBlur = () => {
    cancelPendingJump(moves)
    clearMoves(moves)
    spring.reset()
    for (const k in keys) keys[k] = false
  }
  const onVisibility = () => { if(document.hidden)onBlur() }

  const pinch=attachPortrait(canvas,{
    allowed:()=>{
      const s=getState()
      return !s.panel&&!s.ride&&!s.route&&!s.job&&!s.task?.until&&drive.mode==='walk'&&!drive.bicycle&&s.camMode!=='overlook'&&
        !inWheel()&&!isHudDrawerOpen()&&!moves.speed&&!motion.air&&!motion.stun&&!motion.respawn&&!autopilot.active&&!touch.x&&!touch.y&&
        !(keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD)
    },
    zoom:amount=>{
      const active=getState().portrait
      if(!active)portrait.level=0
      const next=adjustPortrait(portrait,amount,sz.yaw)
      if(active!==next)set({portrait:next})
    }
  })
  const detach=attachLook(canvas,(dx,dy,touch,gain)=>{
    const x=radiansForDrag(dx,touch,gain),y=radiansForDrag(dy,touch,gain,true)*(getState().camMode==='first'?.70:1)
    if(getState().portrait){turnPortrait(portrait,x*1.45,y);return}
    camYawRef.current-=x
    const before=pitchRef.current
    pitchRef.current=tiltPitch(before,-y,...footPitchRange(getState().camMode))
    spring.push(-x,pitchRef.current-before)
  },{allow:()=>!inWheel()&&!isHudDrawerOpen()&&!pinch.pinching()&&!getState().panel&&!getState().ride&&drive.mode==='walk',allowLock:true})
  window.addEventListener('sz-controls-release',onBlur)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  window.addEventListener('pagehide', onBlur)
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    window.removeEventListener('sz-controls-release',onBlur)
    detach();pinch.dispose();onBlur()
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
    window.removeEventListener('pagehide', onBlur)
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
