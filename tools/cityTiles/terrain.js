import city from '../../src/sz/futian-osm.json' with { type: 'json' }

// 扩展区域单独栅格化，原区域使用扩展前的数据范围。
const osm = { ...city }
for (const [kind, count] of Object.entries(city.expansion?.baseCounts || {})) {
  osm[kind] = city[kind].slice(0, count)
}

export const CX0 = -470, CZ0 = -140
export const HX = 710, HZ = 380
export const XMIN = CX0 - HX, XMAX = CX0 + HX
export const ZMIN = CZ0 - HZ, ZMAX = CZ0 + HZ
export const N = 360

const M2U = 0.2
const WATER = -0.9
const TAU = Math.PI * 2
const CELLX = (HX * 2) / N, CELLZ = (HZ * 2) / N
const MX0 = XMIN - 6, MX1 = XMAX + 6
const MZ0 = ZMIN - 6, MZ1 = ZMAX + 6

const d2 = (x, z, a, b) => (x - a) ** 2 + (z - b) ** 2
const inMargin = (x, z) => x >= MX0 && x <= MX1 && z >= MZ0 && z <= MZ1
const toCellX = (x) => Math.max(0, Math.min(N - 1, Math.floor((x - XMIN) / CELLX)))
const toCellZ = (z) => Math.max(0, Math.min(N - 1, Math.floor((z - ZMIN) / CELLZ)))
const centerX = (i) => XMIN + (i + 0.5) * CELLX
const centerZ = (j) => ZMIN + (j + 0.5) * CELLZ

function smoothstep(a, b, value) {
  const t = Math.min(1, Math.max(0, (value - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function pointInPolygon(x, z, p) {
  let inside = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const xi = p[i][0], zi = p[i][1]
    const xj = p[j][0], zj = p[j][1]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside
    }
  }
  return inside
}

function prepPoly(raw) {
  const p = raw.map(([x, z]) => [x * M2U, z * M2U])
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  let cx = 0, cz = 0
  for (const [x, z] of p) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    z0 = Math.min(z0, z)
    z1 = Math.max(z1, z)
    cx += x
    cz += z
  }
  cx /= p.length
  cz /= p.length
  let r = 0
  for (const [x, z] of p) r = Math.max(r, Math.hypot(x - cx, z - cz))
  return { p, x0, x1, z0, z1, cx, cz, r }
}

const buildings = []
for (const b of osm.buildings) {
  if (!b.h && /站$/.test(b.n || '')) continue
  const poly = prepPoly(b.p)
  if (inMargin(poly.cx, poly.cz)) buildings.push(poly)
}

function prepAreas(areas) {
  return areas.map((area) => prepPoly(area.p)).filter(
    (p) => p.x1 > MX0 && p.x0 < MX1 && p.z1 > MZ0 && p.z0 < MZ1,
  )
}

const waters = prepAreas(osm.water)
const parks = prepAreas(osm.parks)

function inAreas(x, z, areas) {
  return areas.some((a) =>
    x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1 && pointInPolygon(x, z, a.p),
  )
}

const inPond = (x, z) => inAreas(x, z, waters)
const inPark = (x, z) => inAreas(x, z, parks)

function inBuilding(x, z, pad = 0) {
  for (const b of buildings) {
    if (x < b.x0 - pad || x > b.x1 + pad || z < b.z0 - pad || z > b.z1 + pad) continue
    if (pointInPolygon(x, z, b.p)) return true
    if (pad > 0) {
      for (const [vx, vz] of b.p) {
        if (d2(x, z, vx, vz) < pad * pad) return true
      }
    }
  }
  return false
}

// 道路线段与空间索引。
const roadSegments = []
for (const road of osm.roads) {
  const hw = Math.max(0.8, ((road.w || 6) * M2U) / 2) + 0.8
  for (let i = 0; i < road.p.length - 1; i++) {
    const ax = road.p[i][0] * M2U, az = road.p[i][1] * M2U
    const bx = road.p[i + 1][0] * M2U, bz = road.p[i + 1][1] * M2U
    if (
      Math.max(ax, bx) < MX0 || Math.min(ax, bx) > MX1 ||
      Math.max(az, bz) < MZ0 || Math.min(az, bz) > MZ1
    ) continue
    const len2 = (bx - ax) ** 2 + (bz - az) ** 2
    if (len2 < 1e-6) continue
    roadSegments.push({
      ax, az, bx, bz, len2, hw,
      cls: road.t || '', w: road.w || 6, name: road.n || '',
    })
  }
}

const SEG_BUCKET = 16
const segGrid = new Map()
const segKey = (i, j) => j * 4096 + i
const bucket = (v) => Math.floor((v + HX) / SEG_BUCKET)

for (const s of roadSegments) {
  const i0 = bucket(Math.min(s.ax, s.bx) - s.hw)
  const i1 = bucket(Math.max(s.ax, s.bx) + s.hw)
  const j0 = bucket(Math.min(s.az, s.bz) - s.hw)
  const j1 = bucket(Math.max(s.az, s.bz) + s.hw)
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const key = segKey(i, j)
      let list = segGrid.get(key)
      if (!list) segGrid.set(key, (list = []))
      list.push(s)
    }
  }
}

