import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { advancePowertrain, VEHICLE_SPECS } from '../drive/powertrain.js'
import { advanceVehicleFrame, createVehicleState } from '../drive/physics.js'
import { BASE_FOV, M2U, createDriveFocus, stepDriveFocus } from './driveFocus.js'
import { responsiveFov } from './touch/fov.js'

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const deg = r => r * 180 / Math.PI
const clear = () => 1
const empty = () => false

function sampleView(f, v, aspect = 16 / 9, mobile = false) {
  const cam = new PerspectiveCamera(responsiveFov(f.fov, aspect, mobile), aspect, 0.045, 480)
  cam.position.set(f.x, Math.max(0.1, f.y), f.z)
  cam.lookAt(f.lookX, f.lookY, f.lookZ)
  cam.updateMatrixWorld()
  const cx = v.x * M2U
  const cy = (v.y || 0) * M2U + (v.groundY || 0)
  const cz = v.z * M2U
  const center = new Vector3(cx, cy + 0.13, cz).project(cam)
  const hl = (v.spec?.length || 4.5) * M2U * 0.5
  const hw = (v.spec?.width || 1.85) * M2U * 0.5
  const sy = Math.sin(v.yaw), cyaw = Math.cos(v.yaw)
  let maxCornerX = 0
  for (const l of [-hl, hl]) {
    for (const w of [-hw, hw]) {
      const p = new Vector3(cx + sy * l + cyaw * w, cy + 0.13, cz + cyaw * l - sy * w).project(cam)
      maxCornerX = Math.max(maxCornerX, Math.abs(p.x))
    }
  }
  const camYaw = Math.atan2(f.lookX - f.x, f.lookZ - f.z)
  return {
    centerX: center.x,
    centerY: center.y,
    maxCornerX,
    camYaw,
    arm: Math.hypot(f.x - cx, f.z - cz),
    dist3d: Math.hypot(f.x - cx, f.y - cy, f.z - cz),
  }
}

