// 驾驶模式唯一键盘源。capture 阶段拦截游戏键，防止页面滚动/浏览器默认行为。
// 用法：持续按住读 keys.xxx；边沿触发（F/V/C 等）在 useFrame 里调 wasPressed('KeyF')。
import {paddle,resetTransmission,cancelLaunch} from './transmission.js'
export const keys = { throttle: false, brake: false, left: false, right: false, handbrake: false, shift: false }

const HELD = {
  KeyW: 'throttle',
  KeyS: 'brake',
  KeyA: 'left',
  KeyD: 'right',
  Space: 'handbrake',
  ShiftLeft: 'shift', ShiftRight: 'shift',
}
const GAME_CODES = new Set([...Object.keys(HELD), 'KeyF', 'ArrowDown', 'ArrowUp', 'GearMode', 'KeyC', 'KeyV', 'KeyP', 'KeyH'])
const pressed = new Set()
const owners = new Map()
const touchEvents = new WeakMap()
const brakePresses = new Map()
const gasPresses = new Map()
const steerPresses = new Map()
let brakeEdge=false
const paddleArrows = new Map()
const heldArrows = new Map()
const isVertical = code => code === 'ArrowUp' || code === 'ArrowDown'
const touchBrake = 'touch:Space'
const contexts = new WeakMap()
const decisions = new WeakMap()
const unscoped = Object.freeze({})

// Keep the normal capture path (including manual takeover). Only the touch
// bridge marks its events, so other keyboard event producers stay independent.
export function dispatchTouchKey(host, event, cancelled = false) {
  touchEvents.set(event, cancelled)
  host.dispatchEvent(event)
}

export function clearTouchBrakePress() {
  brakePresses.delete(touchBrake)
  brakePresses.delete('tap')
  gasPresses.delete('touch:KeyW')
  gasPresses.delete('tap')
  steerPresses.delete('touch:KeyA')
  steerPresses.delete('touch:KeyD')
}

function owner(e) {
  return touchEvents.has(e) ? 'touch:' + e.code : e.code
}

// Read the street state at keydown, even between closing a menu and sampling
// the next frame. Other driving scenes keep their normal frame-based arming.
export function bindDriveContext(host, read) {
  steerPresses.clear()
  contexts.set(host, read)
  return () => {
    if (contexts.get(host) !== read) return
    steerPresses.clear()
    contexts.delete(host)
  }
}

function isTyping(e) {
  const t = e.target
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
}

function acceptsKey(e) {
  // Browser shortcuts and IME composition must not enter the game queue.
  // Preserve Shift as a driving input and always process releases below.
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.keyCode === 229 || isTyping(e)) return false
  if (!GAME_CODES.has(e.code) || e.defaultPrevented ||
      e.target?.closest?.('input,dialog[open],[role=dialog],.szd-chat,textarea,select,[role=textbox]')) return false
  // 空格留给聚焦的按钮（含按住说话）。焦点移开后的连发也不能开始拉手刹。
  if (e.code === 'Space') {
    if (e.target?.closest?.('button,[role=button],summary,[data-paddle]')) return false
    if (e.repeat && (!keys.handbrake || !owners.get('handbrake')?.has(owner(e)))) return false
  }
  return true
}

function pressContext(e) {
  if (!acceptsKey(e)) return false
  const context = contexts.get(e.currentTarget)?.(e.code) ?? unscoped
  return context.blocked ? false : context
}

