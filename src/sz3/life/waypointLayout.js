import { Matrix4 } from 'three'
import { solidAt } from '../collision/world.js'
import { streetFloorAt } from '../geo/streetFloor.js'

const LIFT = .008
const SMALL = [.166, .198, 32]
const SIZES = [[.81, .87, 64], [.49, .55, 64], SMALL]

// 拍照和手机镜头由 WorldMarkers 的父组统一隐藏。招牌的距离淡出不影响地面圈。
export const locationRingsVisible = s => !s.portrait && s.camMode !== 'overlook' && s.panel !== 'scenic'

function fitRing(x, z, ground, args, floorAt, blocked) {
  const [inner, outer, segments] = args
  // 一次检查整个圆盘，连两采样点之间的细杆、墙角也要避开。碰撞高度相对脚底。
  if (blocked(x, z, outer)) return null
  const dx = (floorAt(x+outer, z) - floorAt(x-outer, z)) / (2*outer)
  const dz = (floorAt(x, z+outer) - floorAt(x, z-outer)) / (2*outer)
  // 用中心所在层拟合斜面。内外沿与平面相差超过 2 cm，视为跨踏步或断层。
  for (let i = 0; i < segments; i++) {
    const angle = 2*Math.PI*i/segments, c = Math.cos(angle), s = Math.sin(angle)
    const grade = c*dx + s*dz
    if (Math.abs(floorAt(x+outer*c, z+outer*s) - ground - outer*grade) > .004 ||
        Math.abs(floorAt(x+inner*c, z+inner*s) - ground - inner*grade) > .004) return null
  }
  // RingGeometry 的局部 (u,v) 投到 (u,-v)，只改变高度，保持水平净空半径。
  const matrix = new Matrix4().set(
    1, 0, 0, 0,
    dx, -dz, 1, 0,
    0, -1, 0, 0,
    0, 0, 0, 1,
  )
  return { args, matrix }
}

export function locationLayouts(locations, floorAt = streetFloorAt, blocked = solidAt) {
  return locations.map(({id, pos: [x, z]}) => {
    const ground = floorAt(x, z)
    const ring = fitRing(x, z, ground, SMALL, floorAt, blocked)
    if (ring) ring.matrix.setPosition(x, ground + LIFT, z)
    return { id, x, z, ground, ring }
  })
}

function locationClearance(x, z, id, places) {
  const match = id && places.find(p => p.id === id)
  // 路线可能沿用地点 ID 却已换坐标。碰面、任务和地图点也可能只剩最终坐标。
  if (match?.ring && match.x === x && match.z === z) return 0
  let free = Infinity
  for (const p of places) {
    if (p.ring) free = Math.min(free, Math.hypot(p.x-x, p.z-z) - p.ring.args[1])
  }
  return free
}

export function waypointLayout(x, z, id, places, floorAt = streetFloorAt, blocked = solidAt) {
  // 二维目标沿用街面层。不要向上搜索支撑物，否则会把桥下标记吸到高架连廊。
  const ground = floorAt(x, z)
  const clearance = locationClearance(x, z, id, places)
  let soloRing = null, ring = null
  for (const args of SIZES) {
    if (soloRing && args[1] >= clearance) continue
    const candidate = fitRing(x, z, ground, args, floorAt, blocked)
    if (!candidate) continue
    soloRing ??= candidate
    if (args[1] < clearance) {
      ring = candidate
      break
    }
  }
  return { y: ground + LIFT, ring, soloRing }
}
