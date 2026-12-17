// 步行时 E 键的唯一目标裁决。
//
// E 已经是步行的通用交互键：地点、任务点、活动打卡和跟街坊交谈共用它。
// 玩家只按一次 E，所以这里必须只挑出一个胜者，不能一次 E 触发两件事。
//
// 优先级（明确且可测）：
// 1. 任务点最优先。玩家正站在委托环节上，HUD 已经提示「到站按 E」。
// 2. 附近有地点时，地点和街坊比距离：谁更近 E 就给谁；一样近则地点赢，
//    因为地点在 HUD 上有一条明确的「按 E」提示，街坊只有路边的标记。
// 3. 附近没有地点时，活动打卡优先于交谈（活动是进行中的流程，有专属提示）。
// 4. 都没有时，E 就是交谈。
//
// 纯函数：不读 React、不改状态。步行控制器传入已经采好的现场数据，
// 裁决结果决定这一次 E 到底做什么。

import {LOC_MAP} from '../locations.js'
import {nearestPedestrian} from '../avatar/crowdMotion.js'
import {canTalk} from '../../npc-lab/friends/keepsake/subjects.js'
import {gesturePose} from '../avatar/gestures.js'

// 街坊的可交谈半径，单位是街道单位（1 单位约 5 米）。
export const TALK_RANGE=1.6

// 别的界面占着屏幕时，E 不该把街坊拉出来。
export function blockedDialog(){
  if(typeof document==='undefined'||typeof document.querySelector!=='function')return false
  try{
    return !!document.querySelector('dialog[open]:not(.nearby-talk),.city-drawer,.szd-overlay:has(.szd-dialog)')
  }catch{
    return false
  }
}

// 能不能开始交谈。和街坊卡片自己的开聊条件保持一致。
export function canStartTalk(state){
  if(!state||state.panel)return false
  if(!canTalk(state))return false
  if(gesturePose.wheelOpen)return false
  return !blockedDialog()
}

// 地点目标。near 是步行扫描选出的最近地点，loc.pos 是它的交互点。
export function placeTarget(near,pos){
  const loc=near?LOC_MAP[near]:null
  if(!loc||!Array.isArray(loc.pos))return null
  return {kind:'place',distance:Math.hypot(pos[0]-loc.pos[0],pos[1]-loc.pos[1]),near}
}

// 街坊目标。只取身边最近的一位。
export function talkTarget(pos,person){
  if(!person)return null
  const x=Number(person.x),z=Number(person.z)
  if(!Number.isFinite(x)||!Number.isFinite(z))return null
  const distance=Math.hypot(pos[0]-x,pos[1]-z)
  if(distance>TALK_RANGE)return null
  return {kind:'talk',distance,person}
}

// 活动打卡目标。活动就在玩家脚下，交互距离为 0。
export function stampTarget(canInteract){
  return canInteract?{kind:'stamp',distance:0}:null
}

// 同距离时的固定次序：地点先于打卡，打卡先于街坊。
// 正在被提示的目标赢同距离的旁观目标。
const RANK={place:0,stamp:1,talk:2}

export function pickNearest(candidates){
  let best=null
  for(const candidate of candidates){
    if(!candidate)continue
    if(!best){best=candidate;continue}
    const rank=RANK[candidate.kind]??9,rankBest=RANK[best.kind]??9
    if(candidate.distance<best.distance||
      (candidate.distance===best.distance&&rank<rankBest))best=candidate
  }
  return best
}

// 调用方可以指定街坊；不指定时由这里取身边最近的一位。
export function pickPerson(person,pos){
  return person===undefined?nearestPedestrian(pos[0],pos[1]):person
}

// 一次 E 的完整裁决。
//
// state  getState() 的快照。
// pos   玩家位置。
// person 街坊记录；不指定时由这里取身边最近的一位。
// fieldCanInteract 活动模块能否打卡。
// atStep 是否站在任务点上。
export function resolveInteract({state,pos,person,fieldCanInteract=false,atStep=false}){
  if(!state||!pos)return null
  // 站在委托环节上，E 先回答委托。
  if(atStep)return {kind:'step'}
  const place=placeTarget(state.near,pos)
  const talk=canStartTalk(state)?talkTarget(pos,pickPerson(person,pos)):null
  if(place){
    // 地点和街坊比距离，谁近给谁；一样近给有 HUD 提示的地点。
    const winner=pickNearest([place,talk])
    if(winner&&winner.kind==='talk')return {kind:'talk',person:winner.person}
    return {kind:'place',near:place.near}
  }
  // 附近没有地点，活动打卡才轮得到。跟活动模块自己的 offer 顺序一致。
  if(fieldCanInteract)return {kind:'stamp'}
  return talk?{kind:'talk',person:talk.person}:null
}
