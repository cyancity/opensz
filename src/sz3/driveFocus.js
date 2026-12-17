// 汽车追尾。每台相机持有一个状态，只有镜臂在车身局部坐标内缓动。
// speed 为 m/s，位置和碰撞查询均为场景单位 u，时间为秒。
import {impactKick} from './motoring/impact.js'
import {boomY,createBoom,fitBoom} from './motoring/followClearance.js'
import {BASE_FOV, createSpeedLens, damp, pulse, stepSpeedLens} from './motoring/speedLens.js'
export {BASE_FOV}
export const M2U = 0.2
const minAngle = .045, maxAngle = 1.15
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a))

export function createDriveFocus() {
  return {
    ...createSpeedLens(),
    vehicle: null, zoom: 0, lift: 0, probeIn: 0, highFor: 0, arm: 0, hold: 0,
    hit: 0, strength: 0, touching: false, seated: false, clearArm: 0, slipView: 0,
    chaseYaw: 0, lastYaw: 0,
    x: 0, y: 0, z: 0, lookX: 0, lookY: 0, lookZ: 0, boom:createBoom(),
  }
}

function effects(f, v, dt, quiet, fresh) {
  const impact = Math.min(1, v.impact || 0)
  if (fresh || quiet) {
    f.hit = f.strength = 0
    f.touching = impact > 0.08
  }
  // 物理层会持续刷新顶墙时的 impact，只在进入碰撞时触发一次。
  if (impact < 0.04) f.touching = false
  if (!f.touching && impact > 0.08) {
    f.touching = true
    f.hit = 0.16
    f.strength = impact
  }
  stepSpeedLens(f, v, dt, quiet, fresh)
  if (quiet) return 0
  f.hit = Math.max(0, f.hit - dt)
  return v.spec ? impactKick(v) : 0.027 * f.strength * pulse(0.16 - f.hit, 0.035, 0.16)
}

// 两个视角共用速度状态。驾驶席不执行车外镜臂的碰撞、升降和环视。
// 返回车外时只重置镜臂，不能把正在加速的同一辆车视作一次新起步。
export function stepSeatBoost(f, v, dt, reduced) {
  const fresh = f.vehicle !== v
  f.vehicle = v
  f.seated = true
  const d = v.paused ? 0 : Math.min(0.05, Math.max(0, dt))
  effects(f, v, d, reduced || v.paused, fresh)
  return f.fov - BASE_FOV
}

