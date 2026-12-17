import { BufferAttribute, BufferGeometry, DynamicDrawUsage } from 'three'
import { inBounds } from '../../../sz/futianGeometry.js'
import { resolveLandmarkHeights } from '../landmarkHeights.js'
import { U_PER_METER as S } from '../scale.js'

// Street view only. Four unique vertices per original wall keep the corners
// sharp. Leave 0xffff unused (primitive restart) even for the largest batch.
const WALLS = [11000, 14500, 16383, 16383]
const TRIANGLES = [12000, 16000, 20000, 20000]
const STEP = 4

// Keep tower/podium families together. Prioritize one building per 120 m
// square before filling the remaining space with denser street blocks.
// The score only controls inclusion. No height, position or footprint changes.
export function horizonRows(outlines, points) {
  const rows = resolveLandmarkHeights(outlines, points)
    .filter(b => b.h * S >= .6 && inBounds(b.p) && b.n !== '皇庭广场' && b.h > b.baseM)
  const bases = new Set(rows.filter(b => b.h > 60 && b.parentIndex != null && b.parentIndex >= 0)
    .map(b => b.parentIndex))
  const best = new Map()
  const ranked = []
  for (const row of rows) {
    const { p, h, extent: { x, z, area } } = row
    const tower = h > 60 || bases.has(row.sourceIndex)
    if (!tower && (h < 10 || area < 80)) continue
    let winding = 0, walls = 0
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [a, b] = p[j], [u, v] = p[i]
      winding += a * v - u * b
      if (a !== u || b !== v) walls++
    }
    if (!winding || walls < 3) continue
    const item = { row, walls, reverse: winding < 0, tower, rank: tower ? 2 : 0,
      score: h * Math.sqrt(area) / Math.sqrt(walls) }
    ranked.push(item)
    const cell = Math.floor(x / 120) + ',' + Math.floor(z / 120)
    const prev = best.get(cell)
    if (!prev || item.rank > prev.rank || (item.rank === prev.rank && item.score > prev.score))
      best.set(cell, item)
  }
  for (const item of best.values()) if (!item.tower) item.rank = 1
  ranked.sort((a, b) => b.rank - a.rank || b.score - a.score)
  let left = WALLS[3]
  return ranked.filter(item => {
    if (item.walls > left) return false
    left -= item.walls
    return true
  })
}

export function createHorizonGeometry(rows) {
  const count = rows.reduce((n, item) => n + item.walls, 0)
  const position = new Float32Array(count * 12)
  // x = facade light, y = absolute roof height, z = L2 membership.
  const surface = new Float32Array(count * 12)
  const planes = new Float32Array(count * 3)
  const blocks = []
  let wall = 0
  for (const { row, reverse, tower } of rows) {
    const { p, baseM, h, extent: { x0, x1, z0, z1 } } = row
    const first = wall
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[reverse ? i : j], b = p[reverse ? j : i]
      const x = a[0] * S, z = a[1] * S, u = b[0] * S, v = b[1] * S
      const length = Math.hypot(u - x, v - z)
      if (!length) continue
      const nx = (v - z) / length, nz = (x - u) / length
      const light = .88 + .16 * nx - .22 * nz
      const at = wall * 12
      for (let k = 0; k < 4; k++) {
        const offset = at + k * 3
        position[offset] = k & 1 ? x : u
        position[offset + 1] = (k < 2 ? baseM : h) * S
        position[offset + 2] = k & 1 ? z : v
        surface[offset] = light
        surface[offset + 1] = h * S
        surface[offset + 2] = Number(tower)
      }
      planes[wall * 3] = nx
      planes[wall * 3 + 1] = nz
      planes[wall * 3 + 2] = nx * x + nz * z
      wall++
    }
    blocks.push({ first, end: wall, x0: x0*S, x1: x1*S, z0: z0*S, z1: z1*S })
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(position, 3))
  geo.setAttribute('surface', new BufferAttribute(surface, 3))
  const index = new BufferAttribute(new Uint16Array(TRIANGLES[3] * 3), 1)
  geo.setIndex(index.setUsage(DynamicDrawUsage))
  geo.setDrawRange(0, 0)

  // Conservative front-face test over the full 360 degrees. The margin covers
  // motion until the next refresh. Turning the camera never changes the buffer.
  let lastX, lastZ, lastTier, lastNear
  function select(x, z, tier, near) {
    if (lastTier === tier && lastNear <= near && (x-lastX)**2 + (z-lastZ)**2 < STEP*STEP) return
    lastNear = Math.floor(near / 8) * 8
    lastX = x
    lastZ = z
    lastTier = tier
    const out = index.array, limit = TRIANGLES[tier] * 3
    let used = 0
    const inner = lastNear - STEP
    for (const { first, end, x0, x1, z0, z1 } of blocks) {
      // Fixed priority prefix per tier, independent of which walls face us.
      if (end > WALLS[tier]) break
      const dx = Math.max(x-x0, x1-x), dz = Math.max(z-z0, z1-z)
      if (dx*dx + dz*dz < inner*inner) continue
      if (x1 < x-1550-STEP || x0 > x+1550+STEP || z1 < z-1550-STEP || z0 > z+1550+STEP) continue
      const mark = used
      for (let i = first; i < end; i++) {
        const t = i * 3
        if (x * planes[t] + z * planes[t+1] < planes[t+2] - STEP - .01) continue
        if (used === limit) {
          // Never truncate an outline halfway through a facade.
          used = mark
          break
        }
        const a = i * 4
        out[used++] = a
        out[used++] = a+1
        out[used++] = a+2
        out[used++] = a+1
        out[used++] = a+3
        out[used++] = a+2
      }
      if (used === limit) break
    }
    geo.setDrawRange(0, used)
    index.clearUpdateRanges()
    if (used) index.addUpdateRange(0, used)
    index.needsUpdate = true
  }
  return { geometry: geo, select }
}
