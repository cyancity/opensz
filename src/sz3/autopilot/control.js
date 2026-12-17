// The trip is transient. No coordinates are written into the save and the
// controller cannot modify rewards, traffic, or the player's active quest.
import {isManualPress} from '../../drive/input.js'
import {modeName} from './speed.js'

const braking=Object.freeze({steer:0,throttle:0,brake:1,hold:true,handbrake:false})
const labels={
  arrived:'已到目的地附近 · 车道临停，请留意来车',
  lost:'前方没有安全通路，已停车 · 请手动接管',
  hit:'检测到碰撞风险，已停车 · 请手动接管',
  driver:'已切换为手动驾驶',paddle:'已接管 · 手动换挡',
  expired:'碰面标记已清除，已停车 · 请手动接管',
}
const hasInput=k=>k.left||k.right||k.brake||k.throttle||k.handbrake

// The controller's red phase covers both yellow and red signals. Describe
// what the car is doing, leaving the underlying phase intact for telemetry.
function cueFor(out,speed){
  if(out.status==='red'){
    if(out.controls.throttle>0)return '驶近路口'
    return speed>.25?'灯前减速':'等信号'
  }
  if(out.status==='yield'){
    if(out.following&&speed>1)return '跟车中'
    return speed>4?'避让中':'礼让中'
  }
  if(out.status==='hit')return '紧急制动'
  if(out.status==='expired')return '碰面点失效 · 停车中'
  if(out.status==='lost')return '停车中'
  return ''
}

export function createPilot({plan,follow,sense,notify,host,blocked,mode,onModeChange}){
  let current=null,status=null
  let drivingMode=modeName(mode)
  function setMode(next){
    if(drivingMode===modeName(next))return drivingMode
    drivingMode=modeName(next)
    current?.action?.setMode?.(drivingMode)
    onModeChange?.(drivingMode)
    if(status)publish({...status})
    return drivingMode
  }
  const listeners=new Set()
  const listen=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
  function publish(next){
    if(next===status)return
    status=next
    for(const listener of listeners)listener()
  }
  function finish(reason){
    if(!current)return
    const {car,input}=current
    current=null
    host?.removeEventListener('keydown',key,{capture:true})
    host?.removeEventListener('pagehide',leave)
    car.autoDriving=false
    car.onManualTakeover=null
    car.autoBrake=null
    car.turnLamp=0
    if(car.controls===input)car.controls=null
    publish(null)
    if(labels[reason])notify(labels[reason])
  }
  function leave(){finish('leave')}
  function key(e){
    if(current&&isManualPress(e,current.car))finish(e.code==='KeyF'?'exit':'driver')
  }
  function start(car,state,target){
    if(!car||car.kind!=='car'||!target?.pos)return '请先驾驶汽车，再选择地点'
    if(target.scope==='companion'&&state.pin!==target)return '碰面标记已失效，请重新标记'
    if(blocked(state))return '当前无法自动驾驶，请稍后再试'
    if(!(car.condition>30))return '请先检修车辆'
    if(car.incident||car.drifting||car.speed<-.05||!Number.isFinite(car.speed))return '请先减速停稳再开启'
    if(car.speed>80/3.6)return '请减速到 80 km/h 以内再开启'
    const [x,z]=target.raw||target.pos
    const route=plan({x:car.x/5,z:car.z/5,heading:car.yaw},{x,z},{mode:drivingMode,speed:car.speed})
    if(!route?.points?.length)return '暂无可用路线，请在主路上顺向行驶，再选附近路边'
    if(route.distance<5)return '距离很近，已经到附近了'
    finish('replace')
    const action=follow(route,{mode:drivingMode})
    current={car,action,route,target,input:null,next:0}
    car.autoDriving=true
    car.turnLamp=0
    car.brakeTap=0
    car.onManualTakeover=reason=>{
      if(car===current?.car)finish(reason==='paddle'?'paddle':'driver')
    }
    // A dynamic incursion must bring the trip to a halt, even between physics substeps.
    car.autoBrake=()=>{
      if(car!==current?.car)return
      current.hazard=true
      current.input=car.controls=braking
    }
    host?.addEventListener('keydown',key,true)
    host?.addEventListener('pagehide',leave)
    publish({status:'driving',remaining:Math.ceil(route.distance),turn:0,cue:''})
    return ''
  }
  function tick(car,dt,seconds,state,keys,steering){
    const trip=current
    if(!trip)return
    if(car!==trip.car||blocked(state)||car.condition<=0)return finish('leave')
    if(trip.target?.scope==='companion'&&state.pin!==trip.target){
      // Drop the route and its closure immediately, even in a paused frame.
      // Keep only a stop request until a standstill or manual takeover.
      trip.target=trip.route=trip.action=null
      trip.expired=true
      trip.input=car.controls=braking
      car.turnLamp=0
    }
    if(car.paused||!car.driving)return
    if(hasInput(keys)||steering.active&&Math.abs(steering.axis)>.02)return finish('driver')
    const out=trip.expired?{controls:braking,turn:0,status:'expired',remaining:0}:
      trip.hazard?{controls:braking,turn:0,status:'hit',remaining:status.remaining}:
      trip.action.step(car,dt,seconds,sense)
    trip.input=car.controls=out.controls
    car.turnLamp=out.turn
    if(['arrived','lost','hit','expired'].includes(out.status)&&Math.abs(car.speed)<.035){
      car.vx=car.vz=car.speed=car.yawRate=car.throttle=car.brake=0
      return finish(out.status)
    }
    if(seconds<trip.next&&out.status===status.status&&out.turn===status.turn)return
    trip.next=seconds+.18
    const remaining=Math.ceil(out.remaining),cue=cueFor(out,car.speed)
    if(status.status!==out.status||status.turn!==out.turn||remaining!==status.remaining||cue!==status.cue)
      publish({status:out.status,remaining,turn:out.turn,cue})
  }
  return {start,tick,listen,leave,setMode,getMode:()=>drivingMode,takeover:()=>finish('driver'),snapshot:()=>status,
    path:()=>current?.route?.points,owner:()=>current?.car}
}