function keyDown(e) {
  const context = pressContext(e)
  decisions.set(e, context)
  if (!context) return
  e.preventDefault()
  // OS repeats never create or restore an axis. A real hold lasts until keyup.
  if (e.repeat) return
  const source = owner(e)
  if(isVertical(e.code)||e.code==='GearMode'){
    // The arrow pair belongs only to the current seat. Simultaneous ↑↓
    // returns to D, including when the pair straddles a frame boundary.
    const car=context===unscoped?unscoped:context.vehicle
    if(!car)return
    if(e.code==='GearMode'){
      if(touchEvents.has(e))paddleArrows.set('mode',car)
      return
    }
    const opposite=e.code==='ArrowUp'?'ArrowDown':'ArrowUp'
    if(!touchEvents.has(e)){
      heldArrows.set(e.code,car)
      if(heldArrows.get(opposite)===car)paddleArrows.set('auto',car)
    }
    paddleArrows.set(e.code,car)
    return
  }
  if (e.code === 'Space') brakePresses.set(source, context)
  else pressed.add(e.code)
  if(e.code==='KeyS'||e.code==='Space'){
    brakeEdge=true
    gasPresses.clear()
  }
  if(e.code==='KeyW'&&!brakeEdge&&!keys.brake&&!keys.handbrake&&
    (context===unscoped||context.vehicle))gasPresses.set(source,context)
  const h = HELD[e.code]
  // A real pedal release followed by a fresh press can fit between frames.
  // A second owner of an already pressed pedal must not restart its clock.
  const car=context.vehicle
  if ((h==='left'||h==='right') && (context===unscoped||car)) {
    if (h==='left' ? keys.right : keys.left) steerPresses.clear()
    else if (!keys[h]) steerPresses.set(source,{
      context,host:e.currentTarget,code:e.code,side:h==='left'?1:-1,released:false
    })
  }
  if(car&&(h==='throttle'||h==='brake')&&!keys[h]){
    if(h==='brake')car.launchStopped=false
    if(car.launchHold)cancelLaunch(car)
  }
  if (h) {
    // Pause and seat changes can clear keys directly between events.
    if (!keys[h] || !owners.has(h)) owners.set(h, new Set())
    owners.get(h).add(source)
    keys[h] = true
  }
}

// The capture listener itself cancels accepted events. A standalone pilot
// shares the same filter when its host has no keyboard binding.
export function isManualPress(e, car) {
  const axis = HELD[e.code]
  if (e.repeat || (e.code !== 'KeyF' && (!axis || axis === 'shift'))) return false
  const context = decisions.get(e) ?? pressContext(e)
  if (!context || (context !== unscoped && context.vehicle !== car)) return false
  return !car.paused || !!context.resuming
}

export function takeBrakePress(v) {
  if (!brakePresses.size) return false
  let accepted = false
  for (const context of brakePresses.values()) {
    if ((context === unscoped || context.vehicle === v) && (v.brakeArmed || context.resuming)) accepted = true
  }
  brakePresses.clear()
  return accepted
}

// Only bridge a complete tap missed between two samples. A held key is
// sampled normally. Never replay a walking or another seat's accelerator.
export function takeGasTap(v) {
  brakeEdge=false
  if(!gasPresses.size)return false
  let accepted=false
  for(const c of gasPresses.values())
    if((c===unscoped||c.vehicle===v)&&v.brakeArmed)accepted=true
  gasPresses.clear()
  return accepted&&!keys.throttle&&!keys.brake&&!keys.handbrake
}

// A tap is eligible only if *both* events fell between driver samples.
// Sampling while held consumes the edge; keyup cannot inject an extra turn.
export function takeSteerTap(v) {
  if (!steerPresses.size) return 0
  let left=false,right=false
  if (v?.driving && v.condition>0 && !v.paused && !v.autoDriving &&
      !v.paddlesBlocked && !v.hold && !keys.left && !keys.right) {
    for (const {context,host,code,side,released} of steerPresses.values()) {
      if (!released || (context===unscoped && !v.brakeArmed)) continue
      if (context!==unscoped) {
        if (context.vehicle!==v) continue
        const live=contexts.get(host)?.(code)
        if (live?.vehicle!==v || live.blocked) continue
      }
      if (side>0) left=true
      else right=true
    }
  }
  steerPresses.clear()
  return Number(left)-Number(right)
}

