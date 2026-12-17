import {drive} from '../../drive/store.js'
import {makeLookCurve, radiansForDrag, tiltPitch} from '../../perf/look.js'

const circle = 2 * Math.PI
const minPitch = -.72, maxPitch = .60

// 仅记录观察方向，不改车身 yaw 或车辆控制。输入事件即时生效；无人输入
// 一小段时间后才回正。按住右键可越过 ±π 多圈，松手沿最短弧线回正。
export function createDriverLook(inSeat=()=>false) {
  const curve = makeLookCurve()
  const view = {yaw:0, pitch:0}
  let pitch = 0, low = minPitch, high = maxPitch
  let held = false, wait = 0, elapsed = 0, fromYaw = 0, fromPitch = 0, duration = 0

  // 本帧采样可供多个机位读取。只校正下一次输入的起点，不改采样值。
  function limitPitch(min, max) {
    low = Math.max(low, min)
    high = Math.min(high, max)
    const visible = Math.max(low, Math.min(high, pitch))
    if (visible === pitch) return
    // 回正途中切换机位时，同步缩短剩余行程，避免下一帧弹回。
    if (elapsed) fromPitch *= visible / pitch
    pitch = visible
  }
  Object.defineProperty(view, 'limitPitch', {value:limitPitch})

  function reset() {
    held = false
    view.yaw = view.pitch = pitch = elapsed = wait = 0
    low = minPitch
    high = maxPitch
    curve.reset()
  }
  function start() {
    held = true
    elapsed = wait = 0
    curve.reset()
  }
  function end() {
    held = false
    elapsed = wait = 0
  }
  function move(dx, dy, touch = false) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || !(dx || dy)) return
    const gain = curve.sample(dx, dy, performance.now(), touch)*(inSeat()?.58:1)
    const yaw = view.yaw - radiansForDrag(dx, touch, gain)
    view.yaw = yaw - Math.round(yaw / circle) * circle
    // 追尾镜臂往往比座舱更早碰到限位，减速带必须跟随当前可用范围。
    pitch = tiltPitch(pitch, -radiansForDrag(dy, touch, gain, true), low, high)
    elapsed = 0
    wait = held ? 0 : .65
  }
  function step(dt, reduced = false) {
    // 外部镜头每帧按当前镜臂重新给出范围，座舱不受上一帧的限位影响。
    low = minPitch
    high = maxPitch
    view.pitch = pitch
    if (held || !(view.yaw || pitch)) return view
    let delta = Math.min(.1, Math.max(0, dt))
    if (wait) {
      const used = Math.min(wait, delta)
      wait -= used
      delta -= used
    }
    if (delta <= 0) return view
    if (elapsed === 0) {
      fromYaw = view.yaw
      fromPitch = pitch
      duration = .29 + .095 * Math.max(Math.abs(fromYaw), Math.abs(fromPitch))
    }
    const t = Math.min(1, (elapsed += delta) / (reduced ? .2 : duration))
    const remaining = 1 - t * t * (3 - 2 * t)
    view.yaw = remaining ? fromYaw * remaining : 0
    view.pitch = pitch = remaining ? fromPitch * remaining : 0
    return view
  }
  return {start, end, move, reset, step}
}

export const driverLook = createDriverLook(()=>drive.carView==='seat')
