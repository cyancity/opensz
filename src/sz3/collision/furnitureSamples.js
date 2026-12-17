import { END, onAvenue } from '../avenue/axis.js'
import { pedestrianGround } from '../avenue/walkSafety.js'
import { XMIN, XMAX, ZMIN, ZMAX, walkable } from '../../maps/streetGrid.js'
import { outsideFuhua } from '../geo/CoreStreets/layout.js'
import { SIDEWALKS, INTERSECTIONS, carriageways, sampleAlong } from '../streetData.js'
import { overlapsLane } from './sampleClearance.js'
import { inTurnLane } from '../geo/roadFootprint.js'
import { bridgeFixture } from '../geo/riverBridges.js'

// ---------- 区域 ----------
const inCore = (x, z) => x >= -300 && x <= 200 && z >= -350 && z <= 150
const inExt = (x, z) => x > XMIN + 10 && x < XMAX - 10 && z > ZMIN && z < ZMAX

// ---------- 确定性伪随机 ----------
export function mulberry(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------- 交叉口避让 ----------
function farFromIntersections(x, z, rad) {
  if (onAvenue(x,z,2.35)) return false
  for (const ix of INTERSECTIONS) {
    const r = (Math.max(ix.wA, ix.wB) + rad) * 0.5 + rad * 0.4
    const dx = x - ix.x, dz = z - ix.z
    if (dx * dx + dz * dz < r * r) return false
  }
  return true
}

// ---------- 行道树采样 ----------
// 核心区 3.6u 一株、扩展区稀疏（1/10 位置）、区外不放；交叉口附近跳过；与路灯位互斥（同人行道 0.9u 内让位）
function sampleTrees(lampSpotsBySw) {
  const rnd = mulberry(31415)
  const spots = []
  let swi = -1
  for (const sw of SIDEWALKS) {
    swi++
    const lat = -sw.side * 0.48 // 偏人行道内侧
    const lampsHere = lampSpotsBySw ? lampSpotsBySw[swi] : null
    // 双通道：核心区密植 3.6u，扩展区稀疏 10u；区外不放
    const dense = sampleAlong(sw.pts, 3.6, { lateral: lat, start: 1.8 })
    const sparse = sampleAlong(sw.pts, 10.0, { lateral: lat, start: 5.0 })
    const pushIf = (p) => {
      if (!farFromIntersections(p.x, p.z, 4)) return
      if (lampsHere) {
        for (const l of lampsHere) {
          const dx = l.x - p.x, dz = l.z - p.z
          if (dx * dx + dz * dz < 0.81) return
        }
      }
      spots.push({
        x: p.x, z: p.z,
        s: 0.92 + rnd() * 0.28, // 树高 1.38~1.8u
        ry: rnd() * Math.PI * 2,
        tint: rnd(),
      })
    }
    for (const p of dense) if (inCore(p.x, p.z)) pushIf(p)
    for (const p of sparse) if (!inCore(p.x, p.z) && inExt(p.x, p.z)) pushIf(p)
  }
  return spots
}

// ---------- 路灯采样 ----------
// 核心 7.2u 一盏（36m 间距贴近真实）、扩展区 1/4 稀疏；臂朝车行道，贴路缘侧
function sampleLamps() {
  const spots = []
  const bySw = []
  let swi = -1
  for (const sw of SIDEWALKS) {
    swi++
    const lat = -sw.side * 0.72
    const pts = sampleAlong(sw.pts, 7.2, { lateral: lat, start: 5.0 })
    const mine = []
    let idx = 0
    for (const p of pts) {
      // 核心全密度；扩展区按位置索引 1/4 稀疏；区外不放
      const keep = inCore(p.x, p.z) ? true : inExt(p.x, p.z) ? idx % 4 === 0 : false
      idx++
      if (!keep) continue
      if (!farFromIntersections(p.x, p.z, 3)) continue
      // sampleAlong 以 +Z 为前向。沿道路切线转 90°，指向横向偏移的反方向。
      const spot = { x: p.x, z: p.z, ry: p.yaw + sw.side * Math.PI / 2 }
      spots.push(spot)
      mine.push(spot)
    }
    bySw[swi] = mine
  }
  return { spots, bySw }
}


// 先按既有种子采样，再去掉益田路、金田路两处横穿福华三路的树位和灯位。
// The eastern connection has closely spaced service roads. Their offset
// furniture must not intrude into either Shennan carriageway.
export const placeable = p => outsideFuhua(p) && !overlapsLane(p) && !inTurnLane(p) &&
  !bridgeFixture(p.x,p.z,p.s ? .065*p.s : .05) &&
  !carriageways.blocks(p.x,p.z,p.s ? .065*p.s : .05) &&
  (p.x < END-.5 || (walkable(p.x,p.z) && pedestrianGround(p.x,p.z)>0))

let cache
// 原始采样位。信号灯杆避让它们，路口铺面改动不得反过来牵动杆位。
export function sampledFurniture() {
  if (!cache) {
    const { spots, bySw } = sampleLamps()
    cache = { lamps: spots.filter(placeable), trees: sampleTrees(bySw).filter(placeable) }
  }
  return cache
}