function segmentDistance(x, z, s) {
  const vx = s.bx - s.ax, vz = s.bz - s.az
  const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / s.len2))
  return Math.hypot(x - (s.ax + vx * t), z - (s.az + vz * t))
}

function roadDistance(x, z) {
  const ci = bucket(x), cj = bucket(z)
  let best = Infinity
  for (let ring = 0; ring <= 2; ring++) {
    for (let dj = -ring; dj <= ring; dj++) {
      for (let di = -ring; di <= ring; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== ring) continue
        const list = segGrid.get(segKey(ci + di, cj + dj))
        if (!list) continue
        for (const s of list) {
          const distance = segmentDistance(x, z, s) - s.hw
          if (distance < best) best = distance
        }
      }
    }
    if (best < 0) break
  }
  return best
}

// 河道中心线与桥梁。
export const RIVERS = [
  { name: '新洲河', pts: [[-217.5, -220], [-217.5, 220]], width: 5 },
  {
    name: '福田河',
    pts: [
      [152, -220], [148, -160], [145, -100], [146, -40],
      [150, 20], [152, 80], [152, 140], [151, 200], [149, 220],
    ],
    width: 4,
  },
]

const riverSegments = []
for (const river of RIVERS) {
  for (let i = 0; i < river.pts.length - 1; i++) {
    const [ax, az] = river.pts[i], [bx, bz] = river.pts[i + 1]
    const len2 = (bx - ax) ** 2 + (bz - az) ** 2
    if (len2 < 1e-6) continue
    riverSegments.push({ ax, az, bx, bz, len2, river })
  }
}

function riverNearest(x, z) {
  let best = Infinity, river = null
  for (const s of riverSegments) {
    if (
      x < Math.min(s.ax, s.bx) - 40 || x > Math.max(s.ax, s.bx) + 40 ||
      z < Math.min(s.az, s.bz) - 40 || z > Math.max(s.az, s.bz) + 40
    ) continue
    const distance = segmentDistance(x, z, s)
    if (distance < best) {
      best = distance
      river = s.river
    }
  }
  return [best, river]
}

function inWater(x, z) {
  if (inPond(x, z)) return true
  const [distance, river] = riverNearest(x, z)
  return river !== null && distance < river.width / 2 + 1
}

function intersection(a, b) {
  const ex = a.bx - a.ax, ez = a.bz - a.az
  const fx = b.bx - b.ax, fz = b.bz - b.az
  const den = ex * fz - ez * fx
  if (Math.abs(den) < 1e-9) return null
  const gx = b.ax - a.ax, gz = b.az - a.az
  const t = (gx * fz - gz * fx) / den
  const s = (gx * ez - gz * ex) / den
  if (t < -1e-9 || t > 1 + 1e-9 || s < -1e-9 || s > 1 + 1e-9) return null
  return [a.ax + ex * t, a.az + ez * t]
}

const BRIDGE_RANK = { trunk: 3, primary: 2, secondary: 1 }
const bridgeHits = []

for (const s of roadSegments) {
  const rank = BRIDGE_RANK[s.cls]
  if (!rank) continue
  for (const rs of riverSegments) {
    const hit = intersection(s, rs)
    if (!hit) continue
    const ra = Math.atan2(rs.bz - rs.az, rs.bx - rs.ax)
    const oa = Math.atan2(s.bz - s.az, s.bx - s.ax)
    let da = Math.abs(ra - oa) % Math.PI
    if (da > Math.PI / 2) da = Math.PI - da
    if (da < 0.5) continue
    bridgeHits.push({
      x: hit[0], z: hit[1],
      yaw: Math.atan2(s.bx - s.ax, s.bz - s.az),
      rank, w: s.w, road: s.name, river: rs.river,
    })
    break
  }
}

export const BRIDGE_LIST = []

for (const h of bridgeHits.sort((a, b) => a.z - b.z)) {
  const bridge = BRIDGE_LIST.find(
    (b) => b.river === h.river.name && Math.hypot(b.x - h.x, b.z - h.z) < 8,
  )
  if (!bridge) {
    BRIDGE_LIST.push({
      x: h.x, z: h.z, yaw: h.yaw,
      w: h.w * M2U + 1, len: h.river.width + 4, y: 1.0,
      rank: h.rank, road: h.road, river: h.river.name,
    })
    continue
  }
  bridge.w = Math.max(bridge.w, h.w * M2U + 1)
  if (h.rank > bridge.rank) {
    bridge.rank = h.rank
    bridge.x = h.x
    bridge.z = h.z
    bridge.yaw = h.yaw
    bridge.road = h.road
  } else if (!bridge.road && h.road) {
    bridge.road = h.road
  }
}

