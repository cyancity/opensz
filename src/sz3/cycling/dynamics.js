// 共享单车。内部用米、秒、弧度，只有返回的位移换算为场景单位。
const METRES_PER_UNIT = 5
const WHEEL_RADIUS = 0.33
const WHEELBASE = 1.08
const GEAR_RATIO = 2.35
export const CRUISE = 24 / 3.6
export const SPRINT = 33 / 3.6
const PUSH = 1.3
const DEG = Math.PI / 180

export const LIFT_MIN_SPEED = 4 / 3.6
const LIFT_DROP_SPEED = 0.85
const LIFT_DURATION = 0.72
const POP_PEAK = 0.24
const HOLD_THRESHOLD = 0.16
export const WHEELIE_BALANCE = 60 * DEG
export const WHEELIE_MAX = 75 * DEG
export const OVER_BALANCE_WINDOW = 1.0

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const axis = x => Number.isFinite(x) ? clamp(x, -1, 1) : 0
const approach = (x, target, delta) => x + clamp(target - x, -delta, delta)

export function makeRide(yaw = 0) {
  return {
    yaw, speed: 0, turn: 0, lean: 0, lift: 0, wheel: 0, pedal: 0, brake: false,
    pushDelay: 0, liftHeld: false, liftTime: 0,
    liftHold: 0, liftPhase: 0, overTime: 0, liftRecover: false
  }
}

// 前后换向时先停稳，留出短暂停顿再推车，避免低帧率下直接穿过零速。
function advanceSpeed(b, target, sprint, brake, h) {
  const v = b.speed
  const opposing = target * v < 0
  b.pushDelay = Math.max(0, b.pushDelay - h)
  b.brake = brake || opposing
  if (b.brake) {
    b.speed = approach(v, 0, (brake ? 5 : 4) * h)
    if (b.speed === 0 && opposing) b.pushDelay = 0.12
    return false
  }
  if (b.pushDelay > 0) return false

  if (target > v && target > 0) {
    // 踏频接近目标时，蹬踏的加速度逐渐降低。
    const accel = (sprint ? 3.3 : 2.7) * (1 - 0.75 * v / target)
    b.speed = Math.min(target, v + accel * h)
  } else if (target < v && target < 0) {
    b.speed = Math.max(target, v - 1.8 * h)
  } else {
    // 松脚或从冲刺回到巡航时靠滚阻与风阻减速。
    const drag = v < 0 ? 2 : 0.32 + 0.015 * v * v
    b.speed = approach(v, target, drag * h)
  }
  return target > 0 && v <= target
}

function advanceLift(b, effort, sprint, hardBrake, lift, h) {
  let hint = ''
  const softBrake = !hardBrake && b.brake
  if (!lift) {
    b.liftHold = 0
    b.liftRecover = false
    b.overTime = Math.max(0, b.overTime - 4 * h)
  } else {
    b.liftHold += h
  }

  if (hardBrake) {
    // 空格刹车：前轮立刻落下；若短点一下仍有余角，松开后可继续控回。
    b.liftTime = 0
    b.overTime = 0
    b.liftRecover = false
    b.lift = Math.max(0, b.lift - 10 * h)
    if (b.lift === 0) b.liftHold = 0
    return hint
  }

  if (softBrake) {
    // 反踩 / 点 S 轻刹：平滑压低车头，便于高角控回。
    b.liftTime = 0
    b.lift = Math.max(0, b.lift - 3.2 * h)
    if (b.lift <= WHEELIE_BALANCE) b.overTime = Math.max(0, b.overTime - 4 * h)
    return hint
  }

  if (b.speed < LIFT_DROP_SPEED) {
    b.liftTime = 0
    b.overTime = 0
    b.liftRecover = false
    b.lift = Math.max(0, b.lift - 2.0 * h)
    return hint
  }

  if (b.liftRecover) {
    // 超过 60° 的平衡容错窗口耗尽后平滑回落，不翻车摔人。
    b.liftTime = 0
    b.overTime = 0
    b.lift = Math.max(0, b.lift - 1.5 * h)
    if (!sprint && b.lift <= 45 * DEG) b.liftRecover = false
    return hint
  }

  const sustained = lift && (b.liftHold >= HOLD_THRESHOLD || (b.lift > 0.02 && !b.liftTime))
  if (sustained && (effort > 0 || b.lift > 0)) {
    if (effort > 0 && (b.speed >= LIFT_MIN_SPEED || b.lift > 0.05)) {
      b.liftTime = 0
      b.liftPhase += h * (b.lift > WHEELIE_BALANCE ? 6.5 : 4.2)
      if (sprint) {
        // W+C+Shift 继续加力：越过 60° 推向 75° 硬上限，带轻微高角平衡晃动。
        const rate = b.lift < WHEELIE_BALANCE ? 1.6 : 0.44
        const sway = b.lift >= WHEELIE_BALANCE ? Math.sin(b.liftPhase) * 0.08 : 0
        b.lift = clamp(b.lift + (rate + sway) * h, 0, WHEELIE_MAX)
      } else {
        // W+C 稳定保持在约 60°（带轻微前后晃动的平衡感）。
        const target = 59.0 * DEG + Math.sin(b.liftPhase) * 0.9 * DEG
        if (b.lift < target) {
          b.lift = Math.min(target, b.lift + Math.min(1.55, (target - b.lift) * 4.2) * h)
        } else {
          b.lift = Math.max(target, b.lift - 0.55 * h)
        }
      }
    } else if (b.liftTime > LIFT_DURATION / 2) {
      // 滑行中刚按 C 保留一次轻拉小抬的起势，随后因未蹬踏缓慢回落。
      b.liftTime = Math.max(0, b.liftTime - h)
      b.lift = POP_PEAK * Math.sin(Math.PI * b.liftTime / LIFT_DURATION) ** 2
    } else {
      // 只按 C 不蹬踏：缓慢回落，玩家也可借此从高角控回 60° 以内。
      b.liftTime = 0
      b.lift = Math.max(0, b.lift - 0.55 * h)
    }

    if (b.lift > WHEELIE_BALANCE) {
      b.overTime += h
      if (b.overTime >= OVER_BALANCE_WINDOW) {
        b.liftRecover = true
        b.overTime = 0
        hint = 'over'
      }
    } else {
      b.overTime = Math.max(0, b.overTime - 4 * h)
    }
    return hint
  }

  if (b.liftTime > 0) {
    // 短按 C / 中键轮盘点「抬轮」：轻巧小抬一次后落回。
    b.liftTime = Math.max(0, b.liftTime - h)
    b.lift = POP_PEAK * Math.sin(Math.PI * b.liftTime / LIFT_DURATION) ** 2
  } else {
    b.lift = Math.max(0, b.lift - 2.2 * h)
    b.overTime = Math.max(0, b.overTime - 4 * h)
  }
  return hint
}

