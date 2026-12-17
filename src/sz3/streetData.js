// 来了就是深圳人 v3：街道共享数据（Street / Signs / People / 地图共用）
// 坐标：u 单位（1u = 5m），x 东 z 南，原点会展中心。全部模块加载时一次性计算，纯数据无 three 依赖。
import osm from '../sz/futian-osm.json' with { type: 'json' }

import { mainShennan, onAvenue, AXES, EDGE } from './avenue/axis.js'
import { indexCarriageways, replacedSidewalk } from './streetClearance.js'
import {junctionRadius, surfaceZones, outsideDisks, touchesJunction} from './geo/junctionZones.js'

import {U_PER_METER,SCENE_BOUNDS} from './geo/scale.js'
export const S=U_PER_METER
export const {xmin:XMIN,xmax:XMAX,zmin:ZMIN,zmax:ZMAX}=SCENE_BOUNDS

export { Y } from './geo/surfaceLevels.js'

export const isMajor = (r) => r.w >= 20 || r.t === 'motorway' || r.t === 'trunk' || r.t === 'primary'

const inRect = (x, z, pad = 0) => x >= XMIN - pad && x <= XMAX + pad && z >= ZMIN - pad && z <= ZMAX + pad

// 主干道（u 坐标折线 + 宽度 + 名字）
export const MAJOR_ROADS = []
const rebuildPaving = new Set()
// 全部道路（地图绘制用，u 坐标）
export const ALL_ROADS = []
for (const r of osm.roads) {
  if (r.p.length < 2 || mainShennan(r) || r.tunnel || r.layer<0) continue
  const pts = r.p.map(([x, z]) => [x * S, z * S])
  let any = false
  for (const [x, z] of pts) if (inRect(x, z, 60)) { any = true; break }
  if (!any) continue
  const w = Math.max(1.2, r.w * S)
  const road = { pts, w, name: r.n || '', t: r.t, major: isMajor(r), oneway:!!r.oneway }
  if(r.bridge||r.layer>0)road.raised=true
  ALL_ROADS.push(road)
  if (road.major) {
    MAJOR_ROADS.push(road)
    if (replacedSidewalk(r)) rebuildPaving.add(road)
  }
}

for (const pts of AXES) ALL_ROADS.push({ pts, w: EDGE*2, name:'深南大道', t:'primary', major:true })

// 折线横向偏移（逐点法线平均，与 FutianScene.ribbonUV 一致）
export function offsetPolyline(pts, off, ends) {
  const n = pts.length
  const out = []
  for (let i = 0; i < n; i++) {
    let dx, dz
    const dir=i===0?ends?.first:i===n-1?ends?.last:null
    if(dir){out.push([pts[i][0]-dir[1]*off,pts[i][1]+dir[0]*off]);continue}
    if (i === 0) { dx = pts[1][0] - pts[0][0]; dz = pts[1][1] - pts[0][1] }
    else if (i === n - 1) { dx = pts[n - 1][0] - pts[n - 2][0]; dz = pts[n - 1][1] - pts[n - 2][1] }
    else {
      const ax = pts[i][0] - pts[i - 1][0], az = pts[i][1] - pts[i - 1][1]
      const bx = pts[i + 1][0] - pts[i][0], bz = pts[i + 1][1] - pts[i][1]
      const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1
      dx = ax / la + bx / lb; dz = az / la + bz / lb
    }
    const l = Math.hypot(dx, dz) || 1
    const nx = -dz / l, nz = dx / l
    out.push([pts[i][0] + nx * off, pts[i][1] + nz * off])
  }
  return out
}

// 人行道：主干道两侧，中心线偏移 w/2 + 2.0（与 FutianScene 现有人行道带一致），宽 SIDEWALK_W
export const SIDEWALK_W = 1.6
export const CURB_W = .042 // 21 cm
export const curbOffsets = side => [-side*SIDEWALK_W/2, -side*(SIDEWALK_W/2-CURB_W)]
export const SIDEWALK_GAP = 2.0
export const SIDEWALKS = [] // { pts, road, side: ±1, curbOff }
export const PAVED_WALKS = []
export const BASE_WALKS = [] // 原始路带的偏移法线，与弯道上二次偏移的铺砖略有不同
export function baseWalkPaths(pts,off,center=offsetPolyline(pts,off)){
  return outsideDisks(pts,center,surfaceZones,junctionRadius-SIDEWALK_W/2)
}
export const carriageways = indexCarriageways(ALL_ROADS)
for (const r of MAJOR_ROADS) {
  // The reversed carriageway owns its own right sidewalk. An extra one on
  // the left would run over the oncoming lanes on Shennan Middle Road.
  for (const side of r.oneway ? [1] : [1, -1]) {
    const off = side * (r.w / 2 + SIDEWALK_GAP)
    const sw={ pts: offsetPolyline(r.pts, off), road: r.name, side, w: r.w }
    SIDEWALKS.push(sw)
    // Clip only the visible strips. Keeping original sampling distances
    // prevents a short cut at a junction from moving every tree downstream.
    const replaced=rebuildPaving.has(r)
    const local=touchesJunction(sw.pts,SIDEWALK_W/2)
    if (replaced||local) {
      for (const pts of carriageways.split(sw.pts,SIDEWALK_W/2)) PAVED_WALKS.push({...sw,pts})
    } else {
      PAVED_WALKS.push(sw)
    }
    // 完整直段的两种偏移完全相同。被裁短的直段仍须保留原路带轮廓。
    if(!replaced&&(local||r.pts.length>2)){
      const strips=local?baseWalkPaths(r.pts,off,sw.pts):[r.pts]
      for(const pts of strips)BASE_WALKS.push({pts,off})
    }
  }
}

