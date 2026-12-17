// 福田建筑轮廓。与 futian-osm / futian-poi 同为米制，x 向东、z 向南。
// h 是绝对顶高，baseM 是实体下沿，挤出厚度为 h - baseM。
// 数据来源、精度与冲突处理见同目录 landmarkHeights.md。
import { PART_FOOTPRINTS } from './landmarkParts.js'
import { exchangeCanopyRing } from './exchangeLayout.js'

export const GLB_LANDMARKS = [
  { file: 'expo.glb', name: '深圳会展中心', osmId: 'w146862823', centerM: [0, 0], heightM: 47.4, zoneM: [-310, 310, -185, 185] },
  { file: 'pingan.glb', name: '平安金融中心', osmId: 'w535860513', centerM: [-455, -350], heightM: 599, zoneM: [-500, -410, -390, -310] },
  { file: 'civic.glb', name: '市民中心', osmId: 'r10837975', centerM: [-23, -1432], heightM: 60, zoneM: [-275, 225, -1525, -1340] },
  { file: 'sams.glb', name: '印力中心', osmId: 'w925221217', centerM: [-4982, -1539.5], heightM: 22.8, zoneM: [-5080, -4720, -1630, -1440] },
]
const glbNames = new Set([...GLB_LANDMARKS.map(g => g.name), '山姆会员商店'])
const underground = new Set([800275817, 1195269081]) // 连城新天地 I、II，OSM layer=-1
const officialTop = new Map([
  [612997284, 249.88], // 岗厦皇庭大厦，深圳市住建局
  [1253254379, 208],   // 平安财险大厦，中建集团
  [775171565, 286],    // 平安南塔最高一级，深圳市地名志
  [529086136, 245.8],  // 深交所，深交所营运中心施工纪实
])
// 有分部轮廓且原始整栋高度包含塔楼时，按相邻低部的 way 给基座定高。
// 值为 [低部 way, 高度]。楼层换算值沿用 POI 数据，单独标明精度。
const lowerParts = new Map([
  [529086155, [1168485443, 11]], [269950867, [1168485444, 6]],
  [529086157, [1168485442, 23.1]], [529086133, [1168485437, 19.8]],
  [529086139, [923157987, 13.2]], [529086151, [781447558, 13.2]],
  [529086152, [1168485439, 16.5]], [269950829, [1168485438, 9.9]],
  [925221213, [345409510, 16.5]], [270044015, [781271953, 25]],
  [270044019, [781271955, 25]],
])
const cache = new WeakMap()
const isHeight = v => Number.isFinite(v) && v > 0 && v <= 700
const cell = (x, z) => Math.floor(x) + 32768 * Math.floor(z)

function measure(p) {
  let x = 0, z = 0, sum = 0
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i]
    x += a; z += b
    sum += p[j][0] * b - a * p[j][1]
    x0 = Math.min(x0, a); x1 = Math.max(x1, a)
    z0 = Math.min(z0, b); z1 = Math.max(z1, b)
  }
  // The original importer averages all nodes, including the closing vertex.
  return { x: x / p.length, z: z / p.length, area: Math.abs(sum) / 2, x0, x1, z0, z1 }
}

function indexPoints(points) {
  const grid = new Map(), byId = new Map()
  for (const q of points) {
    if (q.id) byId.set(q.id, q)
    if (q.part || !Number.isFinite(q.x) || !Number.isFinite(q.z)) continue
    const key = cell(q.x, q.z)
    if (!grid.has(key)) grid.set(key, [])
    grid.get(key).push(q)
  }
  function match(b, m) {
    if (b.id && byId.has(b.id)) return byId.get(b.id)
    let best, distance = 0.4
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const candidates = grid.get(cell(m.x + dx, m.z + dz))
      if (!candidates) continue
      for (const q of candidates) {
        if (b.n && q.name && b.n !== q.name) continue
        if (Math.abs(q.a - m.area) > Math.max(10, m.area * 0.025)) continue
        const d = Math.hypot(m.x - q.x, m.z - q.z)
        if (d >= distance) continue
        distance = d
        best = q
      }
    }
    return best
  }
  return { byId, match }
}

// Two source exports round shared OSM vertices independently. Allow 30 cm
// for rounding, never extend a tower height into another building by radius.
function inside(x, z, p) {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i], [c, d] = p[j]
    const u = c - a, v = d - b
    const k = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)))
    if ((x - a - k * u) ** 2 + (z - b - k * v) ** 2 <= 0.09) return true
    if ((b > z) !== (d > z) && x < u * (z - b) / v + a) hit = !hit
  }
  return hit
}
function contains(outer, inner) {
  const a = outer.extent, b = inner.extent
  if (a.area < b.area * 1.01 || a.x0 > b.x0 + 0.3 || a.z0 > b.z0 + 0.3 ||
      a.x1 < b.x1 - 0.3 || a.z1 < b.z1 - 0.3) return false
  for (const [x, z] of inner.p) if (!inside(x, z, outer.p)) return false
  return true
}