// yaw 与 sz.yaw 一致，前向为 (sin yaw, cos yaw)，右打把时前进会减小 yaw。
export function stepRide(b, {forward, steer, sprint, brake, lift} = {}, dt) {
  if (!Number.isFinite(dt) || dt <= 0) return {dx: 0, dz: 0, liftHint: ''}
  const effort = axis(forward)
  const steering = axis(steer)
  const hardBrake = !!brake
  const wantLift = !!lift
  const target = effort * (effort < 0 ? PUSH : sprint ? SPRINT : CRUISE)
  const startOpposing = !hardBrake && target * b.speed < 0
  let liftHint = ''
  if (wantLift && !b.liftHeld && !hardBrake && !startOpposing) {
    if (b.speed < LIFT_MIN_SPEED) {
      liftHint = 'slow'
    } else if (!b.liftTime && !b.liftRecover && b.lift < 0.02) {
      b.liftTime = LIFT_DURATION
      b.liftHold = 0
    }
  }
  b.liftHeld = wantLift

  // 15/30/60/120 Hz 共用相同的积分步长，其他帧率也积分完整的帧时间。
  // 极长间隔限制子步数，避免后台恢复时长时间占用主线程。
  const steps = Math.min(1200, Math.ceil(dt * 120))
  const h = dt / steps
  const turnResponse = 1 - Math.exp(-12 * h)
  const leanResponse = 1 - Math.exp(-9 * h)
  let dx = 0, dz = 0
  for (let i = 0; i < steps; i++) {
    const previous = b.speed
    const pedalling = advanceSpeed(b, target, sprint, hardBrake, h)
    const v = (previous + b.speed) / 2
    const metres = v * h
    const stepHint = advanceLift(b, effort, !!sprint, hardBrake, wantLift, h)
    if (stepHint && !liftHint) liftHint = stepHint

    // 高速缩小前叉转角，按轴距求曲率。翘头时转向变弱（不反打），静止时只动把手。
    const limit = Math.atan(0.64 / (1 + v * v / 9))
    const oldTurn = b.turn
    b.turn += (steering * limit - b.turn) * turnResponse
    const steerScale = clamp(1 - 0.8 * b.lift / WHEELIE_BALANCE, 0.18, 1)
    const curvature = Math.tan((oldTurn + b.turn) / 2) / WHEELBASE * steerScale
    const lean = clamp(Math.atan(v * v * curvature / 9.81), -0.26, 0.26)
    b.lean += (lean - b.lean) * leanResponse

    const deltaYaw = -metres * curvature
    const midYaw = b.yaw + deltaYaw / 2
    dx += Math.sin(midYaw) * metres
    dz += Math.cos(midYaw) * metres
    b.yaw += deltaYaw
    const spin = metres / WHEEL_RADIUS
    b.wheel += spin
    if (pedalling) b.pedal += spin / GEAR_RATIO
  }
  return {dx: dx / METRES_PER_UNIT, dz: dz / METRES_PER_UNIT, liftHint}
}

export function hitRide(b, ratio = 0) {
  const keep = clamp(axis(ratio), 0, 1)
  b.speed = keep ? b.speed * keep : 0
  if (b.speed < LIFT_DROP_SPEED) {
    b.liftTime = 0
    b.liftHold = 0
    b.overTime = 0
    b.liftRecover = false
    b.lift = 0
  }
}
