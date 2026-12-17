import * as futian from '../../maps/streetGrid.js'
import osm from '../../sz/futian-osm.json' with { type: 'json' }

const M2U = 0.2 // 米 → u（1u = 5m）
// 矩形世界界（与 maps/futian.js 对齐）：x∈[-1180,240] z∈[-520,240]；缺导出时回退中央正方
const RCX = typeof futian.CX0 === 'number' ? futian.CX0 : 0
const RCZ = typeof futian.CZ0 === 'number' ? futian.CZ0 : 0
const RX = typeof futian.HX === 'number' ? futian.HX : 215
const RZ = typeof futian.HZ === 'number' ? futian.HZ : 215
const inRect = (x, z, pad = 0) => Math.abs(x - RCX) <= RX - pad && Math.abs(z - RCZ) <= RZ - pad

// ---------- 静态工具 ----------
const pip = (x, z, poly) => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

// 预处理一次：实体建筑多边形（u），地铁站(h=0)与无高度小品不算遮挡
const BLDG_POLYS = (() => {
  const out = []
  const list = osm?.buildings || []
  for (const b of list) {
    if ((b.h || 0) <= 0.5) continue
    const P = b.p.map((q) => [q[0] * M2U, q[1] * M2U])
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]) }
    out.push({ P, x0, x1, z0, z1 })
  }
  return out
})()

// 点 (x,z) 是否落在实体建筑内（含 margin 的 5 点采样）
function inBuilding(x, z, margin = 1) {
  for (const b of BLDG_POLYS) {
    if (x < b.x0 - margin || x > b.x1 + margin || z < b.z0 - margin || z > b.z1 + margin) continue
    if (pip(x, z, b.P)) return true
    if (margin > 0) {
      const m = margin
      if (pip(x + m, z, b.P) || pip(x - m, z, b.P) || pip(x, z + m, b.P) || pip(x, z - m, b.P)) return true
    }
  }
  return false
}

// 从被楼压住的位置螺旋外扩找空地（确定性）。exclusions：额外要求与这些点保持距离 minDist
function adjustFree(x, z, margin = 1, exclusions = null, minDist = 0) {
  const okAt = (px, pz) => {
    if (!inRect(px, pz, 4)) return false
    if (inBuilding(px, pz, margin)) return false
    if (exclusions && minDist > 0) {
      for (const [ex, ez] of exclusions) {
        if (Math.hypot(px - ex, pz - ez) < minDist) return false
      }
    }
    return true
  }
  if (okAt(x, z)) return [x, z]
  for (let r = 1.5; r <= 44; r += 1.5) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2
      const px = x + Math.cos(ang) * r, pz = z + Math.sin(ang) * r
      if (okAt(px, pz)) return [px, pz]
    }
  }
  return null // 找不到就放弃该小品
}

// ============================================================
// 3. 路名牌（手工表；东西向蓝底 #1a5fb4，南北向绿底 #0e7a3a）
// ============================================================
const ROAD_SIGNS = [
  { x: -73, z: -198, name: '深南大道', ew: true },
  { x: -66, z: -194, name: '益田路', ew: false },
  { x: 63, z: -198, name: '深南大道', ew: true },
  { x: 70, z: -194, name: '金田路', ew: false },
  { x: 166, z: -198, name: '深南大道', ew: true },
  { x: 174, z: -194, name: '彩田路', ew: false },
  // 福华路三处路口西北侧的铺装带，避开横道和对向车道。模型和立柱共用。
  { x: -396*M2U, z: -464*M2U, name: '福华路', ew: true },
  { x: 308*M2U, z: -472*M2U, name: '福华路', ew: true },
  { x: 796*M2U, z: -481*M2U, name: '福华路', ew: true },
  { x: 66, z: 164, name: '福民路', ew: true },
  { x: -73, z: 164, name: '福民路', ew: true },
  { x: -206, z: 42, name: '滨河大道', ew: true },
  { x: -199, z: 46, name: '新洲路', ew: false },
  // 两根柱原落在侨香路分幅和路口内，分别移至相应道路外侧的现有人行带。
  { x: -4884*M2U, z: -1794*M2U, name: '侨香路', ew: true },
  { x: -4899*M2U, z: -1709*M2U, name: '农林路', ew: false },
  { x: -929, z: -426, name: '侨香路', ew: true },
  { x: -937, z: -422, name: '农园路', ew: false },
  { x: -838, z: -103, name: '深南大道', ew: true },
  { x: -845, z: -99, name: '农林路', ew: false },
  { x: -390, z: -179, name: '深南大道', ew: true },
  { x: -397, z: -175, name: '香梅路', ew: false },
]

const ROAD_SIGNS_FIXED = ROAD_SIGNS.map((s) => {
  if (!inBuilding(s.x, s.z, 0.7)) return s
  const free = adjustFree(s.x, s.z, 0.7)
  return free ? { ...s, x: free[0], z: free[1] } : null
}).filter(Boolean)

export { RCX, RCZ, RX, RZ, M2U, inRect, inBuilding, adjustFree, ROAD_SIGNS_FIXED }
