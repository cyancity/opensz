import {METERS_PER_U, SCENE_BOUNDS} from '../geo/scale.js'
import {rectangleBoundary} from './geometry.js'

export const sceneBoundary = rectangleBoundary(SCENE_BOUNDS)

// 纯查询。area 取 buildBoundary 的结果，未加载或失败时传 null。
// x、z 为街景坐标 u，边上算内侧。distanceM 始终非负，(nx,nz) 指向区外。
// 仅供街景提示，不替代地形、碰撞或合法落点判断。车辆米制坐标先除以 METERS_PER_U。
export function queryBoundary(area,x,z) {
  const hit = (area ?? sceneBoundary).nearest(x,z)
  if (!hit) return null
  const {inside,distance,nx,nz} = hit
  return {inside, distanceM: distance*METERS_PER_U, nx, nz}
}