function keyUp(e) {
  if(isVertical(e.code)&&!touchEvents.has(e))heldArrows.delete(e.code)
  const h = HELD[e.code]
  const sources = owners.get(h)
  const released=sources?.delete(owner(e))
  if (released && !sources.size) keys[h] = false
  if (released && (h==='left'||h==='right')) {
    const source=owner(e),press=steerPresses.get(source)
    if (press) {
      const live=contexts.get(e.currentTarget)?.(e.code)
      if (touchEvents.get(e) || live?.blocked || live?.vehicle!==press.context.vehicle) steerPresses.delete(source)
      else press.released=true
    }
  }
  if(e.code==='KeyW'&&touchEvents.has(e)){
    const context=gasPresses.get('touch:KeyW')
    if(context&&!touchEvents.get(e))gasPresses.set('tap',context)
    gasPresses.delete('touch:KeyW')
  }
  if(released&&e.code==='KeyS'&&!keys.brake&&touchEvents.get(e)){
    // Losing the brake pointer is not a deliberate clutch release. Require
    // a fresh touch before applying gas, but preserve other input owners.
    const gas=owners.get('throttle')
    if(gas?.delete('touch:KeyW')&&!gas.size)keys.throttle=false
    gasPresses.delete('touch:KeyW')
    gasPresses.delete('tap')
    const car=contexts.get(e.currentTarget)?.(e.code)?.vehicle
    if(car)cancelLaunch(car)
  }
  if (e.code === 'Space' && touchEvents.has(e)) {
    // A completed tap survives cancellation of a later gesture before sampling.
    const context = brakePresses.get(touchBrake)
    if (context && !touchEvents.get(e)) brakePresses.set('tap', context)
    brakePresses.delete(touchBrake)
  }
}

export function releaseInputs() {
  for (const k of Object.keys(keys)) keys[k] = false
  owners.clear()
  brakeEdge=false
  gasPresses.clear()
  steerPresses.clear()
  brakePresses.clear()
  pressed.clear()
  paddleArrows.clear()
  heldArrows.clear()
}

export function bindDriveInput(host) {
  host.addEventListener('keydown', keyDown, true)
  host.addEventListener('keyup', keyUp, true)
  host.addEventListener('blur', releaseInputs)
  host.addEventListener('sz-controls-release', releaseInputs)
  return () => {
    host.removeEventListener('keydown', keyDown, {capture:true})
    host.removeEventListener('keyup', keyUp, {capture:true})
    host.removeEventListener('blur', releaseInputs)
    host.removeEventListener('sz-controls-release', releaseInputs)
    releaseInputs()
  }
}

if (typeof globalThis.addEventListener === 'function') bindDriveInput(globalThis)

// 消费式边沿查询：本帧该键被按下过一次则返回 true（每次按下只报一次）
export function wasPressed(code) {
  if (code === 'Space') {
    const pending = brakePresses.size > 0
    brakePresses.clear()
    return pending
  }
  return pressed.delete(code)
}

function commanded(v,key){
  const owner=paddleArrows.get(key)
  return !!v&&(owner===v||owner===unscoped)
}

// A shift is a press edge, never a motion axis. Empty the queue even if
// the menu just opened, the driver changed seats or assistance took over.
export function samplePaddles(v,paused,assisted){
  const up=commanded(v,'ArrowUp'),down=commanded(v,'ArrowDown')
  const mode=commanded(v,'mode'),auto=commanded(v,'auto')
  paddleArrows.clear()
  if(!v||paused||assisted){
    heldArrows.clear()
    steerPresses.clear()
  }
  if(!v)return
  v.paddlesBlocked=!!(paused||assisted)
  if(assisted||v.autoDriving||!v.condition)resetTransmission(v)
  if(paused||assisted||!v.condition){cancelLaunch(v);return}
  if(v.spec?.electric)return
  if(auto){
    if(v.manual)paddle(v,0)
    return
  }
  if(!mode&&up===down)return
  if(v.autoDriving)v.onManualTakeover?.('paddle')
  if(!v.autoDriving)paddle(v,mode?0:up?1:-1)
}

export {resetTransmission}
