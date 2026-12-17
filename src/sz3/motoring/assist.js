import {steering,touchRevision,takeAssistIntent} from '../touch/input.js'
import {getPedestrians,personRadius} from '../avatar/crowdMotion.js'
import {LIMP_KMH} from '../carCondition.js'
import {createTrafficProbe,trafficGap} from './assistTraffic.js'

// The touch layer controls one local vehicle. Neither the input flags nor NPC
// records belong to the vehicle and neither is changed by this controller.
let owner=null,held=false,revision=touchRevision
const clamp=n=>Math.max(-1,Math.min(1,n))
const comfortable=3.2
const response=.26
const unit=5

function clearOwner(){
  if(owner&&owner.vehicle.controls===owner.output)owner.vehicle.controls=null
  owner=null
}

function disarm(state){
  if(!state.started)return
  state.started=false
  state.people.clear()
  state.age=Infinity
  state.traffic=null
}

// The crowd exposes immutable snapshots in street coordinates. Sample at 12 Hz
// and extrapolate only between samples. A recycled slot is a new pedestrian.
function samplePeople(state,dt){
  state.age+=dt
  if(state.age<1/12)return
  const elapsed=state.age
  state.age=0
  const frame=++state.sample
  for(const p of getPedestrians()){
    if(!Number.isFinite(p.x+p.z))continue
    const x=unit*p.x,z=unit*p.z
    let a=state.people.get(p.id)
    if(!a){a={};state.people.set(p.id,a)}
    const same=a.frame===frame-1&&p.generation===a.generation&&p.status==='walking'
    const vx=same?(x-a.x)/elapsed:0,vz=same?(z-a.z)/elapsed:0
    const walking=vx*vx+vz*vz<3.5**2
    a.vx=walking?vx:0
    a.vz=walking?vz:0
    a.x=x;a.z=z;a.y=p.y
    a.generation=p.generation;a.frame=frame
  }
  for(const [id,p] of state.people)if(p.frame!==frame)state.people.delete(id)
}

// Return bumper clearance in metres, reserving space for an approaching
// pedestrian. Ignore the other pavement, people behind us and upper decks.
function pedestrianGap(v,state,nose,speed){
  if(!state.people.size)return Infinity
  const sn=Math.sin(v.yaw),cs=Math.cos(v.yaw)
  const width=(v.kind==='moto' ? .475 : 1.025)+personRadius*unit+.20
  const ahead=Math.max(12,speed*response+speed*speed/(2*comfortable)+nose+5)
  const curve=speed>2?clamp((v.yawRate||0)/speed):0
  let best=Infinity
  for(const p of state.people.values()){
    if(Math.abs(p.y-v.groundY)>.45)continue
    const dx=p.x+p.vx*state.age-v.x,dz=p.z+p.vz*state.age-v.z
    const f=dx*sn+dz*cs
    if(f<=0||f>ahead)continue
    const side=dx*cs-dz*sn
    const forwardSpeed=p.vx*sn+p.vz*cs
    // Predict until the rear bumper clears the crossing, not just the nose.
    const reach=Math.min(2.4,response+(f+nose)/Math.max(2,speed-forwardSpeed))
    const later=side+(p.vx*cs-p.vz*sn)*reach
    const bend=clamp(curve*f)*f*.5
    const crosses=(side-bend)*(later-bend)<=0
    if(!crosses&&Math.min(Math.abs(side),Math.abs(side-bend),Math.abs(later-bend))>width)continue
    best=Math.min(best,f+Math.min(0,forwardSpeed*reach)-nose-1.4-personRadius*unit)
  }
  return best
}

function stop(input,amount=1){
  input.throttle=0
  input.brake=Math.min(1,amount)
  input.hold=true // keep the service brake from selecting reverse at zero
  return input
}

