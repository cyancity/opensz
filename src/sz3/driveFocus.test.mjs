import test from 'node:test'
import assert from 'node:assert/strict'
import { advancePowertrain, VEHICLE_SPECS } from '../drive/powertrain.js'
import { BASE_FOV, createDriveFocus, stepDriveFocus } from './driveFocus.js'
import { responsiveFov } from './touch/fov.js'

const clear = () => 1
const empty = () => false
function rig(hz = 60) {
  const v = { spec: VEHICLE_SPECS['gpt-992-gt3'], x: 0, z: 0, yaw: 0, speed: 0,
    gear: 1, shiftLeft: 0, throttle: 0, brake: 0, condition: 100 }
  const f = createDriveFocus()
  function step(reduced = false, far = false) {
    return stepDriveFocus(f, v, 1 / hz, far, reduced, empty, clear)
  }
  step()
  return { v, f, step }
}

// 路面上车前 2m、侧向 2.5m 的参照点，投影到以屏幕中心为原点的 NDC。
function roadside(f, aspect) {
  const angle = Math.atan2(f.y - f.lookY, f.lookZ - f.z)
  const ahead = 0.4 - f.z
  const depth = ahead * Math.cos(angle) + f.y * Math.sin(angle)
  const scale = depth * Math.tan(responsiveFov(f.fov, aspect, true) * Math.PI / 360)
  return [0.5 / (aspect * scale), (ahead * Math.sin(angle) - f.y * Math.cos(angle)) / scale]
}

test('GT3 真实动力起步、升挡、百公里与手机视野', t => {
  for (const hz of [30, 60, 120]) {
    const { v, f, step } = rig(hz)
    v.throttle = 1
    let beforeCut, low, afterCut, last = BASE_FOV, firstCut, peak = 0
    for (let i = 1; i <= hz * 4; i++) {
      advancePowertrain(v, 1 / hz)
      step()
      peak = Math.max(peak, f.fov - BASE_FOV)
      assert.ok(f.fov >= BASE_FOV && f.fov <= BASE_FOV + 11.5)
      if (v.speed * 3.6 <= 40) {
        assert.deepEqual([f.speedPulse, f.pull, f.surge, f.shiftTime], [0, 0, 0, 0])
        assert.ok(f.fov - last < 0.13 && f.fov - BASE_FOV < 2.2)
        if (i <= hz / 10) assert.ok(f.fov - BASE_FOV < 0.03)
      }
      if (v.shiftLeft && !firstCut) {
        firstCut = i
        beforeCut = low = last
      }
      if (firstCut && i - firstCut < hz * 0.12) low = Math.min(low, f.fov)
      if (i === firstCut + hz / 5) afterCut = f.fov
      if (i === Math.round(hz * 3.4)) {
        assert.ok(f.fov >= BASE_FOV + 8 && f.arm > 1.79 && f.y < 0.79)
        t.diagnostic(`${hz} Hz 3.4 s ${(v.speed * 3.6).toFixed(1)} km/h +${(f.fov - BASE_FOV).toFixed(2)}° arm=${f.arm.toFixed(3)} y=${f.y.toFixed(3)}`)
      }
      for (const aspect of [375 / 812, 844 / 390]) {
        const [x, y] = roadside(f, aspect)
        assert.ok(x > 0.1 && x < 0.95 && y > -0.85 && y < 0)
        assert.ok(responsiveFov(f.fov, aspect, true) <= responsiveFov(BASE_FOV, aspect, true) + 11.5)
      }
      last = f.fov
    }
    assert.ok(beforeCut - low > 1 && beforeCut - low < 2.7 && afterCut > low + 1)
    t.diagnostic(`${hz} Hz shift -${(beforeCut - low).toFixed(2)}° peak +${peak.toFixed(2)}°`)
  }
})

