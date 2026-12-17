import { ALL_ROADS } from '../streetData.js'
import { AXES, START, END, EDGE, roadZ, slopeAt, junctionAt, turnAt } from '../avenue/axis.js'
import {
  mintian, EAST, WEST, HALF, medianZ, NORTH, SOUTH, arms, roadSignals, westBlocks,
} from '../geo/CoreStreets/layout.js'
import {dropAt} from './pickup.js'
export {dropAt}

// 场景单位。共享静态分桶，帧内只读命中格，不在驾驶循环中遍历全图。
const cell = x => Math.floor(x / 8)
const key = (i,j) => i * 4096 + j
const empty = []
export function indexSegments() {
  const grid = new Map()
  function add(a,b,data,pad=0) {
    const [x,z]=a, [u,v]=b
    const len=Math.hypot(u-x,v-z)
    if (len<1e-7) return
    const seg={x,z,tx:(u-x)/len,tz:(v-z)/len,len,data}
    const right=cell(Math.max(x,u)+pad), bottom=cell(Math.max(z,v)+pad)
    for (let i=cell(Math.min(x,u)-pad);i<=right;i++) {
      for (let j=cell(Math.min(z,v)-pad);j<=bottom;j++) {
        const id=key(i,j)
        let list=grid.get(id)
        if (!list) grid.set(id,list=[])
        list.push(seg)
      }
    }
  }
  function sweep(x,z,u,v,visit) {
    const right=cell(Math.max(x,u)),bottom=cell(Math.max(z,v))
    for(let i=cell(Math.min(x,u));i<=right;i++) {
      for(let j=cell(Math.min(z,v));j<=bottom;j++) {
        const list=grid.get(key(i,j))
        if(list) for(const seg of list) visit(seg)
      }
    }
  }
  return {add,sweep,at:(x,z)=>grid.get(key(cell(x),cell(z))) || empty}
}

let streets
export function prepareStreets() {
  if (streets) return
  streets=indexSegments()
  for (const r of ALL_ROADS) {
    if (AXES.includes(r.pts)) continue
    for (let i=1;i<r.pts.length;i++) streets.add(r.pts[i-1],r.pts[i],r,r.w/2)
  }
}
export function streetAt(x,z) {
  let best=null, foot=false, ambiguous=false, min=Infinity
  for (const s of streets.at(x,z)) {
    const a=x-s.x,b=z-s.z,t=Math.max(0,Math.min(s.len,a*s.tx+b*s.tz))
    const dist=(a-t*s.tx)**2+(b-t*s.tz)**2
    if (dist>(s.data.w/2)**2) continue
    if (s.data.t==='pedestrian') { foot=true; continue }
    if (best && (best.data!==s.data || best.tx*s.tx+best.tz*s.tz<.8)) ambiguous=true
    if (dist<min) { best=s; min=dist }
  }
  if (!best) return foot ? 'foot' : null
  return !ambiguous && best.data.oneway ? best : 'road'
}

const north=arms(-1), south=arms(1)
const westNorth=westBlocks(-1), westSouth=westBlocks(1)
// 精修铺面覆盖原始路网，避免辅道或旧步行带穿过车道、中央绿带。
export function detailed(x,z) {
  if (x>=START && x<=END && z>=-230 && z<=-45 &&
      z>=roadZ(x,-1)-EDGE-2 && z<=roadZ(x,1)+EDGE+2) return true
  const m=x*5,n=z*5
  if (m<mintian || m>EAST || n<NORTH || n>SOUTH) return false
  return m>=WEST || Math.abs(n-medianZ(m))<=HALF+3.15
}

// 游戏内限速，0 表示没有可信限速。方向只用精修车道或明确标注的单行段。
const unknown={limit:0}
const footway={limit:0,foot:true}
const unmarked={limit:0,road:true}
export function laneAtPoint(x,z) {
  if (x>=START && x<=END && z>=-230 && z<=-45) {
    const a=z-roadZ(x,-1), b=z-roadZ(x,1)
    if (a>=-EDGE-2 && b<=EDGE+2) {
      const dir=Math.abs(a)<Math.abs(b)?-1:1
      if (Math.min(Math.abs(a),Math.abs(b))>EDGE) return unknown
      const slope=slopeAt(x,dir)
      return {limit:60,dir,tx:dir,tz:dir*slope,main:'avenue',
        junction:!!junctionAt(x) || turnAt(x,z)}
    }
  }
  const m=x*5,n=z*5
  if (m>=mintian && m<=EAST && n>=NORTH && n<=SOUTH) {
    const v=n-medianZ(m), dir=Math.sign(v)
    if (v>10 && dropAt(x,z)) return unknown
    if (Math.abs(v)<=HALF) {
      if (Math.abs(v)<1.48) return unknown
      const slope=(medianZ(m+2)-medianZ(m-2))/4
      const junction=roadSignals.some(s=>Math.abs(x-s.x)<=s.half) ||
        (dir<0 && north.some(j=>Math.abs(m-j.x)<=j.half)) ||
        (m<WEST && !(dir<0?westNorth:westSouth).some(r=>m>=r.a && m<=r.b))
      return {limit:40,dir,tx:dir,tz:dir*slope,main:'fuhua',junction}
    }
    if (m>=WEST) {
      for (const j of dir<0?north:south) {
        const offset=m-j.xAt(n)
        if (Math.abs(offset)>j.half) continue
        // 中心三路双向，x 东 z 南，北行取东半幅。
        const d=j.direction || (Math.abs(offset)>.6 ? -Math.sign(offset) : 0)
        return {limit:30,tx:d*(j.xAt(n+1)-j.xAt(n-1))/2,tz:d,
          junction:!d || Math.abs(v)<HALF+3}
      }
      return unknown
    }
  }
  const s=streetAt(x,z)
  if (s==='foot') return footway
  if (!s) return unknown
  return s==='road' ? unmarked : {limit:0,road:true,tx:s.tx,tz:s.tz}
}