for (const b of BRIDGE_LIST) {
  if (!b.road) {
    const near = osm.roads.find((r) =>
      r.n && Math.abs(r.p[0][1] * M2U - b.z) < 8 && Math.abs(r.p[0][0] * M2U - b.x) < 60,
    )
    b.road = near ? `${near.n}西延` : '无名路'
  }
  b.x = Math.round(b.x * 10) / 10
  b.z = Math.round(b.z * 10) / 10
  b.w = Math.round(b.w * 2) / 2
  delete b.rank
}

function onBridge(x, z) {
  for (const b of BRIDGE_LIST) {
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw)
    const dx = x - b.x, dz = z - b.z
    const u = dx * fx + dz * fz, v = dx * fz - dz * fx
    if (Math.abs(u) <= b.len / 2 && Math.abs(v) <= b.w / 2) return true
  }
  return false
}

// 保留地形整平和通行净空的几何参数。
function resolveOpening([x, z]) {
  const valid = (px, pz) =>
    px >= XMIN + 8 && px <= XMAX - 8 &&
    pz >= ZMIN + 8 && pz <= ZMAX - 8 &&
    !inBuilding(px, pz, 2) && !inWater(px, pz)

  const round = (v) => Math.round(v * 10) / 10
  if (valid(x, z)) return [round(x), round(z)]
  for (let r = 2; r <= 60; r += 2) {
    for (let a = 0; a < 12; a++) {
      const angle = (a / 12) * TAU
      const px = x + Math.cos(angle) * r, pz = z + Math.sin(angle) * r
      if (valid(px, pz)) return [round(px), round(pz)]
    }
  }
  return [round(x), round(z)]
}

const levelAreas = [
  [-150, -150], [-150, 150], [150, 150], [150, -150], [60, -190],
].map(resolveOpening)

const openings = [
  [-50, 109], [-3, -113], [-86, -101],
  [-120, 140], [-88, -53], [-38, -69],
  [120, 130], [198, 22], [103, 58],
  [140, -110], [-1, -61], [154, -151],
  [60, -160], [45, -115], [-129, -175],
  [13, -167], [133, 79], [-6, 91], [-166, -160], [147, 147],
  [0, 5], [-88, -63], [-940, -290], [-556, -375],
].map(resolveOpening)

const fixedObstacles = [
  [13, -178], [80, -125], [-91, -70],
  [40, 0], [-2, 92], [-965, -308],
]

function height(x, z) {
  if (onBridge(x, z)) return 1.0

  let h = 1.0 + Math.sin(x * 0.045) * 0.02 +
    Math.cos(z * 0.05) * 0.02 + Math.sin((x + z) * 0.085) * 0.01

  if (inPark(x, z)) h = 0.9 + Math.sin(x * 0.21) * Math.cos(z * 0.17) * 0.05

  const rd = roadDistance(x, z)
  if (rd < 2) {
    const f = 1 - smoothstep(0, 2, Math.max(0, rd))
    h = h * (1 - f) + 1.0 * f
  }

  const cm = smoothstep(34, 24, Math.hypot(x, z))
  h = h * (1 - cm) + 0.9 * cm

  for (const [cx, cz] of levelAreas) {
    const f = smoothstep(28, 20, Math.hypot(x - cx, z - cz))
    h = h * (1 - f) + 1.0 * f
  }

  const [distance, river] = riverNearest(x, z)
  const halfWidth = river ? river.width / 2 : 0
  if (inPond(x, z) && !(river && distance < halfWidth + 1)) h = -1.5
  if (river && distance < halfWidth + 1) {
    const rh = -0.8 + (h + 0.8) * smoothstep(halfWidth, halfWidth + 1, distance)
    h = Math.min(h, rh)
  }
  return h
}

// 两层掩码分别记录步行通行性和街道地形通行性。
const blocked = new Uint8Array(N * N)
const elevations = new Float32Array(N * N)

for (let j = 0; j < N; j++) {
  for (let i = 0; i < N; i++) {
    const x = centerX(i), z = centerZ(j), k = j * N + i
    const h = height(x, z)
    elevations[k] = h
    if (h < WATER + 0.4 || inBuilding(x, z, 0.5)) blocked[k] = 1
  }
}

function setCircle(x, z, r, value) {
  const i0 = toCellX(x - r), i1 = toCellX(x + r)
  const j0 = toCellZ(z - r), j1 = toCellZ(z + r)
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      if (d2(centerX(i), centerZ(j), x, z) <= r * r) blocked[j * N + i] = value
    }
  }
}

