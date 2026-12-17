import {drive} from '../../drive/store.js'
import {repairSeconds,vehicleWarning} from '../carCondition.js'
import {assistHint} from './assist.js'

export function gearLabel(v){
  return v.gear<0?'R':!v.gear?'N':v.spec?.electric?'D':(v.manual?'M':'D')+v.gear
}

const unit=value=>Math.max(0,Math.min(1,Number.isFinite(value)?value:0))

// Rev limits differ even between the street bikes. EVs expose the controller's
// actual drive request, not metered battery power or a simulated engine speed.
export function readTach(v,out){
  const active=(v.condition??100)>0
  const electric=!!v.spec?.electric
  const rpm=active&&Number.isFinite(v.engineRpm)?Math.max(0,v.engineRpm):0
  const level=electric?(active?unit(v.throttle):0):unit(rpm/v.spec?.redline)
  out.value=electric?Math.round(level*100)+'%':String(Math.round(rpm/10)*10)
  out.tenths=Math.round(level*1000)
  out.red=!electric&&level>=.92
  out.launch=!active||v.paused?'':v.launchReady?'ready':v.launchHold>0?'hold':v.launchDrive>0?'go':''
  return out
}

export function slideLabel(v){
  if(v.drifting)return v.handbrake?'手刹漂移':'漂移'
  if(v.handbrake)return '手刹'
  return v.powerSlide>0&&v.throttle>0?'起漂':''
}

// Cache only the leaf nodes while the car is mounted. A parked restriction
// requires no frame-rate polling, but an outstanding repair still counts down.
export function watchInstruments(root,v,touch,restricted){
  const find=selector=>root.querySelector(selector)
  const health=find('.sz-drive-condition'),repair=find('.sz-drive-repair')
  const speed=find('.sz-drive-kph b'),warning=find('.sz-drive-warning')
  const gear=find('.sz-drive-gear'),slip=find('.sz-drive-slip'),hint=find('.sz-drive-assist')
  const dial=find('.sz-drive-tach'),number=find('.sz-tach-value')
  const reading={}
  let timer,previousCondition,previousSeconds,previousSpeed,previousGear,previousMode,previousHint
  let previousValue,previousLevel,previousRed,previousLaunch,previousIdle
  function sample(){
    if(drive.mode!=='drive'||drive.vehicle!==v)return
    const condition=v.condition??100
    if(condition!==previousCondition){
      previousCondition=condition
      health.textContent=condition+'%'
      root.dataset.critical=String(condition<=30)
      warning.textContent=restricted?(condition<=0?'车辆故障 · ':'')+'已停驾，可下车':vehicleWarning(condition,touch)
    }
    const seconds=condition<100&&v.repairAt?repairSeconds(v):0
    if(previousSeconds!==seconds){
      previousSeconds=seconds
      repair.textContent=seconds>0?' '+seconds+'s':''
    }
    const kph=Math.round(Math.abs(v.speed||0)*3.6)
    if(previousSpeed!==kph){
      previousSpeed=kph
      speed.textContent=String(kph)
    }
    const label=gearLabel(v)
    if(previousGear!==label){
      previousGear=label
      gear.textContent=label
    }
    const active=!restricted&&condition>0&&!v.paused
    const cue=active&&touch?assistHint(v):''
    if(previousHint!==cue){
      previousHint=cue
      hint.textContent=cue
    }
    const mode=active?slideLabel(v):''
    if(previousMode!==mode){
      previousMode=mode
      slip.textContent=mode
      root.dataset.drifting=String(active&&!!v.drifting)
      root.dataset.brake=String(active&&!!v.handbrake)
    }
    if(!dial)return
    readTach(v,reading)
    if(previousValue!==reading.value){
      previousValue=reading.value
      number.textContent=reading.value
    }
    if(previousLevel!==reading.tenths){
      previousLevel=reading.tenths
      dial.style.setProperty('--tach-level',reading.tenths/10+'%')
    }
    if(previousRed!==reading.red){
      previousRed=reading.red
      dial.dataset.red=String(reading.red)
    }
    if(previousLaunch!==reading.launch){
      previousLaunch=reading.launch
      dial.dataset.launch=reading.launch
    }
    if(touch)return
    const idle=active&&condition>30&&Math.abs(v.speed)<.04&&!v.handbrake&&!v.autoDriving&&!v.hold
    if(previousIdle!==idle){
      previousIdle=idle
      root.dataset.idle=String(idle)
    }
  }
  function sync(){
    clearInterval(timer)
    if(document.hidden)return
    sample()
    if(!restricted)timer=setInterval(sample,1000/18)
    else if(v.condition<100)timer=setInterval(()=>{
      sample()
      if(v.condition>=100)clearInterval(timer)
    },250)
  }
  sync()
  document.addEventListener('visibilitychange',sync)
  return ()=>{
    clearInterval(timer)
    document.removeEventListener('visibilitychange',sync)
  }
}
