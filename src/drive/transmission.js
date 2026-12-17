// Driver commands are consumed once per visual frame. Timers and engine
// behaviour advance inside each physics substep, including on slow devices.
export const ARM_SECONDS=2
const coldSeconds=3.6
// Wind up promptly. The two-second pedal interlock is independent of
// engine response, so the driver hears the limiter before releasing S.
const spoolSeconds=.4

export function newTransmission(p,requestedRpm){
  const target=Number.isFinite(requestedRpm)?requestedRpm:p.launchRpm
  return {
    manual:false,paddlesBlocked:false,paddleNote:'',paddleTime:0,
    autoDriving:false,onManualTakeover:null,
    launchRpm:p.electric?0:Math.max(p.idle+300,Math.min(p.redline*.88,target)),
    launchGear:0,launchPhase:0,launchHold:0,launchReady:false,launchDrive:0,launchStopped:false,
    coldStart:0,engineTime:0,parkTime:0,
  }
}

export function cancelLaunch(v){
  if(v.manual&&v.launchGear)v.gear=v.launchGear
  v.launchGear=0
  v.launchReady=false
  v.launchPhase=0
  v.launchDrive=v.launchHold=0
}

export function resetTransmission(v){
  cancelLaunch(v)
  v.manual=v.launchStopped=false
  v.paddleTime=0
  v.paddleNote=''
}

function notify(v,text){
  v.paddleNote=text
  v.paddleTime=1.25
}

// A paddle selects manual mode immediately. The first down-pull in first
// gear locks M1. Deliberately refuse an over-rev before touching the clutch.
export function paddle(v,direction){
  if(!v?.driving||v.paused||v.autoDriving||v.paddlesBlocked||!v.condition||v.spec.electric)return
  if(v.gear<1||v.speed<-.1)return notify(v,'倒车中')
  if(v.launchHold>0&&direction)return notify(v,'先松开踏板')
  const p=v.spec
  if(!direction){
    v.manual=!v.manual
    v.launchGear=0
    return notify(v,v.manual?'已锁定 '+v.gear+' 挡':'自动换挡')
  }
  if(v.shiftLeft>0)return
  const next=v.gear+direction
  if(next<1||next>p.gears.length){
    v.manual=true
    return notify(v,next<1?'已锁定 1 挡':'已是最高挡')
  }
  if(direction<0&&v.speed>=p.redSpeeds[next-1]*.995)return notify(v,'转速过高 · 暂不能降挡')
  v.manual=true
  v.gear=next
  v.shiftLeft=p.shiftCut*(direction<0?.75:1)
  v.paddleTime=0
  v.paddleNote=''
  v.launchDrive=0
}

function startEngine(v,p,dt){
  // Parked vehicles never run a starter. A brief exit, HUD drawer or pause
  // should not make an already running engine sound cold again.
  if(!v.driving){
    v.coldStart=0
    if(!v.paused&&v.engineTime>0){
      v.parkTime+=dt
      if(v.parkTime>=45)v.engineTime=0
    }
    return
  }
  v.parkTime=0
  if(p.electric||v.engineTime>=coldSeconds){v.coldStart=0;return}
  v.engineTime=Math.min(coldSeconds,(v.engineTime||0)+dt)
  const rise=Math.min(1,v.engineTime/.23)
  const settle=Math.max(0,(v.engineTime-.23)/(coldSeconds-.23))
  v.coldStart=rise*(2-rise)*(1-settle)**3
}

export function advanceTransmission(v,p,dt){
  if(v.paddleTime>0){
    v.paddleTime=Math.max(0,v.paddleTime-dt)
    if(!v.paddleTime)v.paddleNote=''
  }
  startEngine(v,p,dt)
  if(v.autoDriving||!v.driving){
    if(v.manual||v.launchHold||v.launchDrive||v.launchStopped)resetTransmission(v)
    return
  }
  const armed=v.launchReady
  const available=!v.paddlesBlocked&&!v.hold&&!v.limp&&!v.handbrake&&v.throttle>=.85&&v.condition>30
  if(available&&v.brake>=.8&&Math.abs(v.speed)<.04){
    if(!v.launchHold&&v.manual)v.launchGear=v.gear
    v.launchHold=Math.min(ARM_SECONDS,(v.launchHold||0)+dt)
    v.launchReady=v.launchHold>=ARM_SECONDS-1e-7
    if(!p.electric&&v.launchHold>=spoolSeconds)
      v.launchPhase=armed?(v.launchPhase+dt*8)%1:((v.launchHold-spoolSeconds)*8)%1
    v.launchStopped=true
    v.launchDrive=0
    v.gear=1
    v.shiftLeft=0
    return
  }
  // Aborting by releasing the throttle must not select reverse while the
  // same foot is still on the brake. A fresh brake press can reverse.
  if(!v.brake)v.launchStopped=false
  if(armed&&available&&!v.brake&&Math.abs(v.speed)<.04)v.launchDrive=1.1
  else if(!available||v.brake||v.gear!==1||v.collided)v.launchDrive=0
  else if(v.launchDrive>0)v.launchDrive=Math.max(0,v.launchDrive-dt)
  if(!v.launchDrive&&v.manual&&v.launchGear)v.gear=v.launchGear
  v.launchGear=0
  v.launchHold=v.launchPhase=0
  v.launchReady=false
}

export function clutchRpm(v,p){
  if(p.electric)return 0
  const idle=p.idle+(v.coldStart||0)*Math.min(1450,p.redline*.145)
  const low=Math.max(idle,p.idle*(1+v.throttle*1.5))
  if(v.launchHold){
    const t=Math.min(1,v.launchHold/spoolSeconds)
    // A small cyclic limiter dip shares its phase with the exhaust cuts.
    const dip=t===1?Math.sin(v.launchPhase*Math.PI*2)*94:0
    return idle+((v.launchRpm??p.launchRpm)-idle)*t*(2-t)-dip
  }
  if(v.launchDrive>0){
    const target=v.launchRpm??p.launchRpm
    // Feed in the clutch until wheel RPM catches it. Falling to idle and
    // then flaring again makes even a clean release sound like a stall.
    const rise=1-Math.exp(-Math.max(0,1.1-v.launchDrive)*3)
    return Math.max(low,target+rise*Math.min(550,(p.redline-target)*.16))
  }
  return low
}
