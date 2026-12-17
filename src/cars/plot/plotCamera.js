import { CENTRE_X, SLOTS } from './plotData.js'

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const EMPTY = {}

// 每个角必须落在屏幕可用区域的四个平面内。求出最小距离，避免宽屏和竖屏使用两套轨道。
function fitDistance(slot, midY, dx, dy, halfW, halfH, sy, cy, pitch) {
  const sp = Math.sin(pitch), cp = Math.cos(pitch)
  let distance = 0
  for (let i = 0; i < 3; i++) {
    const x = slot ? 3.76 : i === 2 ? 8.6 : 11.9
    const z = slot ? 3.76 : i === 2 ? 8.3 : 9.9
    const y = (i === 2 ? 6.95 : i === 1 ? 1.25 : 0) - midY
    for (let a = -1; a <= 1; a += 2) for (let b = -1; b <= 1; b += 2) {
      const lateral = a * x * cy - b * z * sy
      const radial = a * x * sy + b * z * cy
      const rise = y * cp - radial * sp
      const depth = radial * cp + y * sp
      distance = Math.max(distance, depth + Math.abs(lateral + dx * depth) / halfW,
        depth + Math.abs(rise + dy * depth) / halfH)
    }
  }
  return distance
}

// 容纳地板、最高的叠墅以及镜头前方的玻璃栏杆。按 HUD 后剩下的矩形计算，
// 不修改 camera.view、filmOffset 或父场景的 near/far，切回展厅时不留镜头偏移。
export function setPlotCamera(camera, size, orbit, options = EMPTY, clean = false) {
  const { width: w, height: h } = size
  if (!(w > 0 && h > 0)) return
  let slot
  for (const s of SLOTS) if (s.id === options.focus) slot = s
  const left = clean ? 0 : clamp(options.left || 0, 0, w * .65)
  const right = clean ? 0 : clamp(options.right || 0, 0, w * .65 - left)
  const top = clean ? 0 : clamp(options.top || 0, 0, h * .65)
  const bottom = clean ? 0 : clamp(options.bottom || 0, 0, h * .65 - top)
  const ratio = (w - left - right) / (h - top - bottom)
  const yaw = orbit.yaw
  let pitch = clamp(orbit.pitch, .25, 1.49)
  const sy = Math.sin(yaw), cy = Math.cos(yaw)
  const fov = clamp(39 + 18 * (1.2 - ratio), 36, 55)
  const tan = Math.tan(fov * Math.PI / 360)
  const dx = (left - right) * tan / h, dy = (bottom - top) * tan / h
  const halfW = (w - left - right) * tan / h
  const halfH = (h - top - bottom) * tan / h
  const midY = slot ? 1.75 : 1.35
  const zoom = clamp(orbit.distance, .52, 1.65) * 1.035
  let distance = fitDistance(slot, midY, dx, dy, halfW, halfH, sy, cy, pitch) * zoom
  // 近处允许平视细节，镜头拉到对街楼群上方时逐渐抬高。考虑手机底部控制栏造成的垂直偏移。
  const t = clamp((distance - 39) / 26, 0, 1)
  const clearance = .25 + Math.max(0, Math.atan(dy)) + t * t * (3 - 2 * t) * .454
  if (pitch < clearance) {
    pitch = clearance
    distance = fitDistance(slot, midY, dx, dy, halfW, halfH, sy, cy, pitch) * zoom
  }
  const sp = Math.sin(pitch), cp = Math.cos(pitch)
  const tx = (slot ? slot.x : CENTRE_X) - distance * (dx * cy - dy * sy * sp)
  const ty = midY - distance * dy * cp
  const tz = (slot ? slot.z : 0) + distance * (dx * sy + dy * cy * sp)
  camera.position.set(tx + distance * sy * cp, ty + distance * sp, tz + distance * cy * cp)
  camera.lookAt(tx, ty, tz)
  if (camera.fov !== fov) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
}
