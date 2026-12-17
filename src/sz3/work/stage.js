// 任务场景的当前状态：打工、委托环节、外卖取送都在这里排队上演。
// 只存数据，不依赖 store；HUD 宿主负责把结果交回经济系统。
import {sceneKeys} from './registry.js'

let current=null
const listeners=new Set()
const emit=()=>{for(const fn of listeners)fn()}

export const hasScene=key=>sceneKeys.has(key)
export const stageScene=()=>current
export function onStage(fn){listeners.add(fn);return()=>listeners.delete(fn)}

// kind: job | step | delivery；key 对应 registry 里的一行。
export function openStage(scene){
  if(!hasScene(scene.key))return false
  current={...scene,openedAt:Date.now()}
  emit()
  return true
}
export function closeStage(){
  if(!current)return
  current=null
  emit()
}
