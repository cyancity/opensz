// Ordinary streets are drawn from projected OSM centre lines. A projected
// intersection alone is not evidence of a level crossing or a real signal.
// Keep the local game's phases only on approaches with a shared ground node,
// a matching road at the line and a physical light facing that direction.
import osm from '../../sz/futian-osm.json' with {type:'json'}
import {isMajor,S} from '../streetData.js'
import {SHENNAN_PERIOD, phaseSeconds, mainColor, armColor, walkColor} from './signalTiming.js'

export const STREET_PERIOD = SHENNAN_PERIOD

// Temporary construction index. Keep way tags here instead of guessing
// one-way/bridge metadata from the rendered width or the order of vertices.
export function indexWays() {
  const names = new Map()
  for (const r of osm.roads) {
    if (!isMajor(r) || r.tunnel || r.layer < 0) continue
    const name = r.n || ''
    if (!names.has(name)) names.set(name,[])
    const list = names.get(name)
    for (let k = 1; k < r.p.length; k++) {
      const [x,z] = r.p[k-1], [u,v] = r.p[k]
      const length = Math.hypot(u-x,v-z)
      if (length < .01) continue
      list.push({x:x*S,z:z*S,u:u*S,v:v*S,tx:(u-x)/length,tz:(v-z)/length,r})
    }
  }
  return names
}

function near(ways,name,yaw,s) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw)
  const radius = 6 + (s.wA+s.wB)/Math.abs(Math.sin(s.yawA-s.yawB))
  return (ways.get(name)||[]).filter(a =>
    Math.abs(a.tx*dx+a.tz*dz) > .84 &&
    Math.min(a.x,a.u) <= s.x+radius && Math.max(a.x,a.u) >= s.x-radius &&
    Math.min(a.z,a.v) <= s.z+radius && Math.max(a.z,a.v) >= s.z-radius)
}

const raised = r => !!r.bridge || r.layer > 0 || r.t === 'motorway'
const atNode = (s,x,z) => Math.abs((x-s.x)*Math.cos(s.yawA)-(z-s.z)*Math.sin(s.yawA)) <= s.wA/2+.25 &&
  Math.abs((x-s.x)*Math.cos(s.yawB)-(z-s.z)*Math.sin(s.yawB)) <= s.wB/2+.25

export function groundJunction(ways,s) {
  const A = near(ways,s.nameA,s.yawA,s), B = near(ways,s.nameB,s.yawB,s)
  let shared = false
  const nodes = new Map()
  for (const a of A) {
    if (raised(a.r)) continue
    if (atNode(s,a.x,a.z)) nodes.set(a.x+','+a.z,a.r)
    if (atNode(s,a.u,a.v)) nodes.set(a.u+','+a.v,a.r)
  }
  for (const b of B) {
    if (raised(b.r)) continue
    const p = nodes.get(b.x+','+b.z), q = nodes.get(b.u+','+b.v)
    if ((p && p!==b.r) || (q && q!==b.r)) { shared = true; break }
  }
  const elevated = /立交/.test(s.nameA+s.nameB) || !shared &&
    A.concat(B).some(a=>raised(a.r)||a.r.t==='trunk')
  return {A,B,shared,elevated}
}

