import {scopedKey} from '../life/profiles.js'

const key=scopedKey('opensz-touch-v1')
export const touchDefaults=Object.freeze({
  stick:'floating',stickSize:1,buttonSize:1,opacity:1,mirror:false,
  portrait:'thumbs',steer:'stick',sensitivity:1,vibration:true,onboarding:true,contextTips:true
})

export function cleanTouchSettings(value){
  const number=(k,low,high)=>Number.isFinite(value?.[k])?
    Math.min(high,Math.max(low,value[k])):touchDefaults[k]
  return Object.freeze({
    stick:value?.stick==='fixed'?'fixed':'floating',
    stickSize:number('stickSize',.6,1.3),
    buttonSize:number('buttonSize',.6,1.3),
    opacity:number('opacity',.6,1.3),
    mirror:value?.mirror===true,
    portrait:value?.portrait==='assist'?'assist':'thumbs',
    steer:['buttons','tilt'].includes(value?.steer)?value.steer:'stick',
    sensitivity:number('sensitivity',.5,2),
    vibration:value?.vibration!==false,
    onboarding:value?.onboarding!==false,
    contextTips:value?.contextTips!==false
  })
}
let settings=touchDefaults
try{settings=cleanTouchSettings(JSON.parse(globalThis.window?.localStorage?.getItem(key)||'null'))}catch{/* Storage can be disabled. */}
const listeners=new Set()
export function getTouchSettings(){return settings}
export function subscribeTouchSettings(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
export function setTouchSettings(change){
  settings=cleanTouchSettings({...settings,...change})
  try{globalThis.window?.localStorage?.setItem(key,JSON.stringify(settings))}catch{/* Keep in-memory settings. */}
  for(const fn of listeners)fn()
}
export function resetTouchSettings(){setTouchSettings(touchDefaults)}

export function hasHaptics(device=globalThis.navigator){
  return typeof device?.vibrate==='function' && /Android/i.test(device.userAgent)
}
export function vibrateTouch(ms){
  if(!settings.vibration||!hasHaptics()||!(ms>0)||globalThis.document?.hidden)return false
  try{return navigator.vibrate(Math.min(80,Math.round(ms)))}catch{return false}
}
