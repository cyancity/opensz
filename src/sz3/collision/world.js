import {plazaBridgeSupport} from '../geo/centralPlazaLayout.js'
import { CollisionGrid } from './grid.js'
import { addLandmarks, addBuildings, addParks } from './architecture.js'
import { addAvenue, addStreet } from './fixtures.js'
import { buildRoute, clearPath } from './routing.js'
export { bridgeHeightAt } from './fixtures.js'

// 福田街景的静态碰撞，1 u = 5 m。首次使用时构建，屋顶场景不挂载碰撞世界。
let world
function getWorld() {
  if (!world) {
    const grid = new CollisionGrid()
    addLandmarks(grid)
    addBuildings(grid)
    addAvenue(grid)
    addStreet(grid)
    addParks(grid)
    world = grid
  }
  return world
}

// foot 为脚底（或相机中心）相对所在路面的高度，站在物件顶面时允许通过。
export function solidAt(x, z, radius = .065, foot = 0) {
  return getWorld().at(x, z, radius, Math.max(0, foot))
}

export function supportAt(x, z, radius = .065, maxFoot = .3) {
  return Math.max(getWorld().at(x,z,radius,maxFoot,true),plazaBridgeSupport(x,z,radius,maxFoot))
}

// 沿线段连续检测细柱与转角。返回首个接触点占线段长度的比例，1 表示可以走到终点。
export function sweepAt(ax, az, bx, bz, radius = .065, foot = 0, endFoot = foot, contact = null) {
  return getWorld().sweep(ax, az, bx, bz, radius, Math.max(0,foot), Math.max(0,endFoot), contact)
}

// Layer 1 is structural. Layer 2 is rideable ground. Walking tests still use both.
export function driveSweep(ax,az,bx,bz,r,contact=null,plants=false){
  return getWorld().sweep(ax,az,bx,bz,r,0,0,contact,plants?2:1)
}

// A vehicle has a roof and a ground contact, unlike a single eye/foot ray.
export function driveCandidates(out,x0,z0,x1,z1,height){
  return getWorld().collect(out,x0,z0,x1,z1,0,height)
}

// 对应 Three 的 rotation.y，输入完整宽度和深度。可在 useEffect 中直接返回注销函数。
export function registerBox({x, z, w, d, height = 1, yaw = 0, base = 0, surface}) {
  if (![x,z,w,d,height,yaw,base].every(Number.isFinite) || w <= 0 || d <= 0 || height <= 0) {
    throw new RangeError('碰撞体的尺寸必须为正数，坐标和角度必须为有限数。')
  }
  const grid = getWorld()
  const s = grid.box(x, z, w, d, base + height, yaw, base)
  // 1 u = 5 m。绿篱按大道内侧花境上限，其余只放行落地的低矮铺装。
  if (base === 0 && (surface === 'planting' ? height <= .205 :
    height <= .06 && (surface === 'curb' || surface === 'shoulder' || surface === 'sidewalk'))) {
    s.rideOver = true
  }
  return () => grid.remove(s)
}

export function nearestOpen(x, z, radius = .065, check = () => true) {
  if (!solidAt(x, z, radius) && check(x,z)) return [x,z]
  // 门口、柱旁先小步移出；出生在大楼内部时可越过整个展馆的短边。
  for (let r = .15; r <= 64; r += r < 2 ? .15 : .5) {
    const samples = Math.min(128, Math.max(16, Math.ceil(6*r/4)*4))
    for (let i = 0; i < samples; i++) {
      const a = i*2*Math.PI/samples
      const u = Math.round((x + r*Math.cos(a))*100) / 100
      const v = Math.round((z + r*Math.sin(a))*100) / 100
      if (!solidAt(u, v, radius) && check(u,v)) return [u,v]
    }
  }
  return [x,z]
}

export function routeClear(sx, sz, tx, tz, radius = .085, extraClear = null) {
  return clearPath(getWorld(), sx, sz, tx, tz, radius, extraClear)
}
export function routeAround(sx, sz, tx, tz, radius = .085, extraClear = null) {
  return buildRoute(getWorld(), sx, sz, tx, tz, radius, extraClear)
}