// 沿折线按间距采样：返回 [{x, z, yaw, seg, t}]，yaw = 前进方向（atan2(dx, dz)，three 的 rotation.y 约定）
// lateral：额外横向偏移（左正，与 offsetPolyline 同号约定）
export function sampleAlong(pts, spacing, { lateral = 0, start = spacing / 2, filter } = {}) {
  const src = lateral ? offsetPolyline(pts, lateral) : pts
  const out = []
  let carry = start
  for (let i = 0; i < src.length - 1; i++) {
    const [x0, z0] = src[i], [x1, z1] = src[i + 1]
    const len = Math.hypot(x1 - x0, z1 - z0)
    if (len < 1e-4) continue
    const yaw = Math.atan2(x1 - x0, z1 - z0)
    let d = carry
    while (d <= len) {
      const t = d / len
      const p = { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, yaw, seg: i, t }
      if (inRect(p.x, p.z) && (!filter || filter(p))) out.push(p)
      d += spacing
    }
    carry = d - len
  }
  return out
}

export const polyLength = (pts) => {
  let l = 0
  for (let i = 0; i < pts.length - 1; i++) l += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
  return l
}

// 距离点最近的主干道交叉口（两条不同名主干道线段相交点）——红绿灯 / 斑马线用
export const INTERSECTIONS = (() => {
  const segs = []
  for (const r of MAJOR_ROADS) {
    for (let i = 0; i < r.pts.length - 1; i++) segs.push({ a: r.pts[i], b: r.pts[i + 1], r })
  }
  // 网格加速
  const CELL = 40
  const grid = new Map()
  const key = (cx, cz) => cx + ',' + cz
  segs.forEach((s, idx) => {
    const x0 = Math.floor(Math.min(s.a[0], s.b[0]) / CELL), x1 = Math.floor(Math.max(s.a[0], s.b[0]) / CELL)
    const z0 = Math.floor(Math.min(s.a[1], s.b[1]) / CELL), z1 = Math.floor(Math.max(s.a[1], s.b[1]) / CELL)
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const k = key(cx, cz)
      if (!grid.has(k)) grid.set(k, [])
      grid.get(k).push(idx)
    }
  })
  const out = []
  const seen = new Set()
  for (const list of grid.values()) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = segs[list[i]], B = segs[list[j]]
      if (A.r === B.r || (A.r.name && A.r.name === B.r.name)) continue
      const [x1, z1] = A.a, [x2, z2] = A.b, [x3, z3] = B.a, [x4, z4] = B.b
      const den = (x1 - x2) * (z3 - z4) - (z1 - z2) * (x3 - x4)
      if (Math.abs(den) < 1e-6) continue
      const t = ((x1 - x3) * (z3 - z4) - (z1 - z3) * (x3 - x4)) / den
      const u = -((x1 - x2) * (z1 - z3) - (z1 - z2) * (x1 - x3)) / den
      if (t < 0 || t > 1 || u < 0 || u > 1) continue
      const x = x1 + t * (x2 - x1), z = z1 + t * (z2 - z1)
      if (!inRect(x, z) || onAvenue(x,z,2.5)) continue
      // 夹角太小（近似平行的匝道）跳过
      const ya = Math.atan2(x2 - x1, z2 - z1), yb = Math.atan2(x4 - x3, z4 - z3)
      const da = Math.abs(Math.sin(ya - yb))
      if (da < 0.5) continue
      const k = Math.round(x / 6) + ',' + Math.round(z / 6)
      if (seen.has(k)) continue
      seen.add(k)
      out.push({ x, z, yawA: ya, yawB: yb, wA: A.r.w, wB: B.r.w, nameA: A.r.name, nameB: B.r.name })
    }
  }
  return out
})()

// 兼容已有站口查询。抵达位置与亭子中心分别取值，避免把玩家放进玻璃围栏。
export {expoGate as SPAWN_EXIT} from './geo/expoMetro.js'
// 福田站门前沿着深南大道望向益田路口，会展中心站保留为快速出行点。
export const SPAWN_LOOK = { x: -77, z: -203.8 }
// 初始站位留出第三人称镜头与行道树的间距。
export const SPAWN_POINT = { x: -91.55, z: -195.51 }
// 出生相机偏航角（three 约定：前向 (-sinYaw, -cosYaw)；由出生站位看向 SPAWN_LOOK）
export const SPAWN_YAW = (() => {
  const dx = SPAWN_LOOK.x - SPAWN_POINT.x, dz = SPAWN_LOOK.z - SPAWN_POINT.z
  return Math.atan2(-dx, -dz)
})()
