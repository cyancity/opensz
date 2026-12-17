// 深圳福田天际线数据报告：离线读取 OSM/POI，输出简洁 JSON。
// 坐标：米，x 东 z 南（与 futian-osm.json 一致；FutianScene 的 u 坐标 = 米 × 0.2）。
import {resolveLandmarkHeights,GLB_LANDMARKS} from './landmarkHeights.js'
import {STOPS,roadZ} from '../avenue/axis.js'
import { readFileSync } from 'node:fs'

const OSM_URL = new URL('../../sz/futian-osm.json', import.meta.url)
const POI_URL = new URL('../../sz/futian-poi.json', import.meta.url)

const RADII_M = [150, 300, 600]
const SECTOR_COUNT = 8
const SECTOR_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const HIGH_RISE_THRESHOLD_M = 60 // 与 FutianScene 的玻璃塔楼分桶一致：heightM > 60
const EPS = 1e-7

// 会展中心为 OSM 原点；其余点位由 FutianScene 的 u 坐标 ×5m 换算。
const yitian=STOPS.find(s=>s.name==='益田路')
const PLACES = [
  { id: 'expo-center', name: '会展中心', x: 0, z: 0 },
  { id: 'shopping-park', name: '购物公园', x: -120 * 5, z: -78 * 5 },
  { id: 'futian-station', name: '福田站', x: -97 * 5, z: -194 * 5 },
  { id: 'shennan-yitian', name: '深南大道益田路口', x:yitian.x*5,z:(roadZ(yitian.x,-1)+roadZ(yitian.x,1))*2.5 },
]

const osm = JSON.parse(readFileSync(OSM_URL, 'utf8'))
const poi = JSON.parse(readFileSync(POI_URL, 'utf8'))

function cleanPolygon(input) {
  const out = []
  for (const pt of input || []) {
    if (!Array.isArray(pt)) continue
    const x = Number(pt[0])
    const z = Number(pt[1])
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue
    const last = out[out.length - 1]
    if (!last || Math.hypot(x - last[0], z - last[1]) > EPS) out.push([x, z])
  }
  if (out.length > 1) {
    const a = out[0], b = out[out.length - 1]
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= EPS) out.pop()
  }
  return out.length >= 3 ? out : null
}

function polygonBBox(poly) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (const [x, z] of poly) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  return { minX, maxX, minZ, maxZ }
}

function bboxIntersectsCircle(cx, cz, r, b) {
  const x = Math.max(b.minX, Math.min(cx, b.maxX))
  const z = Math.max(b.minZ, Math.min(cz, b.maxZ))
  return Math.hypot(x - cx, z - cz) <= r + EPS
}

function pointInPolygon(x, z, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

function pointSegmentDistance(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az
  const l2 = vx * vx + vz * vz
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2)) : 0
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t))
}

function polygonIntersectsCircle(cx, cz, r, poly) {
  if (pointInPolygon(cx, cz, poly)) return true
  for (const [x, z] of poly) {
    if (Math.hypot(x - cx, z - cz) <= r + EPS) return true
  }
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if (pointSegmentDistance(cx, cz, poly[j][0], poly[j][1], poly[i][0], poly[i][1]) <= r + EPS) return true
  }
  return false
}

// Sutherland–Hodgman：把建筑多边形裁到 45° 视野扇区（凸锥 = 两个半平面交）。
function clipValue(p, clip) {
  return clip.sign * (clip.a * p[0] + clip.b * p[1] + clip.c)
}

function makeClip(dir, sign, cx, cz) {
  // cross(dir, p-center) >= 0 表示 sign=1；<=0 时用 sign=-1 统一成 >=0。
  const a = -dir[1]
  const b = dir[0]
  const c = dir[1] * cx - dir[0] * cz
  return { a, b, c, sign }
}

function normalizeClipped(poly) {
  const out = []
  for (const p of poly) {
    const last = out[out.length - 1]
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > EPS) out.push(p)
  }
  if (out.length > 1) {
    const a = out[0], b = out[out.length - 1]
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= EPS) out.pop()
  }
  return out.length >= 3 ? out : []
}

function clipHalfPlane(poly, clip) {
  if (!poly.length) return []
  const out = []
  let prev = poly[poly.length - 1]
  let prevVal = clipValue(prev, clip)
  let prevIn = prevVal >= -EPS
  for (const cur of poly) {
    const curVal = clipValue(cur, clip)
    const curIn = curVal >= -EPS
    if (curIn !== prevIn) {
      const t = prevVal / (prevVal - curVal)
      out.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t])
    }
    if (curIn) out.push(cur)
    prev = cur
    prevVal = curVal
    prevIn = curIn
  }
  return normalizeClipped(out)
}

