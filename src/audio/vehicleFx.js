import {audioBus,getAudioSettings} from './mixer.js'
import {getAudioCtx} from './engine/sharedCtx.js'
import {playTone} from './vehicleTones.js'
import {tryCarHorn} from './field/carCues.js'

export function impactTone(strength) {
  if(!Number.isFinite(strength)||strength<=0)return null
  return strength<.51?'tap':strength<.8?'crunch':'tear'
}

let hornAt=-Infinity,hitAt=-Infinity,previous=0
function audible(){
  const s=getAudioSettings()
  return !s.muted&&s.master>0&&s.ambient>0
}

// Independent car impulses within the same frame may upgrade the audible tier.
export function playImpact(strength){
  const tone=impactTone(strength)
  if(!tone||!audible())return false
  try {
    const c=getAudioCtx()
    if(!c||c.state==='closed')return false
    const t=c.currentTime
    if(t-hitAt<.085&&strength<=previous)return false
    const value=Math.min(1,strength)
    playTone(c,audioBus(c,'ambient'),tone,.28+.4*value,1.08-.16*value)
    hitAt=t
    previous=strength
    return true
  } catch { return false }
}

// One bounded burst per key edge, never an oscillator waiting for key-up.
export function playHorn(vehicle){
  if(!vehicle||vehicle.condition===0||vehicle.paused||vehicle.driving===false||!audible()||globalThis.document?.hidden)return false
  if(globalThis.navigator?.userActivation?.hasBeenActive===false)return false
  try {
    const c=getAudioCtx()
    const bike=vehicle.kind==='moto'
    if(c?.state!=='running'||c.currentTime-hornAt<(bike?.23:.36))return false
    // A cache miss must answer on this key edge. Never queue a delayed honk.
    if(!tryCarHorn(c,vehicle)){
      const kg=vehicle.spec?.massKg||1400
      playTone(c,audioBus(c,'ambient'),bike?'bike':'horn',.37,bike?1:1.08-kg*.000055)
    }
    hornAt=c.currentTime
    return true
  } catch { return false }
}