function attach(outer, inner, byId) {
  if (outer.role !== 'podium') {
    outer.role = 'podium'
    const low = lowerParts.get(outer.wayId)
    if (outer.wayId === 923157986) {
      // Shenzhen Stock Exchange, the cantilever is elevated over a public plaza.
      outer.baseM = 36
      outer.h = 64
      outer.source = 'poi'
      outer.precision = 'part-base'
    } else if (outer.wayId === 773719240) {
      // A full 196 m diamond tapers into three adjoining roof steps.
      outer.h = byId.get(775171564)?.h || 196
      outer.precision = 'tagged'
      outer.source = 'poi'
      outer.crown = false
    } else if (low) {
      const q = byId.get(low[0])
      outer.h = q?.h || low[1]
      outer.source = 'poi'
      outer.precision = q?.src === 'levels' ? 'levels' : 'tagged'
      outer.heightWay = low[0]
    } else if (outer.source === 'estimated' || outer.h > 60) {
      // Local commercial podiums without level tags follow the neighbouring
      // 4-5 storey retail bases. Never use the parent POI's maximum part height.
      outer.h = 18
      outer.source = 'estimated'
      outer.precision = 'podium-estimate'
    }
  }
  inner.role = 'tower'
  inner.parentIndex = outer.sourceIndex
  inner.baseM = outer.baseM > 0 ? 0 : outer.h
  if (inner.wayId === 781271954) inner.baseM = 38
  if (outer.wayId === 773719240) inner.crown = inner.wayId === 775171565
}

function resolve(outlines, points) {
  const { byId, match } = indexPoints(points)
  const items = [], byWay = new Map(), parents = new Map()
  const activeModels = GLB_LANDMARKS.filter(g => outlines.some(b => b.n === g.name))
  function insert(p, n, q, sourceIndex, height, extent) {
    const wayId = q?.id ?? null
    const fromOsm = isHeight(height)
    const poiH = q?.src !== 'part' && isHeight(q?.h) ? q.h : 0
    const h = officialTop.get(wayId) || (fromOsm ? height : poiH) ||
      Math.min(60, Math.max(15, 12 + Math.sqrt(extent.area) * 0.32))
    const source = fromOsm ? 'osm' : poiH ? 'poi' : 'estimated'
    const precision = officialTop.has(wayId) ? 'official' : source === 'estimated' ? 'area' :
      q?.src === 'levels' ? 'levels' : 'tagged'
    const row = { p, n: n || '', h, sourceIndex, wayId, source, precision,
      role: 'building', parentIndex: null, baseM: 0, crown: true, extent }
    items.push(row)
    if (wayId) byWay.set(wayId, row)
    return row
  }
  for (let i = 0; i < outlines.length; i++) {
    const b = outlines[i]
    if (!b.p || b.p.length < 3 || glbNames.has(b.n) || (!b.h && /站$/.test(b.n))) continue
    const m = measure(b.p)
    if (!(m.area > 0) || activeModels.some(({ zoneM: [x0, x1, z0, z1] }) =>
      m.x >= x0 && m.x <= x1 && m.z >= z0 && m.z <= z1)) continue
    // New extracts retain their exact OSM way ID and mark heights inferred
    // from floor counts. Never pick a taller nearby POI for a tagged way.
    const q = b.oid ? {id:b.oid,src:b.levels?'levels':'height'} : match(b, m)
    if (underground.has(q?.id)) continue
    const row = insert(b.p, b.n, q, i, b.h, m)
    // Raised retail buildings can straddle the street without a supporting podium.
    if(isHeight(b.baseM) && b.baseM < row.h) row.baseM=b.baseM
    if (row.h > 60 || m.area < 400) continue
    // Index possible bases by every occupied 100 m cell.
    for (let u = Math.floor(m.x0 / 100); u <= Math.floor(m.x1 / 100); u++) {
      for (let v = Math.floor(m.z0 / 100); v <= Math.floor(m.z1 / 100); v++) {
        const key = cell(u, v)
        if (!parents.has(key)) parents.set(key, [])
        parents.get(key).push(row)
      }
    }
  }

  for (const tower of items) {
    if (tower.h <= 60) continue
    const { x, z } = tower.extent
    const options = parents.get(cell(x / 100, z / 100))
    if (!options) continue
    let best
    for (const base of options) {
      if ((!best || base.extent.area < best.extent.area) && contains(base, tower)) best = base
    }
    if (best) attach(best, tower, byId)
  }
  for (const [parentId, id, , p] of PART_FOOTPRINTS) {
    const q = byId.get(id), parent = byWay.get(parentId)
    if (!isHeight(q?.h) || byWay.has(id) || (parentId && !parent)) continue
    if (id === 775171564) continue // the full diamond already includes the low step
    const extent = measure(p)
    if (Math.abs(extent.area - q.a) > Math.max(10, q.a * 0.025)) continue
    if (parent && !contains(parent, { p, extent })) continue
    const row = insert(p, q.name || parent?.n, q, parent?.sourceIndex ?? -1, null, extent)
    if (parent) attach(parent, row, byId)
  }
  // Match OSM by its original footprint first. Way 923157986 includes
  // ground-level annexes that must not become notches in the raised slab.
  const exchange=byWay.get(923157986), tower=byWay.get(529086136)
  if (exchange?.role==='podium' && tower?.parentIndex===exchange.sourceIndex) {
    exchange.p=exchangeCanopyRing(tower.p)
    exchange.extent=measure(exchange.p)
  }
  return items
}

// Rendering, collision and diagnostics share the exact same readonly result.
export function resolveLandmarkHeights(osmBuildings, poiBuildings) {
  const previous = cache.get(osmBuildings)
  if (previous?.points === poiBuildings) return previous.rows
  const rows = resolve(osmBuildings, poiBuildings)
  cache.set(osmBuildings, { points: poiBuildings, rows })
  return rows
}