export function stepDriveFocus(f, v, dt, far, reduced, blockedByTraffic, sweepAt, look) {
  const changed = f.vehicle !== v
  const fresh = changed || f.seated
  f.vehicle = v
  f.seated = false
  const d = v.paused ? 0 : Math.min(0.05, Math.max(0, dt))
  const kick = effects(f, v, d, reduced || v.paused, changed)
  const x = v.x * M2U
  const y = (v.y || 0) * M2U + (v.groundY || 0)
  const z = v.z * M2U
  // 环视先旋转探测方向，下面仍用同一根镜臂做高车和墙体检测。
  // 在世界系平滑追车朝向：抓地转弯保持约 0.12 s 紧跟滞后；漂移时柔和偏向车头与速度方向之间，
  // 限制总偏角在约 20° 以内（减少动态模式更稳），收车时 0.5 s 内无超调回正。
  const vYaw = v.yaw || 0
  const slide = v.drifting ? 1 : v.speed > 2.2 ? Math.max(0, Math.min(1, v.powerSlide || 0)) : 0
  const drift = slide ? wrapAngle(v.driftAngle || 0) : 0
  const maxSlip = reduced ? 0.14 : 0.23
  const slipGain = reduced ? 0.24 : 0.44
  const slipTarget = drift ? maxSlip * Math.tanh((drift * slipGain * slide) / maxSlip) : 0
  const targetYaw = wrapAngle(vYaw - slipTarget)
  const teleported = !fresh && Math.abs(wrapAngle(vYaw - f.lastYaw)) > 1.0
  if (fresh || teleported) {
    f.chaseYaw = targetYaw
  } else if (d > 0) {
    const baseRate = reduced ? 10 : 8
    const prevOff = Math.abs(wrapAngle(vYaw - f.chaseYaw))
    const knee = reduced ? 0.14 : 0.24
    const span = reduced ? 0.07 : 0.11
    const excess = Math.max(0, Math.min(1, (prevOff - knee) / span))
    const rate = baseRate * (1 + 1.6 * excess * excess)
    const err = wrapAngle(targetYaw - f.chaseYaw)
    f.chaseYaw = wrapAngle(targetYaw - damp(err, 0, rate, d))
    const maxOffset = reduced ? 0.21 : 0.349
    const totalOff = wrapAngle(vYaw - f.chaseYaw)
    if (Math.abs(totalOff) > maxOffset) {
      f.chaseYaw = wrapAngle(vYaw - Math.sign(totalOff) * maxOffset)
    }
  }
  f.lastYaw = vYaw
  f.slipView = wrapAngle(vYaw - f.chaseYaw)
  const yaw = f.chaseYaw + (look?.yaw || 0)
  const sx = Math.sin(yaw)
  const sz = Math.cos(yaw)
  const zoom = far ? 1 : 0
  if (fresh) {
    f.highFor = f.probeIn = f.lift = f.hold = 0
    f.zoom = zoom
  }
  const extended = f.arm === f.clearArm
  f.zoom = reduced ? zoom : damp(f.zoom, zoom, 9, d)
  let dist = 1.68 + 0.92 * f.zoom + f.reach

  // 高车短暂漏检时保持抬高，离开后慢降。近远档共用同一套遮挡状态。
  f.highFor = Math.max(0, f.highFor - d)
  f.probeIn -= d
  if (f.probeIn <= 0) {
    f.probeIn = 0.075
    if (blockedByTraffic(x - sx * 0.82, z - sz * 0.82, 0.18, 0.34) ||
        blockedByTraffic(x - sx * dist, z - sz * dist, 0.22, 0.52)) {
      f.highFor = 0.48
    }
  }
  const high = f.highFor > 0
  f.lift = damp(f.lift, high ? 0.82 : 0, high ? 14 : 7, d)
  let height = 0.83 + 0.39 * f.zoom + f.lift - f.drop
  if (look) {
    // 用缓动后的空场镜臂确定上下限。墙体缩臂和撞击抖动不改变观察输入。
    const base = Math.atan2(height - .33, dist)
    look.limitPitch?.(base - maxAngle, base - minAngle)
    if (look.pitch) {
      const radius = Math.hypot(dist, height - .33)
      const angle = Math.max(minAngle, Math.min(maxAngle, base - look.pitch))
      dist = radius * Math.cos(angle)
      height = .33 + radius * Math.sin(angle)
    }
  }
  f.clearArm = dist

  // 墙体硬限位必须当帧生效。短暂丢失命中先保持，再平缓伸出镜臂。
  // 把安全余量也计入探测长度，刚碰到射线末端时不会突然跳近 0.085u。
  const b=f.boom
  fitBoom(b,sweepAt,x,z,sx,sz,dist,height,high,d,fresh)
  const limit=b.limit
  if (fresh || extended || limit <= f.arm) {
    f.arm = limit
    f.hold = limit < dist ? 0.16 : 0
  } else {
    f.hold = Math.max(0, f.hold - d)
    if (!f.hold) f.arm = damp(f.arm, limit, 6, d)
  }

  // 跟随车身原点，侧滑时镜头向实际行进方向偏转。冲击只沿竖直方向轻推一次。
  f.x = x - b.sx * f.arm
  f.y = y + boomY(b,f.arm,kick)
  f.z = z - b.sz * f.arm
  f.lookX = x + b.sx * f.arm * 0.5
  f.lookY = y + 0.235
  f.lookZ = z + b.sz * f.arm * 0.5
  return f
}