// 预筛路口以约 30 米去重，同名双幅路的另外三处交点可能因此缺失。
// 只有两条具名路恰有四个共用的地面节点且构成两对平行轴，才扩展截面。
// 这里修正绘制宽度，不从道路名称、节点顺序或车道宽度猜测单行许可。
export function measuredArms(s,{A,B,shared}) {
  if(!shared || !s.nameA || !s.nameB || s.nameA===s.nameB) return null
  function ends(list) {
    const result=new Map()
    for(const q of list){
      if(raised(q.r)) continue
      const width=q.r.w*S
      for(const [x,z] of [[q.x,q.z],[q.u,q.v]]) {
        const key=x+','+z
        if(!result.has(key) || result.get(key).width<width) result.set(key,{x,z,width})
      }
    }
    return result
  }
  const a=ends(A),b=ends(B),pts=[]
  const offset=(yaw,x,z)=>(z-s.z)*Math.sin(yaw)-(x-s.x)*Math.cos(yaw)
  for(const [key,{x,z,width}] of a){
    const other=b.get(key)
    if(!other) continue
    const u=offset(s.yawA,x,z),v=offset(s.yawB,x,z)
    if(Math.abs(u)<=s.wA/2+3 && Math.abs(v)<=s.wB/2+3) pts.push({u,v,a:width,b:other.width})
  }
  if(pts.length!==4) return null
  function span(field,size,original) {
    const values=pts.map(p=>p[field])
    const lo=Math.min(...values),hi=Math.max(...values)
    if(hi-lo<.9 || hi-lo>4.2 || values.some(v=>Math.min(v-lo,hi-v)>.25)) return null
    const left=Math.min(...pts.map(p=>p[field]-p[size]/2))
    const right=Math.max(...pts.map(p=>p[field]+p[size]/2))
    const expand=right-left>original+1
    return {split:(lo+hi)/2,offset:expand?(left+right)/2:0,width:expand?right-left:original}
  }
  const u=span('u','a',s.wA),v=span('v','b',s.wB)
  if(!u || !v || (u.width===s.wA&&v.width===s.wB)) return null
  const corners=new Set(pts.map(p=>(p.u>u.split?1:0)+(p.v>v.split?2:0)))
  if(corners.size!==4) return null
  return {a:u.offset,b:v.offset,wA:u.width,wB:v.width}
}

export function streetColor(stop,time) {
  const phase = phaseSeconds(stop,time,STREET_PERIOD)
  return stop.primary ? mainColor(phase) : armColor(phase,STREET_PERIOD)
}
export function streetWalk(stop,time) {
  const phase = phaseSeconds(stop,time,STREET_PERIOD)
  return stop.primary ? walkColor(phase,STREET_PERIOD) : phase>=1 && phase<23 ? 'green' : 'red'
}

// Keep helper functions off the enumerable route data. A copied route
// can be inspected by a bot and still evaluated by driveSignal.
class StreetBar {
  distance(x,z) {return (this.x-x)*this.fx+(this.z-z)*this.fz}
  contains(x,z) {return Math.abs((z-this.z)*this.fx-(x-this.x)*this.fz)<=this.length/2+1e-8}
  color(time) {return streetColor(this,time)}
}

// The centre of each half-width white bar is on the driver's right. Use
// the same line normal and finite width for navigation and road judgements.
export function incomingBar(leg,segments,margin=0) {
  const {x,z,dx,dz,sign,w,index,axis} = leg
  const fx = -dx*sign, fz = -dz*sign
  const u = x - fx*.87, v = z - fz*.87
  const sections = []
  let left = Infinity, right = -Infinity
  for (const a of segments) {
    const dot = a.tx*fx + a.tz*fz
    if (raised(a.r)) continue
    const p = (a.x-u)*fx+(a.z-v)*fz, q = (a.u-u)*fx+(a.v-v)*fz
    if (Math.min(p,q) > .02 || Math.max(p,q) < -.02) continue
    const t = -p/dot
    const center = (a.z+t*a.tz-v)*fx-(a.x+t*a.tx-u)*fz
    const half = a.r.w*S*.5 / Math.abs(dot)
    if (Math.abs(center) > w/2+.15) continue
    left = Math.min(left,center)
    right = Math.max(right,center)
    sections.push({center,half,one:a.r.oneway,dot})
  }
  // A 30 m deduplication cell can merge a crossing on one carriageway
  // before joinCrossings sees the opposite axis (e.g. Yitian / Fuhua).
  // Recover the median between measured centrelines at the white bar.
  let start = Infinity, end = -Infinity
  const paired = right-left > .55
  const median = (left+right)/2
  for (const {center,half,one,dot} of sections) {
    if (one && dot < 0) continue
    // 窄幅单行路两侧有真实空隙，给略有夹角的白条内角留足沥青余量。
    const low = paired ? Math.max(median+.07, center-half+margin) : center+(one ? -.92 : .04)*half
    const high = center+.94*half
    if (high-low < .4) continue
    start = Math.min(start,low)
    end = Math.max(end,high)
  }
  if (!(end-start >= .4)) return null
  const offset = (start+end)/2, length = end-start
  const cx = u-fz*offset, cz = v+fx*offset
  return Object.assign(new StreetBar(),{index,axis,primary:axis==='A',offset:index*7%STREET_PERIOD,
    x:cx,z:cz,fx,fz,length,yaw:leg.yaw+Math.PI/2})
}