function measureTrajectory(hz = 60, reduced = false) {
  const dt = 1 / hz
  const spec = VEHICLE_SPECS['gpt-992-gt3']

  // 1. 直行加速（静止全油门 4 s）
  const straight = (() => {
    const v = {
      spec, x: 0, y: 0, z: 0, groundY: 0.055, yaw: 0, velYaw: 0,
      speed: 0, gear: 1, shiftLeft: 0, throttle: 1, brake: 0, condition: 100,
      drifting: false, driftAngle: 0,
    }
    const f = createDriveFocus()
    stepDriveFocus(f, v, dt, false, reduced, empty, clear)
    let minArm = Infinity, maxArm = -Infinity
    let minD3 = Infinity, maxD3 = -Infinity
    let minFov = Infinity, maxFov = -Infinity
    let maxCenterX = 0, minCenterY = Infinity, maxCenterY = -Infinity
    for (let i = 0; i < hz * 4; i++) {
      advancePowertrain(v, dt)
      v.z += v.speed * dt
      stepDriveFocus(f, v, dt, false, reduced, empty, clear)
      const p = sampleView(f, v)
      minArm = Math.min(minArm, p.arm)
      maxArm = Math.max(maxArm, p.arm)
      minD3 = Math.min(minD3, p.dist3d)
      maxD3 = Math.max(maxD3, p.dist3d)
      minFov = Math.min(minFov, f.fov)
      maxFov = Math.max(maxFov, f.fov)
      maxCenterX = Math.max(maxCenterX, Math.abs(p.centerX))
      minCenterY = Math.min(minCenterY, p.centerY)
      maxCenterY = Math.max(maxCenterY, p.centerY)
    }
    return {
      endKmh: v.speed * 3.6,
      armMin: minArm,
      armMax: maxArm,
      armDelta: maxArm - minArm,
      dist3dDelta: maxD3 - minD3,
      fovDelta: maxFov - minFov,
      maxCenterX,
      minCenterY,
      maxCenterY,
    }
  })()

  // 2. 60 km/h 打满方向抓地入弯 + 回正
  const gripTurn = (() => {
    const speed = 60 / 3.6
    const yawRate = 13 / speed
    const gripSlip = 2 * Math.PI / 180
    const v = {
      spec, x: 0, y: 0, z: 0, groundY: 0.055, yaw: 0, velYaw: 0,
      speed, gear: 2, engineRpm: 4500, throttle: 0.5, brake: 0, condition: 100,
      drifting: false, driftAngle: 0, lastAccel: 0,
    }
    const f = createDriveFocus()
    for (let i = 0; i < hz; i++) {
      v.z += speed * dt
      stepDriveFocus(f, v, dt, false, reduced, empty, clear)
    }
    let steadyNoseLag = 0, steadyVelLag = 0, prevLag = 0, reversals = 0
    let minArm = Infinity, maxArm = -Infinity
    let maxCenterX = 0, maxCornerDesk = 0, maxCornerPort = 0
    let minCenterY = Infinity, maxCenterY = -Infinity
    for (let i = 1; i <= hz * 2.5; i++) {
      v.yaw = wrap(v.yaw + yawRate * dt)
      v.driftAngle = gripSlip
      v.velYaw = wrap(v.yaw - v.driftAngle)
      v.x += Math.sin(v.velYaw) * speed * dt
      v.z += Math.cos(v.velYaw) * speed * dt
      stepDriveFocus(f, v, dt, false, reduced, empty, clear)
      const p = sampleView(f, v, 16 / 9, false)
      const pp = sampleView(f, v, 375 / 812, true)
      steadyNoseLag = wrap(v.yaw - p.camYaw)
      steadyVelLag = wrap(v.velYaw - p.camYaw)
      if (i > 2 && steadyNoseLag < prevLag - 1e-6) reversals++
      prevLag = steadyNoseLag
      minArm = Math.min(minArm, p.arm)
      maxArm = Math.max(maxArm, p.arm)
      maxCenterX = Math.max(maxCenterX, Math.abs(p.centerX))
      minCenterY = Math.min(minCenterY, p.centerY)
      maxCenterY = Math.max(maxCenterY, p.centerY)
      maxCornerDesk = Math.max(maxCornerDesk, p.maxCornerX)
      maxCornerPort = Math.max(maxCornerPort, pp.maxCornerX)
    }
    const startLag = Math.abs(steadyNoseLag)
    let decayTau = null, overshoot = 0
    v.driftAngle = 0
    for (let i = 1; i <= hz; i++) {
      v.velYaw = v.yaw
      v.x += Math.sin(v.velYaw) * speed * dt
      v.z += Math.cos(v.velYaw) * speed * dt
      stepDriveFocus(f, v, dt, false, reduced, empty, clear)
      const p = sampleView(f, v)
      const lag = wrap(v.yaw - p.camYaw)
      if (lag < -1e-6) overshoot = Math.max(overshoot, Math.abs(deg(lag)))
      if (startLag > 1e-4 && decayTau == null && Math.abs(lag) <= startLag * Math.exp(-1)) {
        decayTau = i * dt
      }
    }
    return {
      steadyNoseLagDeg: deg(steadyNoseLag),
      tauNoseRampS: steadyNoseLag / yawRate,
      tauNoseDecayS: decayTau ?? 0,
      steadyVelLagDeg: deg(steadyVelLag),
      tauVelRampS: steadyVelLag / yawRate,
      reversals,
      overshootDeg: overshoot,
      armDelta: maxArm - minArm,
      maxCenterX,
      minCenterY,
      maxCenterY,
      maxCornerDesk,
      maxCornerPort,
    }
  })()

  // 3. 漂移角 30° 稳态画圈 & 4. 漂移中突然松键收车
  const { driftCircle, recovery } = (() => {
    const speed = 45 / 3.6
    const yawRate = 0.85
    const driftRad = 30 * Math.PI / 180
    const v = {
      spec, x: 0, y: 0, z: 0, groundY: 0.055, yaw: 0, velYaw: 0,
      speed, gear: 2, engineRpm: 6500, throttle: 0.9, brake: 0, condition: 100,
      drifting: false, driftAngle: 0, lastAccel: 0,
    }
    const f = createDriveFocus()
    for (let i = 0; i < hz; i++) {
      v.z += speed * dt
      stepDriveFocus(f, v, dt, false, reduced, empty, clear)
    }
    const offsets = []
    let maxOffset = 0, reversals = 0
    let minArm = Infinity, maxArm = -Infinity
    let maxCenterX = 0, maxCornerDesk = 0, maxCornerPort = 0
    let minCenterY = Infinity, maxCenterY = -Infinity
    for (let i = 1; i <= hz * 3; i++) {
      v.drifting = true
      v.driftAngle = driftRad
      v.yaw = wrap(v.yaw + yawRate * dt)
      v.velYaw = wrap(v.yaw - v.driftAngle)
      v.x += Math.sin(v.velYaw) * speed * dt
      v.z += Math.cos(v.velYaw) * speed * dt
      stepDriveFocus(f, v, dt, false, reduced, empty, clear)
      const p = sampleView(f, v, 16 / 9, false)
      const pp = sampleView(f, v, 375 / 812, true)
      const noseOff = wrap(v.yaw - p.camYaw)
      if (offsets.length && noseOff < offsets.at(-1) - 1e-6) reversals++
      offsets.push(noseOff)
      maxOffset = Math.max(maxOffset, Math.abs(noseOff))
      minArm = Math.min(minArm, p.arm)
      maxArm = Math.max(maxArm, p.arm)
      maxCenterX = Math.max(maxCenterX, Math.abs(p.centerX))
      minCenterY = Math.min(minCenterY, p.centerY)
      maxCenterY = Math.max(maxCenterY, p.centerY)
      maxCornerDesk = Math.max(maxCornerDesk, p.maxCornerX)
      maxCornerPort = Math.max(maxCornerPort, pp.maxCornerX)
    }
    const steadyNose = offsets.at(-1)
    const steadyVel = driftRad - steadyNose
    const entryIdx = offsets.findIndex(a => a >= steadyNose * (1 - Math.exp(-1)))
    const entryTauS = entryIdx >= 0 ? (entryIdx + 1) * dt : 0

    // 4. 突然松键收车
    v.drifting = false
    v.driftAngle = 0
    v.throttle = 0
    const startOff = Math.abs(steadyNose)
    let tauRecS = null, settle2DegS = null, settle1DegS = null, at050Deg = 0
    let overshootDeg = 0, recReversals = 0, prevOff = steadyNose
    let rMinArm = Infinity, rMaxArm = -Infinity, rMaxCenterX = 0
    for (let i = 1; i <= hz * 1.5; i++) {
      v.velYaw = v.yaw
      v.x += Math.sin(v.velYaw) * speed * dt
      v.z += Math.cos(v.velYaw) * speed * dt
      stepDriveFocus(f, v, dt, false, reduced, empty, clear)
      const p = sampleView(f, v)
      const off = wrap(v.yaw - p.camYaw)
      const offDeg = Math.abs(deg(off))
      if (off < -1e-6) overshootDeg = Math.max(overshootDeg, offDeg)
      if (off > prevOff + 1e-6) recReversals++
      prevOff = off
      if (tauRecS == null && Math.abs(off) <= startOff * Math.exp(-1)) tauRecS = i * dt
      if (settle2DegS == null && offDeg <= 2) settle2DegS = i * dt
      if (settle1DegS == null && offDeg <= 1) settle1DegS = i * dt
      if (i === Math.round(hz * 0.5)) at050Deg = offDeg
      rMinArm = Math.min(rMinArm, p.arm)
      rMaxArm = Math.max(rMaxArm, p.arm)
      rMaxCenterX = Math.max(rMaxCenterX, Math.abs(p.centerX))
    }

    return {
      driftCircle: {
        steadyNoseOffsetDeg: deg(steadyNose),
        steadyVelOffsetDeg: deg(steadyVel),
        maxNoseOffsetDeg: deg(maxOffset),
        entryTauS,
        reversals,
        armDelta: maxArm - minArm,
        maxCenterX,
        minCenterY,
        maxCenterY,
        maxCornerDesk,
        maxCornerPort,
      },
      recovery: {
        tauRecS: tauRecS ?? 0,
        settle2DegS: settle2DegS ?? Infinity,
        settle1DegS: settle1DegS ?? Infinity,
        at050Deg,
        overshootDeg,
        reversals: recReversals,
        armDelta: rMaxArm - rMinArm,
        maxCenterX: rMaxCenterX,
      },
    }
  })()

  return { straight, gripTurn, driftCircle, recovery }
}

