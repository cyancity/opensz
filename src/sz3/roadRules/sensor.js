import { avenue, fuhua, signalArms } from '../avenue/trafficSignals.js'
import { stopLine } from '../avenue/signalTiming.js'
import { crossCurb, prepareCurbs } from './curbs.js'
import { laneAtPoint, prepareStreets } from './network.js'
import { judgeStreetLights } from './streetLights.js'
import { againstLane, hasTravel } from './motion.js'
import { inSceneBounds } from '../geo/scale.js'

const lights={avenue,fuhua}
const alignment=(lane,yaw)=>(lane.tx*Math.sin(yaw)+lane.tz*Math.cos(yaw))/Math.hypot(lane.tx,lane.tz)

function branchSignals(result,s,time,continuous,dt,last) {
  const {x,z,prevX,prevZ,yaw}=s
  const forward=Math.cos(yaw)
  for(const arm of signalArms) {
    if(arm.dir*forward<.75 || Math.abs(x-arm.x)>arm.length+12) continue
    const d=arm.distance(x,z)
    if(d>=0 && d<=16 && arm.contains(x,z) && d*5<result.signalDistanceM) {
      result.signalDistanceM=d*5
      result.redAhead=arm.color(time)==='red'
    }
    if(!continuous || d>=0 || arm===last || (z-prevZ)*arm.dir<=Math.abs(x-prevX)*.75) continue
    const before=arm.distance(prevX,prevZ)
    if(before<0) continue
    const t=before/(before-d)
    if(!arm.contains(prevX+t*(x-prevX),prevZ+t*(z-prevZ))) continue
    const when=time-(1-t)*dt
    if(when>=0 && arm.color(when)==='red') {
      result.events.push('red')
      return arm
    }
  }
  return last
}

// now 必须是渲染信号灯所用的 clock.elapsedTime * 1000。无时钟不推测相位。
function signals(result,s,lane,previous,dt,last) {
  const {now,yaw,speed,x,z,prevX,prevZ}=s
  if (!Number.isFinite(now) || now<0 || speed<0) return last
  const time=now/1000
  if(Math.abs(Math.cos(yaw))>=.75) return branchSignals(result,s,time,!!previous,dt,last)
  if (lane.main && alignment(lane,yaw)>.65) {
    const {stops,color}=lights[lane.main]
    for (const stop of stops) {
      const line=stopLine(stop,lane.dir)
      const distance=(line-x)*lane.dir*5
      if (distance>=0 && distance<result.signalDistanceM) {
        result.signalDistanceM=Math.max(0,distance)
        result.redAhead=color(stop,time)==='red'
      }
    }
  }
  if (!previous?.main || alignment(previous,yaw)<=.65) return last
  const {dir,main}=previous, {stops,color}=lights[main]
  const travel=(x-prevX)*dir
  if (travel<=0 || travel<Math.abs(z-prevZ)*.75) return last
  for (const stop of stops) {
    const line=stopLine(stop,dir)
    const toLine=(line-prevX)*dir
    if (toLine<0 || toLine>=travel) continue
    const t=toLine/travel
    const at=laneAtPoint(line,prevZ+t*(z-prevZ))
    if (at.main!==main || at.dir!==dir) continue
    const when=time-(1-t)*dt
    if (when>=0 && last!==stop && color(stop,when)==='red') {
      result.events.push('red')
      return stop
    }
  }
  return last
}

const blank=()=>({events:[],barrier:null,limitKmh:0,redAhead:false,signalDistanceM:Infinity})
const onRoad=lane=>lane?.road || lane?.limit>0

// 每个受控车辆单独持有实例。换车、传送或读档时 reset；日历和处罚由上层处理。
export function makeRoadJudge() {
  prepareStreets()
  prepareCurbs()
  let lastLight,lastCurb,wrongSeconds,held
  function reset() {
    lastLight=null
    lastCurb=null
    wrongSeconds=0
    held={speeding:0,wrongWay:0,sidewalk:0,drift:0}
  }
  reset()
  function step(s) {
    const result=blank()
    const {x,z,prevX,prevZ,speed}=s
    if (!inSceneBounds(x,z)) { reset(); return result }
    const dt=Number.isFinite(s.dt) ? Math.max(0,s.dt) : 0
    const dx=x-prevX,dz=z-prevZ
    // 60 m 以上的离散跳变按重新定位处理，避免扫过无关街区。
    const continuous=dx*dx+dz*dz<=144
    if (!continuous) reset()
    // 机动车越过低路缘只产生事件。仅实体阻挡会改变道路和信号灯的采样终点。
    const hit=continuous && crossCurb(s)
    const barrier=hit?.barrier ?? null
    const motion=barrier ? {...s,x:barrier.x,z:barrier.z} : s
    const moving=continuous && hasTravel(motion,dt)
    const previous=moving ? laneAtPoint(prevX,prevZ) : null
    const current=laneAtPoint(motion.x,motion.z)
    result.limitKmh=current.limit
    result.barrier=barrier
    function event(name,active) {
      if (active) {
        if (!held[name]) result.events.push(name)
        held[name]=.6
      } else held[name]=Math.max(0,held[name]-dt)
    }
    const velocity=Math.abs(speed)
    const opposite=moving && againstLane(motion,current,dt)
    wrongSeconds=opposite ? wrongSeconds+dt : 0
    event('wrongWay',wrongSeconds>=.75-1e-9)
    event('speeding',current.limit>0 && velocity*3.6>current.limit*1.2+1e-8)
    if (lastCurb && (x-lastCurb.x)**2+(z-lastCurb.z)**2>.5**2) lastCurb=null
    if (barrier) lastCurb={x:barrier.x,z:barrier.z}
    // 站台可把本步位移完全抵消。用接触前的行驶判定排除静止纠偏。
    const entering=hit ? hasTravel(s,dt) : current.foot && onRoad(previous)
    // 精修步道可能没有 foot 标记。离开接触点并回到车道 0.6 秒后才允许再次提醒。
    if (entering || (!lastCurb && onRoad(current))) event('sidewalk',entering)
    event('drift',s.drift && s.nearPeople && velocity>=10)

    if (lastLight && (lastLight.distance
      ? Math.abs(lastLight.distance(x,z))>1 || !lastLight.contains(x,z)
      : Math.abs(x-lastLight.x)>lastLight.half+1)) lastLight=null
    // 静止时仍查询前灯，只允许有效位移扫过停止线。
    lastLight=signals(result,motion,current,previous,dt,lastLight)
    if(!result.events.includes('red'))lastLight=judgeStreetLights(result,motion,moving,dt,lastLight)
    return result
  }
  return {step,reset}
}
