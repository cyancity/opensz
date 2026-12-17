import poiData from '../../sz/futian-poi.json' with { type: 'json' }
import osm from '../../sz/futian-osm.json' with { type: 'json' }
import { onAvenue } from '../avenue/axis.js'
import { S, XMIN, XMAX, ZMIN, ZMAX, ALL_ROADS, SPAWN_EXIT } from '../streetData.js'

// ---------- 基础工具 ----------
const inRect = (x, z, pad = 0) => x >= XMIN - pad && x <= XMAX + pad && z >= ZMIN - pad && z <= ZMAX + pad
const hashI = (x, z, salt = 0) => {
  let h = 2166136261 ^ salt
  h = Math.imul(h ^ (Math.round(x * 64) & 0xffff), 16777619)
  h = Math.imul(h ^ (Math.round(z * 64) & 0xffff), 16777619)
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

const BLDG_SOLID = [] // 遮挡判定用
{
  for (const b of osm.buildings || []) {
    if (b.h === 0) continue
    if (!b.p || b.p.length < 3) continue
    const P = b.p.map((q) => [q[0] * S, q[1] * S])
    let cx = 0, cz = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const q of P) {
      cx += q[0]; cz += q[1]
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1])
    }
    cx /= P.length; cz /= P.length
    BLDG_SOLID.push({ P, cx, cz, x0, x1, z0, z1, source:b })
  }
}

// 点在建筑内判定（碰撞用，含 margin 的 5 点采样）
const pip = (x, z, poly) => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
function inBuilding(x, z, margin = 1) {
  for (const b of BLDG_SOLID) {
    if (x < b.x0 - margin || x > b.x1 + margin || z < b.z0 - margin || z > b.z1 + margin) continue
    if (pip(x, z, b.P)) return true
    if (margin > 0) {
      if (pip(x + margin, z, b.P) || pip(x - margin, z, b.P) || pip(x, z + margin, b.P) || pip(x, z - margin, b.P)) return true
    }
  }
  return false
}

// 最近道路点方向（地铁口朝向用）：返回朝向道路的 yaw 或 null
function yawToRoad(x, z) {
  let bd = 1e9, bx = 0, bz = 0, found = false
  for (const r of ALL_ROADS) {
    const p = r.pts
    for (let i = 0; i < p.length - 1; i++) {
      const ax = p[i][0], az = p[i][1], dx = p[i + 1][0] - ax, dz = p[i + 1][1] - az
      const l2 = dx * dx + dz * dz
      if (l2 < 1e-6) continue
      let t = ((x - ax) * dx + (z - az) * dz) / l2
      t = Math.max(0, Math.min(1, t))
      const px = ax + dx * t, pz = az + dz * t
      const d = (x - px) * (x - px) + (z - pz) * (z - pz)
      if (d < bd) { bd = d; bx = px; bz = pz; found = true }
    }
  }
  if (!found || bd > 30 * 30) return null
  return Math.atan2(bx - x, bz - z)
}

// ---------- 地铁站/出入口（模块级一次性，纯数据） ----------
const STATIONS = (poiData.pois || []).filter((p) => p.kind === 'railway:station')
function nearestStation(xm, zm, maxDm = 400) {
  let best = null, bd = maxDm
  for (const st of STATIONS) {
    const d = Math.hypot(st.x - xm, st.z - zm)
    if (d < bd) { bd = d; best = st }
  }
  return best
}
function parseEntrance(p) {
  // 名字形态：'石厦站A口' / '益田站A' / 'E出口' / '2a' / 'B' / '会展中心'
  let station = '', en = '', exit = ''
  const name = String(p.name || '').trim().replace(/\s/g, '')
  const m = name.match(/^(.+?)站?([A-Za-z]\d?|\d+[a-zA-Z]?)(口)?$/)
  if (m && /[一-龥]/.test(m[1])) {
    station = m[1].replace(/站$/, '')
    exit = m[2]
  } else {
    const em = name.match(/^([A-Za-z]\d?|\d+[a-zA-Z]?)(出口|口)?$/)
    if (em) exit = em[1]
    else if (/[一-龥]/.test(name) && name.length <= 6) station = name.replace(/站$/, '')
  }
  if (!station) {
    const st = nearestStation(p.x, p.z, 400) // 坐标为米，400m ≈ 80u
    if (st) { station = String(st.name).replace(/站$/, ''); en = st.en || '' }
    if (!exit && station) exit = 'A'
  } else if (!en) {
    const st = nearestStation(p.x, p.z, 400)
    if (st) en = st.en || ''
  }
  if (!exit) exit = 'A'
  exit = exit.toUpperCase()
  return { station, en, exit }
}

const METRO_LAYOUT = (() => {
  const out = []
  const seen = new Set()
  const push = (x, z, station, en, exit) => {
    // 压楼的口螺旋外移找空地（地下投影 h=0 已不算建筑，一般不会触发）
    let px = x, pz = z, ok = true
    if (inBuilding(px, pz, 0.6)) {
      ok = false
      for (let r = 1.5; r <= 30 && !ok; r += 1.5) {
        for (let a = 0; a < 16 && !ok; a++) {
          const ang = (a / 16) * Math.PI * 2
          const tx = x + Math.cos(ang) * r, tz = z + Math.sin(ang) * r
          if (inRect(tx, tz, 4) && !inBuilding(tx, tz, 0.6)) { px = tx; pz = tz; ok = true }
        }
      }
    }
    if (!ok || onAvenue(px,pz,1.2)) return
    const k = Math.round(px / 3) + ',' + Math.round(pz / 3)
    if (seen.has(k)) return
    seen.add(k)
    const yaw = yawToRoad(px, pz) ?? (hashI(px, pz, 7) > 0.5 ? 0 : Math.PI / 2)
    out.push({ x: px, z: pz, yaw, station, en, exit })
  }
  // 已定位的站口不可随周边楼体数据更新而螺旋漂移，由场景测试把关。
  out.push({...SPAWN_EXIT,station:SPAWN_EXIT.name})
  seen.add(Math.round(SPAWN_EXIT.x / 3) + ',' + Math.round(SPAWN_EXIT.z / 3))
  for (const p of poiData.pois || []) {
    if (p.kind !== 'railway:subway_entrance') continue
    const ux = p.x * S, uz = p.z * S
    if (!inRect(ux, uz, 4)) continue
    const { station, en, exit } = parseEntrance(p)
    if (!station || (station===SPAWN_EXIT.name && exit===SPAWN_EXIT.exit)) continue
    push(ux, uz, station, en, exit)
  }
  return out
})()

export { BLDG_SOLID, hashI, inRect, METRO_LAYOUT }