function cruise(input,v,judge,state,dt){
  const speed=v.speed
  const nose=(v.spec?.length||4.8)/2
  const braking=v.spec?.stopAccel||9
  const limit=judge?.limitKmh
  const known=Number.isFinite(limit)&&limit>0
  // In a parking bay or on an unclassified road, hold a direction to inch
  // out. Never infer the main-road limit from a previous lane.
  if(!known&&!held){disarm(state);return stop(input,.42)}
  if(speed<0)return stop(input)
  samplePeople(state,dt)
  const signal=judge?.redAhead?(Number.isFinite(judge.signalDistanceM)?judge.signalDistanceM-nose-.9:0):Infinity
  const range=Math.max(14,speed*response+speed*speed/(2*comfortable)+nose+6)
  const vehicles=trafficGap(state.traffic??=createTrafficProbe(),v,dt,range)
  const person=pedestrianGap(v,state,nose,speed)
  const gap=Math.min(signal,person,vehicles)
  if(gap<=.14||(gap<.8&&speed<.35)){
    state.wait=gap===person?'礼让':gap===signal?'等灯':'等车'
    return stop(input)
  }
  const cap=Math.min(known?limit:5,v.condition<=30?LIMP_KMH:Infinity)/3.6
  // Solve d = speed * reaction + speed² / (2 * deceleration). Stronger
  // braking is available for an unexpectedly close light or crossing.
  const a=Math.min(comfortable,braking)
  const safe=Math.sqrt((a*response)**2+2*a*gap)-a*response
  if(speed>=safe){
    const required=speed*speed/(2*gap)
    return stop(input,Math.max(.08,required/braking))
  }
  // Settle below the hard stop envelope behind a moving car. Riding exactly
  // on that limit would alternate throttle and strong braking every frame.
  const reserve=gap===vehicles?Math.min(1.8,state.traffic.followSpeed*.2,safe*.24):0
  const target=Math.min(cap,safe-reserve)
  if(speed>target)return stop(input,Math.min(.72,(speed-target)*1.5/braking))
  const pull=v.spec?.traction||6
  input.throttle=Math.min(1,Math.min(3.4,(target-speed)*1.5)/pull)
  input.brake=0
  return input
}

// Call before stepVehicle with the last road sensor result. A null vehicle
// explicitly ends the session, including when physics is skipped by a panel.
export function updateAssist(v,dt,judgeResult,drivingKeys){
  if(revision!==touchRevision){
    revision=touchRevision
    clearOwner()
    held=false
  }
  const analog=steering.active&&Number.isFinite(steering.axis)
  const axis=analog?clamp(steering.axis):0
  const intent=takeAssistIntent()
  const down=Math.abs(axis)>.02,pressed=(down&&!held)||(!analog&&intent==='start')
  held=down
  if(!v||v.paused||v.driving===false||v.condition===0||!(dt>0)||!Number.isFinite(dt)||globalThis.document?.hidden){
    clearOwner()
    return null
  }
  if(owner?.vehicle!==v)clearOwner()
  // The map pilot owns this frame until an explicit takeover. Its arrival
  // must not reactivate an earlier one-hand cruise command.
  if(steering.assist&&v.autoDriving){
    clearOwner()
    held=false
    return null
  }
  if(!steering.assist&&!analog){
    clearOwner()
    return null
  }
  owner??={vehicle:v,output:{},started:false,people:new Map(),sample:0,age:Infinity}
  // The directional pads also emit A/D as a keyboard fallback. Discount only
  // the matching edge, so a keyboard can override a centred or tilted phone.
  const keys=drivingKeys
  const left=keys?.left&&axis>=-.02,right=keys?.right&&axis<=.02
  const keyboard=left||right
  const input=owner.output
  input.steer=analog?(-axis||0):undefined // positive yaw turns left
  if(analog&&keyboard)input.steer=Number(!!left)-Number(!!right)
  input.throttle=input.brake=input.hold=undefined
  v.controls=input
  if(!steering.assist){
    disarm(owner)
    return input
  }
  owner.wait=''
  owner.limit=judgeResult?.limitKmh
  owner.pedal=!!keys?.brake
  if(keyboard||keys?.handbrake||keys?.throttle||keys?.brake||intent==='stop'){
    disarm(owner)
    if(keys?.brake||intent==='stop')return stop(input)
    return input
  }
  if(judgeResult?.barrier||v.collided||v.pendingImpact>0)disarm(owner)
  else if(pressed)owner.started=owner.hasStarted=true
  if(!owner.started)return stop(input,.45)
  return cruise(input,v,judgeResult,owner,dt)
}

// The instrument reads the active controller, never a stale vehicle or a
// saved label. Neither a panel, an exit brake nor the map pilot owns this cue.
export function assistHint(v){
  if(!v||!steering.assist||revision!==touchRevision||owner?.vehicle!==v||v.controls!==owner.output||
    v.paused||!v.driving||v.autoDriving||v.condition===0||v.handbrake||v.drifting)return ''
  const stopped=Math.abs(v.speed)<.14
  if(owner.pedal)return stopped?'松刹再点方向':'手动刹车'
  if(!(owner.limit>0&&Number.isFinite(owner.limit)))return '按住方向慢行'
  if(!owner.started)return stopped?(owner.hasStarted?'点方向继续':'点方向起步'):'辅助暂停'
  if(stopped&&owner.wait)return owner.wait+'·自动续行'
  return '辅助中'
}
