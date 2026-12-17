import test from 'node:test'
import assert from 'node:assert/strict'
import {quality} from '../perf/settings.js'
import {radiansForDrag} from '../perf/look.js'
import {createDriverLook} from './motoring/driverLook.js'
import {createDriveFocus, stepDriveFocus} from './driveFocus.js'

function settings(t) {
  const saved = {...quality}
  t.after(() => Object.assign(quality, saved))
  Object.assign(quality, {curve:'linear', sensitivity:3, touchSensitivity:.25, vertical:1.5})
}

function rig(far, high = false, reduced = false, hz = 60) {
  const driver = createDriverLook(), f = createDriveFocus()
  const car = {kind:'car', x:0, z:0, yaw:0, speed:0}
  const traffic = () => high, free = () => 1
  driver.start()
  function frame(useFar = far, quiet = reduced) {
    const look = driver.step(1/hz, quiet)
    stepDriveFocus(f, car, 1/hz, useFar, quiet, traffic, free, look)
    return Math.atan2(f.y - .33, f.arm)
  }
  frame()
  return {driver, frame, f, car}
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} vs ${expected}`)
}

test('近远档上下限持续拖动后，同帧反向 1 px 按原灵敏度生效', t => {
  settings(t)
  for (const far of [false,true]) for (const touch of [false,true]) {
    for (const high of [false,true]) for (const sign of [-1,1]) {
      const {driver, frame, f} = rig(far, high)
      if (high) for (let i=0; i<80; i++) frame()
      const base = frame()
      driver.move(0, sign * 2000, touch)
      const edge = frame(), y = f.y, arm = f.arm
      close(edge, sign < 0 ? Math.max(.045, base - .6) : Math.min(1.15, base + .72))
      for (let i=0; i<5; i++) {
        driver.move(0, sign * 1000, touch)
        close(frame(), edge)
      }
      driver.move(0, sign * 500, touch)
      driver.move(0, -sign, touch)
      close(frame(), edge + radiansForDrag(-sign, touch, 1, true))
      assert.ok(sign * (f.y - y) < 0 && sign * (f.arm - arm) > 0)
    }
  }
})

test('远档仰到顶切近档再切回，不补旧输入；回正中收紧限位不回弹', t => {
  settings(t)
  const {driver, frame, f} = rig(true)
  driver.move(0,-100)
  close(frame(), .045)
  for (let i=0; i<90; i++) close(frame(false), .045)
  const nearLimit = Math.atan2(.5, 1.68) - .045
  for (let i=0; i<90; i++) {
    const angle = frame(true)
    const base = Math.atan2(.5 + .39 * f.zoom, 1.68 + .92 * f.zoom)
    close(base - angle, nearLimit)
  }
  driver.move(0,-100)
  close(frame(), .045)
  driver.end()
  // 减少动态时档位立即切换，回正沿剩余时间继续，不能停在新限位。
  const near = () => frame(false, true)
  let last = near()
  close(last, .045)
  for (let i=1; i<12; i++) {
    const next = near()
    assert.ok(next > last)
    last = next
  }
  close(last, Math.atan2(.5, 1.68))
})

test('自然与柔和曲线到顶后立即反向，普通和减少动态模式松手平滑回正', t => {
  settings(t)
  for (const curve of ['natural','soft']) for (const reduced of [false,true]) {
    quality.curve = curve
    for (const hz of [30,60,120]) {
      const {driver, frame} = rig(false, false, reduced, hz)
      const base = frame()
      driver.move(0,-500)
      close(frame(), .045)
      driver.move(0,1)
      assert.ok(frame() > .045)
      driver.move(0,-500)
      let last = frame()
      driver.end()
      for (let i=0; i<hz/2; i++) {
        const angle = frame()
        assert.ok(angle > last && angle <= base)
        last = angle
        if (angle === base) break
      }
      close(last, base)
    }
  }
})

test('GT3 巡航使用降机位后的限位，驾驶席仍可用完整俯仰范围', t => {
  settings(t)
  const {driver, frame, car, f} = rig(false)
  Object.assign(car, {spec:{id:'gpt-992-gt3'}, speed:45, throttle:1})
  for (let i=0; i<150; i++) frame()
  const fov = f.fov
  assert.ok(f.drop > 0 && f.reach > 0 && fov > 55)
  driver.move(0,-100)
  close(frame(), .045)
  driver.move(0,1)
  close(frame(), .045 + radiansForDrag(1,false,1,true))
  assert.equal(f.fov, fov)

  // 与驾驶席相同，只采样观察角，停止跟车计算。
  const seat = () => driver.step(1/60).pitch
  seat()
  driver.move(0,-100)
  close(seat(), .6)
  driver.move(0,10)
  close(seat(), .43575)
  driver.move(0,100)
  close(seat(), -.72)
  driver.move(0,-100)
  close(frame(), .045)
  driver.move(0,1)
  close(frame(), .045 + radiansForDrag(1,false,1,true))
})