test('四段合成轨迹：抓地紧跟、漂移居中不晃、收车半秒回正、加速不橡皮筋', t => {
  for (const hz of [30, 60, 120]) {
    const m = measureTrajectory(hz, false)
    if (hz === 60) {
      t.diagnostic('60Hz normal ' + JSON.stringify({
        straight: {
          armDelta: +m.straight.armDelta.toFixed(4),
          dist3dDelta: +m.straight.dist3dDelta.toFixed(4),
          fovDelta: +m.straight.fovDelta.toFixed(2),
          centerY: [+m.straight.minCenterY.toFixed(3), +m.straight.maxCenterY.toFixed(3)],
        },
        gripTurn: {
          noseLagDeg: +m.gripTurn.steadyNoseLagDeg.toFixed(2),
          tauNoseRampS: +m.gripTurn.tauNoseRampS.toFixed(4),
          tauNoseDecayS: +m.gripTurn.tauNoseDecayS.toFixed(4),
          tauVelRampS: +m.gripTurn.tauVelRampS.toFixed(4),
          overshootDeg: +m.gripTurn.overshootDeg.toFixed(3),
          maxCenterX: +m.gripTurn.maxCenterX.toFixed(4),
        },
        driftCircle: {
          noseOffsetDeg: +m.driftCircle.steadyNoseOffsetDeg.toFixed(2),
          velOffsetDeg: +m.driftCircle.steadyVelOffsetDeg.toFixed(2),
          maxOffsetDeg: +m.driftCircle.maxNoseOffsetDeg.toFixed(2),
          entryTauS: +m.driftCircle.entryTauS.toFixed(4),
          maxCenterX: +m.driftCircle.maxCenterX.toFixed(4),
          maxCornerPort: +m.driftCircle.maxCornerPort.toFixed(3),
        },
        recovery: {
          tauRecS: +m.recovery.tauRecS.toFixed(4),
          settle2DegS: +m.recovery.settle2DegS.toFixed(4),
          settle1DegS: +m.recovery.settle1DegS.toFixed(4),
          at050Deg: +m.recovery.at050Deg.toFixed(2),
          overshootDeg: +m.recovery.overshootDeg.toFixed(3),
        },
      }))
    }
    // 1. 直行加速：轻微拉远 + FOV 体现速度感，无橡皮筋，车保持居中偏下
    assert.ok(m.straight.armDelta > 0.08 && m.straight.armDelta < 0.14)
    assert.ok(m.straight.fovDelta > 8 && m.straight.fovDelta <= 11.5)
    assert.ok(m.straight.maxCenterX < 1e-4)
    assert.ok(m.straight.minCenterY > -0.45 && m.straight.maxCenterY < -0.1)

    // 2. 抓地转弯：滞后时间常数在 0.10 ~ 0.15 s，单调无超调不晃
    assert.ok(m.gripTurn.tauNoseRampS >= 0.10 && m.gripTurn.tauNoseRampS <= 0.15)
    assert.ok(m.gripTurn.tauNoseDecayS >= 0.10 && m.gripTurn.tauNoseDecayS <= 0.15)
    assert.equal(m.gripTurn.reversals, 0)
    assert.equal(m.gripTurn.overshootDeg, 0)
    assert.ok(m.gripTurn.armDelta < 0.01)
    assert.ok(m.gripTurn.maxCenterX < 1e-4 && m.gripTurn.maxCornerPort < 0.5)

    // 3. 30° 漂移画圈：居中于车头与速度方向之间，偏角 <= 20°，单调平滑不来回摆
    assert.ok(m.driftCircle.steadyNoseOffsetDeg >= 10 && m.driftCircle.steadyNoseOffsetDeg <= 19)
    assert.ok(m.driftCircle.steadyVelOffsetDeg >= 10 && m.driftCircle.steadyVelOffsetDeg <= 20)
    assert.ok(m.driftCircle.maxNoseOffsetDeg <= 20)
    assert.equal(m.driftCircle.reversals, 0)
    assert.ok(m.driftCircle.armDelta < 0.01)
    assert.ok(m.driftCircle.maxCenterX < 1e-4 && m.driftCircle.maxCornerPort < 0.72)
    assert.ok(m.driftCircle.minCenterY > -0.45 && m.driftCircle.maxCenterY < -0.1)

    // 4. 突然松键收车：0.5 s 内平稳回正至 1° 以内，无超调、无摆动
    assert.ok(m.recovery.settle1DegS <= 0.45)
    assert.ok(m.recovery.at050Deg < 0.5)
    assert.equal(m.recovery.overshootDeg, 0)
    assert.equal(m.recovery.reversals, 0)
    assert.ok(m.recovery.maxCenterX < 1e-4)
  }
})

