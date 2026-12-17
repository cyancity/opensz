import {movementTips,stickTip} from './controls.js'
import {playerInView} from '../touch/nearby.js'
import {sz} from '../store.js'
import {getTouchSettings} from '../touch/preferences.js'
import {scopedKey} from '../life/profiles.js'

export const DURATION=5000
const walk=['move','look','interact','tasks','map','call','board','slide','slideJump','lean','invite']
const drive=['rules','gas','brake','exit']
const valid=new Set([...walk,...drive,'bike','together','greet'])
const firstInteraction=['地点旁点「交互」，街坊点「对话」。菜单→手机约玩家',
  '地点或街坊旁按 E 交互/交谈。按 Shift+K 邀请玩家']

const copy={
  ...movementTips,
  bike:['共享单车 · 点「骑车」，上推摇杆前进','共享单车 · 按 F 骑车，按 W 前进'],
  look:['拖动空白处转镜头，点「视角」切换人称','左键拖动转镜头，单击锁定鼠标，Esc 释放。按住右键原地环视，松开回正'],
  interact:['地点旁点「交互」，街坊旁点「对话」','地点或街坊旁按 E 交互/交谈'],
  invite:['右上四格 → 手机·约朋友','按 Shift+K 邀请朋友'],
  greet:['点「同行」双人图标向玩家打招呼，「对话」只找街坊','按 Enter 打开同行找玩家，按 E 和街坊交谈'],
  tasks:['点左上任务栏，或从菜单进「城市委托」','按 J 查看城市委托'],
  map:['点小地图打开大地图','按 M 打开地图，图上中键标记，右键看选项'],
  call:['打开菜单，点「试驾跑车」叫车','按 H 叫试驾跑车，或按住中键在轮盘拖选，松开确认'],
  board:['点「上车」开始驾驶','按 F 上车'],
  gas:['左右推摇杆转向，按住「油门」加速','按住 W 加速，A / D 转向'],
  brake:['按住「刹车」不放，停稳后可倒车','按住 S 刹车，停稳后继续按住倒车'],
  exit:['靠边点一次「下车」。「正在刹车」时再点会取消','靠边按一次 F 下车。「正在刹车」时再按会取消'],
  rules:['游戏内工作日 8–19 时严管。撞人全天计次，逃逸计两次，累计三次停驾']
}
const assistBrake='点方向起步，按住转向。按住「刹车」停稳，点方向继续。倒车请切双拇指'

export function loadLessons(storage,key) {
  try {
    const list=JSON.parse(storage.getItem(key))
    if (Array.isArray(list)) return new Set(list.filter(id=>valid.has(id)))
  } catch { /* Private mode and damaged saves still permit play. */ }
  return new Set()
}

const guideKey=scopedKey('opensz-guide-v1')
let openedTogether=false
export function offerPhonePath(){
  if(openedTogether||!getTouchSettings().onboarding)return false
  try{return !loadLessons(window.localStorage,guideKey).has('together')}
  catch{return true}
}

