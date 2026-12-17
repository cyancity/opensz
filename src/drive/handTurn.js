import {feel} from './feel.js'
import {rearDemand} from './slideAxle.js'

// Select one integrator per step. Keep the vehicle's velocity, wheel
// angle and yaw momentum intact when switching between them.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
function ramp(x,a,b){
  const t=clamp((x-a)/(b-a),0,1)
  return t*t*(3-2*t)
}

export function resetHandTurn(v){
  if(v.axle){
    v.axle.active=v.axle.broken=false
    v.axle.spin=v.axle.slip=0
  }
  v.powerSlide=v.pivot=v.turnSweep=v.driveSlip=v.spinExtra=0
  v.turnEntry=null
  v.pedalTail=0
  v.overload=v.rearDemand=0
}

export function lowGear(v){
  return v.spec.drive==='rwd'&&v.manual&&(v.gear===1||v.gear===2)
}

// The handbrake pivot belongs to the parking-brake model. Powered
// oversteer has a separate axle solver and no pivot or yaw target.
export function sampleHandTurn(v,dt,input){
  const hand=v.handbrake
  if(!v.driving||v.kind!=='car'||v.hold||v.autoDriving||v.limp||
    v.condition<=30||v.speed<0||v.brake>0||v.incident||v.launchHold||v.launchDrive||
    v.collided||v.kerb||v.paddlesBlocked){
    if(v.powerSlide||v.pivot||v.axle.active||v.overload)resetHandTurn(v)
    return false
  }
  if(hand){
    if(v.turnEntry==null)v.turnEntry=v.speed
  }else{
    v.turnEntry=null
    v.turnSweep=0
  }
  const steer=Math.abs(input)
  const entry=v.turnEntry??v.speed
  const delay=.2+.58*(1-ramp(entry,12,15))+.46*ramp(entry,24,33)
  v.pivot=hand?ramp(steer,.32,.9)*ramp(v.handTime+dt*.5,delay,delay+.26):0
  if(v.spec.drive!=='rwd')return false
  const low=lowGear(v)
  const burn=hand&&entry<=13.5&&(!v.manual||low)&&v.throttle>.32&&(steer>.34||v.axle.active)
  if(hand&&!burn){
    v.overload=0
    if(v.axle.active||v.powerSlide)resetHandTurn(v)
    return false
  }
  if(v.axle.active)return true
  const p=v.spec
  // 先按当前轴荷算摩擦圆。连续大舵量用来区分入弯和短按变道。
  const normal=clamp(v.axle.rear+v.lastAccel*p.transfer,.36,.78)
  const demand=rearDemand(v,normal,steer)
  const kick=v.kick>0&&v.throttle>.12&&v.speed>3&&steer>.25
  // Distinguish a deliberate loaded corner from a lane change. Never
  // carry time from one direction across a correction or a gear cut.
  const turn=(low||!v.manual&&v.gear<=2)&&!v.shiftLeft&&v.speed>4&&
    steer>.3&&input*v.steer>0&&input*v.yawRate>0
  // Repeated throttle taps can build slip under sustained manual lock.
  // Lifting the steering hand or changing direction cancels the attempt.
  if(turn&&v.throttle>(low?.4:.8)&&demand>1)v.overload+=dt
  else v.overload=turn&&low?Math.max(0,v.overload-.5*dt):0
  return burn||kick||v.overload+1e-8>=(low?.15:feel.slide.entry)
}

export function bodyRoll(v){
  const base=clamp(v.speed*v.yawRate*.0027,-.035,.035)
  if(!v.drifting)return base
  const load=clamp(v.yawRate*v.speed/12,-1,1)
  const slip=clamp(v.driftAngle/.56,-1,1)
  return clamp(base+.026*load+.018*slip,-.062,.062)
}