test('减少动态效果时取景更稳：零拉伸、更小漂移偏角、更快回正', t => {
  const normal = measureTrajectory(60, false)
  const reduced = measureTrajectory(60, true)
  t.diagnostic('60Hz reduced ' + JSON.stringify({
    straightArmDelta: +reduced.straight.armDelta.toFixed(4),
    gripTauS: +reduced.gripTurn.tauNoseRampS.toFixed(4),
    driftOffsetDeg: +reduced.driftCircle.steadyNoseOffsetDeg.toFixed(2),
    recovery1DegS: +reduced.recovery.settle1DegS.toFixed(4),
  }))
  assert.ok(reduced.straight.armDelta < 1e-12)
  assert.equal(reduced.straight.fovDelta, 0)
  assert.ok(reduced.gripTurn.steadyNoseLagDeg < normal.gripTurn.steadyNoseLagDeg)
  assert.ok(reduced.driftCircle.steadyNoseOffsetDeg > 5 &&
    reduced.driftCircle.steadyNoseOffsetDeg < normal.driftCircle.steadyNoseOffsetDeg * 0.75)
  assert.ok(reduced.driftCircle.maxNoseOffsetDeg <= 12.5)
  assert.ok(reduced.recovery.settle1DegS < normal.recovery.settle1DegS)
  assert.equal(reduced.recovery.overshootDeg, 0)
})

