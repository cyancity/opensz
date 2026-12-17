// OSM 轮廓的顶点单位为米，x 向东、z 向南。裁切边界使用街景场景单位。
import { U_PER_METER as S } from '../sz3/geo/scale.js'
import { CX0 as RCX, CZ0 as RCZ, HX as RX, HZ as RZ } from '../maps/streetGrid.js'

export const centroid = (p) => {
  let cx = 0, cz = 0
  for (const q of p) { cx += q[0]; cz += q[1] }
  return [cx / p.length, cz / p.length]
}
export const inBounds = (p, pad = 0) => {
  const [cx, cz] = centroid(p)
  return Math.abs(cx * S - RCX) <= RX + pad && Math.abs(cz * S - RCZ) <= RZ + pad
}

export const inPoly = (p, x, z) => {
  let inside = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

// 路面生成与背景车流必须按相同口径选取主干道。
export const isMajor = (r) => r.w >= 20 || r.t === 'motorway' || r.t === 'trunk' || r.t === 'primary'
