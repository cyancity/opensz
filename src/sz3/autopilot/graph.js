import { createLanes } from './lanes.js'
import { distance, leg, clearLeg, leaveBay } from './route.js'
import { prepareStreets, laneAtPoint } from '../roadRules/network.js'
import { prepareCurbs } from '../roadRules/curbs.js'
import { nearbyBars, crossingFraction } from '../roadRules/streetLights.js'
import { streetColor } from '../avenue/streetApproaches.js'
import { avenue, fuhua } from '../avenue/trafficSignals.js'
import { phaseSeconds, armColor } from '../avenue/signalTiming.js'
import { inSceneBounds } from '../geo/scale.js'

let lanes
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p.z)&&inSceneBounds(p.x,p.z,-4)

export function driveSignal(signal,elapsedSeconds) {
  if(!signal)return null
  if(!Number.isFinite(elapsedSeconds))return 'red'
  const {main,stop,arm}=signal
  if(main==='street')return streetColor(stop,elapsedSeconds)
  const {period,color}=main==='avenue'?avenue:fuhua
  return arm?armColor(phaseSeconds(stop,elapsedSeconds,period),period):color(stop,elapsedSeconds)
}

function startAt(p) {
  const dx=Math.sin(p.heading), dz=Math.cos(p.heading)
  const rule=laneAtPoint(p.x,p.z)
  let best=Infinity, from=null
  for(const l of lanes) {
    const t=l.project(p)
    if(t<l.min || t>l.max)continue
    const forward=l.d*(l.h?dx:dz)
    if(forward<.8)continue
    const side=l.side(p,t)
    if(!Number.isFinite(side) || side<l.inner-.44 || side>l.outer+1.98)continue
    if(rule.main && !rule.junction && (!l.h || l.d!==rule.dir))continue
    const score=Math.abs(side)+4*(1-forward)
    if(score>=best)continue
    const a=l.at(t-.1), b=l.at(t+.1)
    const slope=l.d*(l.h?dz:-dx)/forward-l.d*(l.h?b.z-a.z:a.x-b.x)/.2
    if(!Number.isFinite(slope))continue
    from={l,t,side,slope}
    best=score
  }
  return from
}

// 停靠点留在最外侧车道内，避开路口、站台、停止线和横道。
// 同时保留路口前后两种选择，不能因最近点刚好在身后就强制绕城。
function pullovers(goal) {
  const ends=[]
  for(const l of lanes) {
    const projected=l.project(goal)
    if(projected<l.min-22 || projected>l.max+22)continue
    for(const sign of [-1,1]) {
      let t=Math.min(l.max-.75,Math.max(l.min+.75,projected))
      for(let i=0;i<=l.gaps.length;i++) {
        const gap=l.gaps.find(([u,r])=>Math.abs(t-u)<r)
        if(!gap)break
        t=gap[0]+sign*(gap[1]+.01)
      }
      if(t<l.min+.5 || t>l.max-.5)continue
      const miss=distance(l.at(t,l.outer),goal)
      if(miss<=22)ends.push({l,enter:t,offset:l.outer,miss})
      if(t===projected)break
    }
  }
  return ends
}

// 顶点是已经完成的转向（同一地理路口的不同出口绝不合并）。
// 只在本次候选路径上做连续碰撞检查，遇阻只禁用该有向边再搜索。
function search(start,ends,blocked) {
  const queue=[{at:start,cost:0}]
  const costs=new Map([[start,0]])
  let best=Infinity,finish=null
  while(queue.length) {
    let j=0
    for(let i=1;i<queue.length;i++)if(queue[i].cost<queue[j].cost)j=i
    const node=queue.splice(j,1)[0]
    const {at,cost}=node
    if(cost>=best || costs.get(at)!==cost)continue
    function visit(next) {
      const span=next.enter-at.t
      if(span<.6 || blocked.get(at)?.has(next))return
      const travel=cost+span*18/at.l.limit
      if(!next.turn) {
        const score=travel+next.miss*6
        if(score<best) {
          best=score
          finish={at:next,prev:node}
        }
      } else {
        if(next.id===at.id)return
        const value=travel+(next.reverse?12:5)
        if(value>=(costs.get(next)??Infinity))return
        costs.set(next,value)
        queue.push({at:next,cost:value,prev:node})
      }
    }
    for(const end of ends)if(end.l===at.l)visit(end)
    for(const turn of at.l.turns)visit(turn)
  }
  const path=[]
  while(finish) {
    path.push(finish.at)
    finish=finish.prev
  }
  return path.reverse()
}

// Use the finished path (including bay exits, bends and lane changes).
// Only a directed crossing of the actual white bar carries a route signal.
function insertStreetSignal(points,last,p,length) {
  for(const {data:stop} of nearbyBars(p.x,p.z)) {
    const t=crossingFraction(stop,last.x,last.z,p.x,p.z)
    if(t===null)continue
    const signal={main:'street',stop}
    if(t*length<1e-6)last.signal??=signal
    else {
      const middle={...last,x:last.x+t*(p.x-last.x),z:last.z+t*(p.z-last.z),signal}
      middle.s=last.s+distance(last,middle)*5
      points.push(middle)
    }
    return
  }
}

function assemble(parts) {
  const points=[]
  let s=0
  for(const part of parts)for(const p of part) {
    const last=points.at(-1)
    if(last) {
      const length=distance(last,p)
      if(length<1e-6) {
        if(p.signal)last.signal=p.signal
        last.limit=Math.min(last.limit,p.limit)
        continue
      }
      insertStreetSignal(points,last,p,length)
      const from=points.at(-1)
      s=from.s+(from===last?length:distance(from,p))*5
    }
    points.push({...p,s})
  }
  return {points,distance:s}
}

// 输入和输出位置均为场景单位，heading 与 SzDrive.yaw 相同。只在选点或偏航后调用。
export function planDrive(start,goal,{mode,speed=0}={}) {
  if(!valid(start) || !valid(goal) || !Number.isFinite(start.heading))return null
  if(!lanes) {
    prepareStreets()
    prepareCurbs()
    lanes=createLanes()
  }
  const initial=startAt(start),ends=pullovers(goal)
  if(!initial || !ends.length)return null
  // 已在目的地的停靠车道上，不必为投影到车后的几厘米绕行。
  if(distance(start,goal)<1 && Math.abs(initial.side-initial.l.outer)<.25 &&
    ends.some(e=>e.l===initial.l && Math.abs(e.enter-initial.t)<1)) {
    return {points:[{x:start.x,z:start.z,s:0,limit:initial.l.limit}],distance:0}
  }
  const departure=leaveBay(initial)
  if(!departure)return null
  const {from}=departure
  if(!departure.line)from.speed=speed
  const blocked=new Map(),checked=new Map()
  for(let tries=0;tries<24;tries++) {
    const path=search(from,ends,blocked)
    if(!path.length)return null
    const parts=[]
    for(let i=1;i<path.length;i++) {
      const a=path[i-1],b=path[i]
      let cache=checked.get(a)
      if(!cache)checked.set(a,cache=new Map())
      if(!cache.has(b)) {
        const line=leg(a,b,mode)
        if(!clearLeg(line)) {
          if(!blocked.has(a))blocked.set(a,new Set())
          blocked.get(a).add(b)
          break
        }
        cache.set(b,line)
      }
      parts.push(cache.get(b))
    }
    if(parts.length===path.length-1) {
      if(departure.line)parts.unshift(departure.line)
      return assemble(parts)
    }
  }
  return null
}
