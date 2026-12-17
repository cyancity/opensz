// 深南大道 · 福田段。沿用项目的 OSM 双线，不把市民广场两侧的弯道拉成直线。
// x 东 z 南，单位 5m。两幅按各四车道处理，西端缺失的东行线由对向偏移补齐。
import osm from '../../sz/futian-osm.json' with { type: 'json' }
import { buildTurns } from './turns.js'
import { SHENNAN_PERIOD, phaseSeconds, mainColor } from './signalTiming.js'

export const START = -1024, END = 197
export const LANE = .72, EDGE = 1.6, ROAD_Y = .096, WALK_Y = .125
export const MEDIAN_Y = ROAD_Y+.002, CURB_RETURN = .9
export const mainShennan = r => r.n === '深南大道' && r.t === 'primary' && r.w === 28
const east = [], west = []
for (const road of osm.roads.filter(mainShennan)) {
  const line = road.p[0][0] < road.p.at(-1)[0] ? east : west
  for (const [x,z] of road.p) line.push([x/5,z/5])
}
for (const line of [east,west]) {
  line.sort((a,b) => a[0]-b[0])
  for (let i=line.length-1;i>0;i--) if (line[i][0]-line[i-1][0] < .12) line.splice(i,1)
  // 香蜜湖西行线两段数据在不到 10m 内接成了折角，车辆朝向会突然左右抖动。
  // 只消除这类原本近似共线的短接缝，保留广场等处的真实长弯。
  for (let i=line.length-2; i>0; i--) {
    const [a,b]=line[i-1], [x,z]=line[i], [u,v]=line[i+1]
    if(u-a>=2 || Math.abs((z-b)/(x-a)-(v-z)/(u-x))<.25) continue
    if(Math.abs(z-b-(v-b)*(x-a)/(u-a))<.2) line.splice(i,1)
  }
}
for (const [x,z] of west) if (x < -868) east.unshift([x,z+7.06])
east.sort((a,b)=>a[0]-b[0])
// Keep the Xiangmi stop, both collision bases and bus pull-in points together.
// The west end of the northbound shelter needs clearance from the bridge at x=-692.
export const SHELTERS=[[-937,'竹子林'],[-687.25,'深南香蜜立交'],[-490,'香蜜湖'],[-133,'投资大厦'],[-99,'福田站'],[44,'市民广场'],[133,'岗厦北']]
export const AXES = [west,east]

export function roadZ(x, direction) {
  const a = direction > 0 ? east : west
  let lo=0, hi=a.length-1
  while (hi-lo>1) {
    const m=(hi+lo)>>1
    if (a[m][0] > x) hi=m
    else lo=m
  }
  return a[lo][1]+(x-a[lo][0])*(a[hi][1]-a[lo][1])/(a[hi][0]-a[lo][0])
}
export const slopeAt = (x,d) => (roadZ(x+.6,d)-roadZ(x-.6,d))/1.2
export function laneAt(x,direction,lane,out={}) {
  const slope = slopeAt(x,direction)
  out.x=x
  out.z=roadZ(x,direction) + direction * (lane-1.5) * LANE * Math.hypot(1,slope)
  out.yaw=Math.atan2(direction,direction*slope)
  return out
}
// 双线交点取实测中心；农林路、香梅路在北侧接入。配时仍按压缩平面路口处理。
// half 对应来车侧停止线到路口中心的距离，northOnly 标明没有南向出口。
export const STOPS = [
  [-841.70,4.1,'农林路','Nonglin Rd',true],[-644.92,6.8,'香蜜湖路','Xiangmihu Rd'],
  [-391.34,5.8,'香梅路','Xiangmei Rd',true],[-213.17,5.8,'新洲路','Xinzhou Rd'],
  [-73.90,5.5,'益田路','Yitian Rd'],[66.26,5.6,'金田路','Jintian Rd'],[166.21,6.1,'彩田路','Caitian Rd'],
].map(([x,half,name,en,northOnly=false],i)=>({x,half,name,en,northOnly,offset:(i*7+5)%42}))
export const hasArm = (stop,d) => d<0 || !stop.northOnly
export const phaseAt = (stop,time) => phaseSeconds(stop,time,SHENNAN_PERIOD)
export function signalAt(stop,time) {
  return mainColor(phaseAt(stop,time))
}
export const junctionAt = (x,pad=0) => STOPS.find(s=>Math.abs(s.x-x)<s.half+pad)
export const {links:TURN_LINKS,contains:turnAt,carve:carveTurns} = buildTurns(osm.roads,roadZ,junctionAt,START,END)
export function onAvenue(x,z,pad=0) {
  if(x<START || x>END || z < -225-pad || z > -52+pad) return false
  return Math.min(Math.abs(roadZ(x,1)-z), Math.abs(roadZ(x,-1)-z)) < EDGE+pad
}
export function avenueHeight(x,z) {
  if (x<START || x>END || z < -225 || z > -52) return 0
  if (turnAt(x,z)) return ROAD_Y
  const north=roadZ(x,-1), south=roadZ(x,1)
  if (z<north-EDGE-2 || z>south+EDGE+2) return 0
  if (z>=north-EDGE && z<=south+EDGE)
    return z<=north+EDGE || z>=south-EDGE || junctionAt(x) ? ROAD_Y : MEDIAN_Y
  const stop=junctionAt(x,-CURB_RETURN)
  return stop && hasArm(stop,z<north?-1:1) ? ROAD_Y : WALK_Y
}
export function medianBarrier(x,z) {
  if (x<START || x>END || z < -217 || z > -55 || junctionAt(x,-.28) || turnAt(x,z)) return false
  const north = roadZ(x,-1), south=roadZ(x,1)
  if(south-north>9.2) return false // 保留市民中心广场通道
  return z>north+EDGE-.12 && z<south-EDGE+.12
}