test('巡航无振动，卸油回落，猛踩有上限，换车后不残留', () => {
  const { v, f, step } = rig()
  v.throttle = 1
  v.speed = 45
  v.gear = 3
  v.engineRpm = v.speed * v.spec.gearRpm[2]
  for (let i = 0; i < 180; i++) step()
  const { fov, arm, y } = f
  assert.equal(fov, BASE_FOV + 11.5)
  for (let i = 0; i < 120; i++) {
    step()
    assert.deepEqual([f.fov, f.arm, f.y, f.speedPulse], [fov, arm, y, 0])
  }
  v.throttle = 0
  for (let i = 0; i < 10; i++) step()
  assert.ok(f.fov < fov - 1 && f.arm < arm && f.y === y)
  v.throttle = 1
  for (let i = 0; i < 6; i++) step()
  assert.ok(f.speedPulse > 0.95 && f.fov <= BASE_FOV + 11.5)
  const other = Object.freeze({ ...v, spec: VEHICLE_SPECS['city-hatch'], speed: 0 })
  stepDriveFocus(f, other, 1 / 60, false, false, empty, clear)
  assert.deepEqual([f.fov, f.arm, f.y, f.speedPulse], [BASE_FOV, 1.68, 0.83, 0])
})

test('刹车、倒车、持续顶墙不触发，暂停或减少动态时回到静态取景', () => {
  const { v, f, step } = rig()
  v.throttle = 1
  for (const input of [{ speed: 0 }, { speed: -3 }, { speed: 1, brake: 1 }, { brake: 0, impact: 1 }]) {
    Object.assign(v, input)
    for (let i = 0; i < 60; i++) assert.equal(step().speedPulse, 0)
  }
  Object.assign(v, { impact: 0, speed: 20 })
  for (let i = 0; i < 30; i++) step()
  for (const paused of [true, false]) {
    v.paused = paused
    step(!paused)
    assert.deepEqual([f.fov, f.arm, f.y, f.speedPulse], [BASE_FOV, 1.68, 0.83, 0])
    v.paused = false
    assert.equal(step().speedPulse, 0)
  }
})

test('漂移交替收放油、手刹和短暂回正不反复缩放，出弯后可重新急加速', () => {
  for (const id of ['gpt-992-gt3', 'city-hatch', 'gpt-evija']) {
    const { v, f, step } = rig()
    const spec = VEHICLE_SPECS[id]
    Object.assign(v, { spec, speed: 18, engineRpm: spec.redline * .9, throttle: 1, lastAccel: 5 })
    for (let i = 0; i < 120; i++) step()
    const { fov, arm } = f
    for (let i = 0; i < 180; i++) {
      v.drifting = i % 45 < 35
      v.driftAngle = v.drifting ? 0.5 : 0
      v.handbrake = i % 45 < 4
      v.throttle = i % 30 < 15 ? 0 : 1
      v.lastAccel = v.throttle ? 6 : -2
      if (i === 24) v.gear++
      v.shiftLeft = i >= 24 && i < 30 ? 0.05 : 0
      step()
      assert.equal(f.speedPulse, 0)
      assert.ok(Math.abs(f.fov - fov) < 0.01 && Math.abs(f.arm - arm) < 0.001)
      if (i === 30) assert.ok(f.slipView > 0.15 && f.slipView <= 0.18 && f.x > 0)
    }
    for (let i = 0; i < 60; i++) assert.equal(step().speedPulse, 0)
    v.throttle = 0
    for (let i = 0; i < 15; i++) step()
    v.throttle = 1
    for (let i = 0; i < 6; i++) step()
    assert.ok(f.speedPulse > 0.95)
  }
})

test('动力滑移先于漂移标记，减弱动态保留小角度跟随，恢复不补发弹射', () => {
  const { v, f, step } = rig()
  Object.assign(v, { speed: 15, powerSlide: 0.4, throttle: 1 })
  for (let i = 0; i < 30; i++) {
    step()
    assert.equal(f.speedPulse, 0)
    assert.equal(f.pull, 0)
  }
  Object.assign(v, { drifting: true, driftAngle: -0.5 })
  for (let i = 0; i < 90; i++) step(true)
  assert.ok(Math.abs(f.slipView + 0.0973) < 0.001 && f.x < 0)
  assert.equal(f.fov, BASE_FOV)
  Object.assign(v, { drifting: false, powerSlide: 0, launchDrive: 1.1 })
  step(true)
  for (let i = 0; i < 30; i++) assert.equal(step().speedPulse, 0)
})