function compassDir(deg) {
  const rad = (deg * Math.PI) / 180
  return [Math.sin(rad), -Math.cos(rad)] // x 东，z 南；0°=北，顺时针
}

function sectorWedge(poly, cx, cz, sectorIndex) {
  const centerDeg = sectorIndex * 45
  const d0 = compassDir(centerDeg - 22.5)
  const d1 = compassDir(centerDeg + 22.5)
  let out = clipHalfPlane(poly, makeClip(d0, 1, cx, cz))
  out = clipHalfPlane(out, makeClip(d1, -1, cx, cz))
  return out
}

// 以合批前的真实楼体分部统计。地标的独立精模按原 OSM 足迹记录。
const mapped=resolveLandmarkHeights(osm.buildings,poi.buildings)
const buildings=[]
for (const b of mapped) {
  const poly=cleanPolygon(b.p)
  if (!poly)continue
  buildings.push({poly,bbox:polygonBBox(poly),heightM:b.h,source:b.source,high:b.h>HIGH_RISE_THRESHOLD_M})
}
for(const b of GLB_LANDMARKS){
  const poly=cleanPolygon(osm.buildings.find(row=>row.n===b.name)?.p)
  if(!poly)continue
  const heightM=b.file==='expo.glb'?60:b.heightM
  buildings.push({poly,bbox:polygonBBox(poly),heightM,source:'glb',high:heightM>HIGH_RISE_THRESHOLD_M})
}

const emptyHeightSources = () => ({ osm: 0, poi: 0, estimated: 0, glb:0 })
const emptyRing = () => ({
  buildings: 0,
  highRises: 0,
  heightSources: emptyHeightSources(),
  sectorBuildings: Array(SECTOR_COUNT).fill(0),
  sectorHighRises: Array(SECTOR_COUNT).fill(0),
})

const places = PLACES.map((place) => {
  const rings = RADII_M.map(emptyRing)
  const maxR = RADII_M[RADII_M.length - 1]

  for (const b of buildings) {
    if (!bboxIntersectsCircle(place.x, place.z, maxR, b.bbox)) continue
    let anyHit = false
    for (let ri = 0; ri < RADII_M.length; ri++) {
      const r = RADII_M[ri]
      if (!polygonIntersectsCircle(place.x, place.z, r, b.poly)) continue
      anyHit = true
      rings[ri].buildings++
      rings[ri].heightSources[b.source]++
      if (b.high) rings[ri].highRises++
    }
    if (!anyHit) continue

    for (let s = 0; s < SECTOR_COUNT; s++) {
      const wedge = sectorWedge(b.poly, place.x, place.z, s)
      if (!wedge.length) continue
      for (let ri = 0; ri < RADII_M.length; ri++) {
        if (!polygonIntersectsCircle(place.x, place.z, RADII_M[ri], wedge)) continue
        rings[ri].sectorBuildings[s]++
        if (b.high) rings[ri].sectorHighRises[s]++
      }
    }
  }

  return {
    id: place.id,
    name: place.name,
    centerM: [place.x, place.z],
    rings: rings.map((ring, ri) => ({
      radiusM: RADII_M[ri],
      buildings: ring.buildings,
      highRises: ring.highRises,
      heightSources: ring.heightSources,
      sectorGaps: {
        empty: SECTOR_LABELS.filter((_, s) => ring.sectorBuildings[s] === 0),
        noHighRise: SECTOR_LABELS.filter((_, s) => ring.sectorBuildings[s] > 0 && ring.sectorHighRises[s] === 0),
      },
    })),
  }
})

const report = {
  units: 'm',
  axes: 'x=east, z=south; sectors are 45° wedges clockwise from north',
  inputs: {
    osm: 'src/sz/futian-osm.json',
    poi: 'src/sz/futian-poi.json',
    mappedParts:mapped.length,
    independentLandmarks:buildings.length-mapped.length,
    heightPrecision:Object.fromEntries(['official','tagged','levels','area','podium-estimate','part-base'].map(k=>[k,mapped.filter(b=>b.precision===k).length])),
  },
  radiiM: RADII_M,
  sectorCount: SECTOR_COUNT,
  sectorLabels: SECTOR_LABELS,
  highRiseThresholdM: HIGH_RISE_THRESHOLD_M,
  highRiseRule: 'heightM > 60m counting building parts; excludes ground-level underground projections',
  inclusion: 'building footprint intersects radius disk; sector = footprint intersects sector wedge within that disk',
  heightSources: ['osm', 'poi', 'estimated','glb'],
  places,
}

console.log(JSON.stringify(report, null, 2))