test('真实 GT3 动力漂移、反打换向与收车：大漂角下不超过 20°，不反甩越过速度轴', t => {
  const dt = 1 / 60
  const v = createVehicleState({ id: 'gpt-992-gt3' }, 'car', 0, 0, 0)
  Object.assign(v, { driving: true, bound: 5000, groundY: 0.055, manual: true, gear: 1 })
  const f = createDriveFocus()
  stepDriveFocus(f, v, dt, false, false, empty, clear)

  let maxDriftDeg = 0, maxOffsetDeg = 0, maxCenterX = 0
  let driftEndedAt = null, settledAfterEnd = null
  for (let i = 1; i <= 360; i++) {
    v.controls = i <= 240
      ? { throttle: 1, steer: 1, brake: 0, handbrake: false }
      : { throttle: 0, steer: 0, brake: 0, handbrake: false }
    advanceVehicleFrame(v, dt, [])
    stepDriveFocus(f, v, dt, false, false, empty, clear)
    const p = sampleView(f, v)
    const offDeg = Math.abs(deg(wrap(v.yaw - p.camYaw)))
    maxDriftDeg = Math.max(maxDriftDeg, Math.abs(deg(v.driftAngle)))
    maxOffsetDeg = Math.max(maxOffsetDeg, offDeg)
    maxCenterX = Math.max(maxCenterX, Math.abs(p.centerX))
    if (i > 240 && !v.drifting && driftEndedAt == null) driftEndedAt = i
    if (driftEndedAt != null && settledAfterEnd == null && offDeg <= 1) {
      settledAfterEnd = (i - driftEndedAt) * dt
    }
  }
  t.diagnostic(`real GT3 drift maxDrift=${maxDriftDeg.toFixed(1)}° maxCamOff=${maxOffsetDeg.toFixed(2)}° settleAfterEnd=${settledAfterEnd?.toFixed(3)}s`)
  assert.ok(maxDriftDeg > 35)
  assert.ok(maxOffsetDeg <= 20)
  assert.ok(maxCenterX < 1e-4)
  assert.ok(settledAfterEnd != null && settledAfterEnd <= 0.5)
  assert.ok(Math.abs(deg(f.slipView)) < 0.2)
  assert.equal(BASE_FOV, 55)
})

test('过 ±π 航向接缝与左右钟摆反打换向平滑无跳变', () => {
  const dt = 1 / 60
  const v = {
    spec: VEHICLE_SPECS['gpt-992-gt3'], x: 0, y: 0, z: 0, groundY: 0.055,
    yaw: Math.PI - 0.15, velYaw: Math.PI - 0.15, speed: 45 / 3.6, gear: 2,
    engineRpm: 6000, throttle: 0.8, brake: 0, condition: 100,
    drifting: true, driftAngle: 30 * Math.PI / 180, lastAccel: 0,
  }
  const f = createDriveFocus()
  stepDriveFocus(f, v, dt, false, false, empty, clear)
  let prevYaw = Math.atan2(f.lookX - f.x, f.lookZ - f.z)
  let maxStepDeg = 0, maxOffDeg = 0
  for (let i = 1; i <= 180; i++) {
    // 前半段左漂跨过 +π → -π，后半段切向右漂
    const dir = i <= 90 ? 1 : -1
    v.yaw = wrap(v.yaw + dir * 0.85 * dt)
    v.driftAngle = dir * 30 * Math.PI / 180
    v.velYaw = wrap(v.yaw - v.driftAngle)
    v.x += Math.sin(v.velYaw) * v.speed * dt
    v.z += Math.cos(v.velYaw) * v.speed * dt
    stepDriveFocus(f, v, dt, false, false, empty, clear)
    const camYaw = Math.atan2(f.lookX - f.x, f.lookZ - f.z)
    maxStepDeg = Math.max(maxStepDeg, Math.abs(deg(wrap(camYaw - prevYaw))))
    maxOffDeg = Math.max(maxOffDeg, Math.abs(deg(wrap(v.yaw - camYaw))))
    prevYaw = camYaw
  }
  assert.ok(maxStepDeg < 4, `unexpected yaw jump ${maxStepDeg}°/frame`)
  assert.ok(maxOffDeg <= 20, `offset ${maxOffDeg}° > 20°`)
  assert.ok(f.slipView < -0.2)
})