function rng(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function nearOpening(x, z, r) {
  return openings.some(([cx, cz]) => d2(x, z, cx, cz) < r * r) ||
    levelAreas.some(([cx, cz]) => d2(x, z, cx, cz) < (r + 8) * (r + 8))
}

// 固定采样顺序，保持障碍物栅格位置稳定。
function rasterizeObstacles() {
  const random = rng(20261214)
  const trees = []
  const obstacles = []

  for (const park of parks) {
    const want = 15 + ((random() * 16) | 0)
    for (let i = 0, n = 0; i < want * 30 && n < want; i++) {
      const angle = random() * TAU, radius = Math.sqrt(random()) * park.r * 0.9
      const x = park.cx + Math.cos(angle) * radius
      const z = park.cz + Math.sin(angle) * radius
      if (x < XMIN + 5 || x > XMAX - 5 || z < ZMIN + 5 || z > ZMAX - 5) continue
      if (!pointInPolygon(x, z, park.p)) continue
      if (inBuilding(x, z, 1.5) || inWater(x, z)) continue
      if (nearOpening(x, z, 6)) continue
      if (fixedObstacles.some(([cx, cz]) => d2(x, z, cx, cz) < 49)) continue
      if (trees.some((t) => d2(x, z, t.x, t.z) < 9)) continue
      trees.push({ x, z })
      random()
      random()
      n++
    }
  }

  const regions = [
    [-50, 109, 22], [-120, 140, 18], [120, 130, 18],
    [140, -110, 18], [60, -160, 18],
  ]

  for (let i = 0; i < 3000 && obstacles.length < 48; i++) {
    const [sx, sz, sr] = regions[(random() * regions.length) | 0]
    const angle = random() * TAU, radius = Math.sqrt(random()) * sr
    const x = sx + Math.cos(angle) * radius, z = sz + Math.sin(angle) * radius
    if (x < XMIN + 5 || x > XMAX - 5 || z < ZMIN + 5 || z > ZMAX - 5) continue
    if (inBuilding(x, z, 2) || inWater(x, z) || inPark(x, z)) continue
    if (nearOpening(x, z, 7)) continue
    if (fixedObstacles.some(([cx, cz]) => d2(x, z, cx, cz) < 49)) continue
    if (trees.some((t) => d2(x, z, t.x, t.z) < 16)) continue
    if (obstacles.some((o) => d2(x, z, o.x, o.z) < 9)) continue
    obstacles.push({ x, z, s: 0.5 + random() * 1.9 })
    random()
  }

  for (const { x, z } of trees) {
    if (!nearOpening(x, z, 5.5)) setCircle(x, z, 0.9, 1)
  }
  for (const { x, z, s } of obstacles) {
    if (s > 1.3 && !nearOpening(x, z, 5.5)) setCircle(x, z, s * 0.75, 1)
  }
  for (const [x, z] of fixedObstacles) setCircle(x, z, 2.5, 1)
}

rasterizeObstacles()

for (const [x, z] of levelAreas) setCircle(x, z, 4, 0)
for (const [x, z] of openings) setCircle(x, z, 4, 0)
setCircle(-965, -308, 12, 0)

// 桥面及两端的通行净空。
for (const b of BRIDGE_LIST) {
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw)
  const lu = b.len / 2 + 1, lv = b.w / 2 + 1
  const bx0 = b.x - Math.abs(fx) * lu - Math.abs(fz) * lv
  const bx1 = b.x + Math.abs(fx) * lu + Math.abs(fz) * lv
  const bz0 = b.z - Math.abs(fz) * lu - Math.abs(fx) * lv
  const bz1 = b.z + Math.abs(fz) * lu + Math.abs(fx) * lv

  for (let j = toCellZ(bz0); j <= toCellZ(bz1); j++) {
    for (let i = toCellX(bx0); i <= toCellX(bx1); i++) {
      const dx = centerX(i) - b.x, dz = centerZ(j) - b.z
      if (Math.abs(dx * fx + dz * fz) <= lu && Math.abs(dx * fz - dz * fx) <= lv) {
        blocked[j * N + i] = 0
      }
    }
  }

  setCircle(b.x + fx * (b.len / 2), b.z + fz * (b.len / 2), 3, 0)
  setCircle(b.x - fx * (b.len / 2), b.z - fz * (b.len / 2), 3, 0)
}

// 新洲河东行桥独立通行区域。
for (let j = toCellZ(-199); j <= toCellZ(-192.5); j++) {
  for (let i = toCellX(-222); i <= toCellX(-213); i++) {
    blocked[j * N + i] = 0
  }
}

export function walkable(x, z) {
  return !blocked[toCellZ(z) * N + toCellX(x)]
}

export function streetTerrain(x, z) {
  const k = toCellZ(z) * N + toCellX(x)
  return elevations[k] >= WATER + 0.4 || !blocked[k]
}