export function createLessons(storage,key,touch) {
  const learned=loadLessons(storage,key)
  if (key===guideKey && openedTogether) learned.add('together')
  const shown=new Set()
  let current=null, elapsed=0, last=null, next=0, wasDriving=false
  let checkPeer=0, nearbyPlayer=false, includeInvite=false
  function learn(id) {
    // Opening the lobby to invite someone does not teach the street shortcut.
    const greeted=id==='together' && shown.has('greet') && !learned.has('greet')
    if (!valid.has(id) || (learned.has(id) && !greeted)) return
    if (greeted) learned.add('greet')
    if (id==='together' && key===guideKey) openedTogether=true
    learned.add(id)
    try { storage.setItem(key,JSON.stringify([...learned])) } catch { /* Session only. */ }
  }
  function arrive(text) {
    learn('call')
    current={id:'arrival',text}
    elapsed=0
    last=null
  }
  function tick(now,context) {
    const {driving,riding,byBike,boardable,assist,broken,hidden,toast,onboarding=true}=context
    touch=context.touch ?? touch
    const textFor=id=>id==='interact' && includeInvite && !learned.has('together')
      ? firstInteraction[touch?0:1] : instruction(id,touch,context)
    if (current && current.id!=='arrival') {
      const text=textFor(current.id)
      if (text!==current.text) current={id:current.id,text}
    }
    if (driving && !wasDriving) next=now
    wasDriving=driving
    if ((riding || !onboarding) && current?.id!=='arrival') {
      current=null
      checkPeer=0
      last=null
      next=now
      return null
    }
    const delay=last==null ? 0 : Math.max(0,now-last)
    last=now
    if (hidden || driving || toast) checkPeer=0
    else if (now>=checkPeer && !learned.has('greet') && (!shown.has('greet') || current?.id==='greet')) {
      nearbyPlayer=playerInView(sz.pos)
      checkPeer=now+200
    }
    const eligible=id=>{
      // The nearest car may be under repair while the requested car is farther away.
      if (id==='arrival') return !driving && context.called
      if (id==='invite') return !driving && learned.has('interact') && !learned.has('together') &&
        (current?.id==='invite' || !learned.has('invite'))
      if (learned.has(id)) return false
      if (driving) {
        if (!drive.includes(id)) return false
        if (id==='gas' && assist) return false
        // Offer exit instructions as the player slows for a stop. A short
        // acceleration cancels the hint without consuming it. Keep warnings.
        if (id==='exit' && !broken && Math.abs(context.speed ?? 0)>(current?.id==='exit'?10:6.5)) return false
        return !broken || id==='exit'
      }
      if (id==='bike') return byBike
      if (id==='greet') return nearbyPlayer
      if (byBike && (id==='board' || id==='call')) return false
      if (id==='board') return boardable && !(context.called && shown.has('arrival'))
      if (id==='call') return !context.called && !boardable && !broken && !learned.has('board')
      if (id==='slide' || id==='lean') return learned.has('move')
      if (id==='slideJump') return learned.has('slide')
      return walk.includes(id)
    }
    if (current && !eligible(current.id)) {
      current=null
      next=now+350
      if (driving && !learned.has('rules')) next=now
    }
    if (hidden || (toast && current?.id!=='arrival')) {
      last=null
      return null
    }
    // Offer each brief encounter once per mount. Keep pickup and arrival priority.
    const prompt=eligible('bike') && !shown.has('bike') ? 'bike' :
      current?.id!=='bike' && eligible('greet') && !shown.has('greet') ? 'greet' : null
    if (onboarding && !riding && current?.id!=='arrival' && prompt) {
      shown.add(prompt)
      elapsed=0
      current={id:prompt,text:textFor(prompt)}
      return current
    }
    if (current) {
      elapsed+=delay
      if (elapsed<DURATION) return current
      shown.add(current.id)
      // Require a full visible interval for the traffic rules.
      if (current.id==='rules') learn('rules')
      current=null
      next=now+1200
    }
    if (!onboarding || riding || now<next) return null
    const id=(driving ? drive : walk).find(id=>!shown.has(id) && eligible(id))
    if (!id) return null
    elapsed=0
    // A street invitation is offered once per profile, even if interrupted.
    // Only opening the actual panel teaches 'together'.
    includeInvite=id==='interact' && !learned.has('invite') && !learned.has('together')
    if (includeInvite || id==='invite') learn('invite')
    current={id,text:textFor(id)}
    return current
  }
  return {learn,arrive,tick,has:id=>learned.has(id)}
}

function instruction(id,touch,{assist,settings,portrait}) {
  if (id==='move' && touch) return stickTip(settings,portrait)
  if (id==='look' && touch && portrait) return '拖动上方空白处转镜头，点「视角」切换人称'
  if (id==='gas' && touch) {
    if (settings?.steer==='buttons') return '按住「左转」或「右转」，按住「油门」加速'
    if (settings?.steer==='tilt') return '倾斜设备转向，按住「油门」加速'
  }
  if (id==='brake' && touch && assist) return assistBrake
  return copy[id][touch?0:1] ?? copy[id][0]
}

// Deliberate input plus an observed result. A teleport, route turn, failed
// interaction or a repair refusal must not count as a lesson completed.
export function observeActions(learn,prev,now) {
  if (now.panel==='together') learn('together')
  if (now.panel!==prev.panel) {
    if (now.panel==='map') learn('map')
    if (now.panel==='jobs') learn('tasks')
    if (now.panel && (now.panel===now.near || (now.panel==='step' && now.interacting))) learn('interact')
  }
  if (now.taskOpen) learn('tasks')
  if (now.riding) {
    learn('bike')
    return
  }
  if (now.driving) {
    learn('board')
    if (now.gas && !now.assist) learn('gas')
    if (now.brake) learn('brake')
    return
  }
  if (prev.driving && now.exiting) learn('exit')
  if (prev.driving || prev.riding || now.blocked || prev.blocked) return
  const distance=Math.hypot(now.x-prev.x,now.z-prev.z)
  if ((now.moving || prev.moving) && distance>1e-6 && distance<1) learn('move')
  if (now.slide || now.slideJump) learn('slide')
  if (now.slideJump) learn('slideJump')
  if (now.lean) learn('lean')
  if (now.dragging && (Math.abs(now.yaw-prev.yaw)>.0001 || Math.abs(now.pitch-prev.pitch)>.0001))
    learn('look')
}
