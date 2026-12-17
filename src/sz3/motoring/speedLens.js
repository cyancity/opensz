// 车外和驾驶席共用。只读动力层的帧末状态，不改车速、换挡或观察方向。
export const BASE_FOV = 55

export function createSpeedLens() {
  return {
    fov: BASE_FOV, pull: 0, surge: 0, wide: 0, reach: 0, drop: 0,
    speedPulse: 0, gas: false, coast: 0, launch: 0, boosted: false,
    launching: false, slideHold: 0, lastGear: 0, lastRev: 0, shiftTime: 0, shiftDepth: 0,
    pulseGain: 0,
  }
}

export function damp(value, target, rate, dt) {
  if (value === target) return target
  const delta = (value - target) * Math.exp(-rate * dt)
  return Math.abs(delta) < 1e-5 ? target : target + delta
}

function smooth(t) {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

// 单峰包络，起止斜率都为零，到期后严格归零。
export function pulse(time, peak, end) {
  return time < peak ? smooth(time / peak) : smooth((end - time) / (end - peak))
}

// 仅在前进挡实际改变时采样一次。升挡卸载，降挡对转速，拨片反馈略重。
// 与实际断油时长解耦，避免短断油被物理子步吞掉或长断油带动镜臂往复。
function shiftDip(f, v, dt, rev, demand, sport, blocked) {
  const gear = v.gear || 0
  if (blocked || v.spec?.electric) {
    f.shiftTime = 0
  } else if (gear > 0 && f.lastGear > 0 && gear !== f.lastGear) {
    const up = gear > f.lastGear
    // 物理子步结束时已是新挡转速。升挡看断油前，降挡看补油后。
    const lift = (sport ? 1.85 : 1.05) * (v.manual ? 1.25 : 1)
    f.shiftDepth = demand * (up ? f.lastRev * lift : rev * (v.manual ? 0.4 : 0.18))
    f.shiftTime = f.shiftDepth > 0 ? 0.21 : 0
  }
  f.lastGear = gear
  f.lastRev = rev
  f.shiftTime = Math.max(0, f.shiftTime - dt)
  return f.shiftDepth * pulse(0.21 - f.shiftTime, 0.075, 0.21)
}

export function stepSpeedLens(f, v, dt, quiet, fresh) {
  const speed = Number.isFinite(v.speed) ? Math.max(0, v.speed) : 0
  const sport = v.spec?.id === 'gpt-992-gt3'
  const launching = v.launchDrive > 0
  const throttle = Math.max(0, Math.min(1, v.throttle || 0))
  if (fresh || quiet) {
    f.pull = f.surge = f.wide = f.reach = f.drop = f.speedPulse = 0
    f.launch = f.pulseGain = f.slideHold = f.shiftTime = f.shiftDepth = 0
    f.lastRev = 0
    f.fov = BASE_FOV
    f.boosted = false
    f.lastGear = v.gear || 0
    f.launching = launching
    f.gas = speed > 0 && throttle > 0.5
    f.coast = f.gas ? 0 : 0.15
  }
  if (quiet) return

  // 短暂回正或手刹松开仍视为同一次漂移。记录真实油门，出弯不补发冲刺。
  const sliding = v.drifting || v.powerSlide > 0 || v.kick > 0 || (v.handbrake && speed > 4)
  // 先保持 0.35 秒，再用 0.25 秒逐渐恢复对油门和车速的响应。
  f.slideHold = sliding ? 0.6 : Math.max(0, f.slideHold - dt)
  const drift = f.slideHold > 0.25
  const response = smooth(1 - f.slideHold / 0.25)
  const blocked = f.touching || v.brake || v.handbrake || v.launchHold > 0
  // 低速只让车速改变取景。即使一挡逼近红线，40 km/h 内也不响应点油。
  const ratio = v.engineRpm / v.spec?.redline
  const rev = Number.isFinite(ratio) ? smooth((ratio - 0.62) / 0.18) : 0
  const demand = blocked || !(v.gear > 0) ? 0 :
    smooth((speed * 3.6 - 40) / 10) * smooth((throttle - 0.35) / 0.5)
  const pedal = rev * demand
  const gas = speed > 0 && throttle > (f.gas ? 0.25 : 0.5)
  const cutting = !v.spec?.electric && v.shiftLeft > 0
  const dip = shiftDip(f, v, dt, rev, demand, sport, drift || blocked || !speed)
  // 两秒蓄力由变速箱判定。松刹后的 launchDrive 上升沿是低速唯一例外。
  const release = launching && !f.launching
  const punch = pedal > 0 && gas && !f.gas && f.coast >= 0.14 && !f.launch && !launching
  if (drift || blocked || cutting || f.shiftTime || (!gas && !release)) {
    f.launch = 0
  } else if (release || punch) {
    f.boosted = release
    f.pulseGain = release ? 1 : pedal
    f.launch = release ? 0.62 : 0.48
  }
  f.launching = launching
  f.gas = gas
  f.coast = gas || drift || cutting || (blocked && speed > 0) ? 0 : Math.min(0.15, f.coast + dt)
  f.launch = Math.max(0, f.launch - dt)
  f.speedPulse = f.pulseGain * (f.boosted ? pulse(0.62 - f.launch, 0.12, 0.62) : pulse(0.48 - f.launch, 0.1, 0.48))
  f.surge = Math.max(f.speedPulse, damp(f.surge, 0, drift ? 7 : 17, dt))

  const wide = sport ? 9.5 * smooth(speed / 36) : 9 * smooth(speed / 46)
  f.wide = fresh ? wide : damp(f.wide, wide, 3 + 9 * response, dt)
  const accel = Math.max(0, Math.min(1, (v.lastAccel ?? (sport ? 8 : 0)) / (sport ? 8 : 4)))
  const load = pedal * (sport ? 0.35 + 0.65 * accel : accel)
  // 漂移期间锁住牵引增量；换挡时由单峰反馈代替瞬时加速度落差。
  if (drift && speed > 0) {
    f.pull = Math.min(f.pull, speed / 4)
  } else if (cutting && demand) {
    f.pull = damp(f.pull, 0, 0.65, dt)
  } else {
    const rate = f.shiftTime && demand && load < f.pull ? 6 : sport && load > f.pull ? 21 : 14
    f.pull = damp(f.pull, load, rate * response, dt)
  }
  const push = f.surge * (f.boosted ? 5.5 : sport ? 2.5 : 3.4)
  const traction = Math.max((sport ? 2.4 : 1.25) * f.pull, push)
  const boost = Math.min(11.5, f.wide + traction)
  f.fov = BASE_FOV + Math.max(0, boost - dip)
  if (sport) {
    f.reach = damp(f.reach, 0.0115 * boost, 12, dt)
    f.drop = damp(f.drop, 0.055 * smooth(speed / 24), 9, dt)
  }
}
