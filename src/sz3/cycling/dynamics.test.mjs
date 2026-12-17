import test from 'node:test'
import assert from 'node:assert/strict'
import {
  makeRide, stepRide, hitRide,
  CRUISE, SPRINT, LIFT_MIN_SPEED, WHEELIE_BALANCE, WHEELIE_MAX, OVER_BALANCE_WINDOW
} from './dynamics.js'

const DEG = Math.PI / 180
const rates = [15, 30, 60, 120]
const ride = {forward: 1}
const sprint = {...ride, sprint: true}
const near = (actual, expected, eps = 1e-8) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${actual} vs ${expected}`)

function run(b, hz, seconds, input) {
  let x = 0, z = 0
  for (let i = 0; i < Math.round(hz * seconds); i++) {
    const {dx, dz} = stepRide(b, input, 1 / hz)
    x += dx
    z += dz
  }
  return {x, z}
}

test('与 walker 的 W 和右向量对齐，前进一秒的场景距离按 5 m/u 换算', () => {
  for (const camera of [0, Math.PI / 2, -0.75, Math.PI]) {
    const b = makeRide(camera + Math.PI)
    run(b, 60, 8, ride)
    const {x, z} = run(b, 60, 1, ride)
    const units = CRUISE / 5
    near(x, -Math.sin(camera) * units)
    near(z, -Math.cos(camera) * units)
    const right = run(b, 60, 1, {...ride, steer: 1})
    assert.ok(right.x * Math.cos(camera) - right.z * Math.sin(camera) > 0)
    assert.ok(b.turn > 0 && b.lean > 0 && b.yaw < camera + Math.PI)
  }
})

for (const hz of rates) {
  test(`${hz} Hz 起步、巡航、冲刺、滑行与轮踏累计`, () => {
    const b = makeRide()
    run(b, hz, 0.2, ride)
    assert.ok(b.speed > 0.4 && b.speed < 0.6)
    run(b, hz, 8, ride)
    near(b.speed * 3.6, 24)
    const {wheel, pedal} = b
    const {z} = run(b, hz, 3, ride)
    near(z, CRUISE * 3 / 5)
    near(b.wheel - wheel, CRUISE * 3 / 0.33)
    near(b.pedal - pedal, (b.wheel - wheel) / 2.35)
    run(b, hz, 6, sprint)
    near(b.speed * 3.6, 33)
    const atTop = {...b}
    near(run(b, hz, 3, sprint).z, SPRINT * 3 / 5)
    assert.ok(b.pedal > atTop.pedal)
    const before = {...b}
    run(b, hz, 1, {sprint: true})
    assert.ok(b.speed > 6 && b.speed < before.speed && !b.brake)
    assert.ok(b.wheel > before.wheel)
    near(b.pedal, before.pedal)
    run(b, hz, 24, {})
    assert.equal(b.speed, 0)
  })

  test(`${hz} Hz 满速急刹优先于踩踏，刹停不倒退`, () => {
    const b = makeRide()
    run(b, hz, 8, sprint)
    const v = b.speed
    const pedal = b.pedal
    const stop = {...sprint, brake: true}
    const first = run(b, hz, 1, stop)
    near(b.speed, v - 5)
    assert.equal(b.brake, true)
    const last = run(b, hz, 1, stop)
    near((first.z + last.z) * 5, v * v / (2 * 5), 0.001)
    assert.equal(b.speed, 0)
    near(b.pedal, pedal)
    assert.deepEqual(run(b, hz, 1, {forward: -1, brake: true}), {x: 0, z: 0})
  })

  test(`${hz} Hz 反向先制动，停稳后低速推车`, () => {
    const b = makeRide()
    run(b, hz, 6, ride)
    const reverse = {forward: -1, sprint: true}
    run(b, hz, 1, reverse)
    assert.ok(b.brake && b.speed > 2 && b.speed < 3)
    run(b, hz, 0.7, reverse)
    assert.equal(b.speed, 0)
    const {wheel, pedal} = b
    assert.ok(run(b, hz, 1, reverse).z < 0)
    assert.ok(b.speed < -1 && b.speed > -1.5 && !b.brake)
    assert.ok(b.wheel < wheel)
    near(b.pedal, pedal)
    run(b, hz, 1, {brake: true})
    assert.equal(b.speed, 0)
  })

  test(`${hz} Hz 静止不自旋，高速转弯限幅、镜像且松把回正`, () => {
    const a = makeRide(), b = makeRide()
    run(a, hz, 1, {steer: 1})
    run(b, hz, 1, {steer: -1})
    near(a.yaw, 0)
    near(a.lean, 0)
    const slowTurn = a.turn
    for (let i = 0; i < hz * 6; i++) {
      const old = a.yaw
      const r = stepRide(a, {...sprint, steer: 1}, 1 / hz)
      const l = stepRide(b, {...sprint, steer: -1}, 1 / hz)
      near(r.dx, -l.dx)
      near(r.dz, l.dz)
      near(a.yaw, -b.yaw)
      assert.ok(a.yaw < old && (old - a.yaw) * hz < 1.1)
      assert.ok(a.lean > 0 && a.lean <= 0.26 && a.turn > 0 && a.turn < 0.6)
    }
    assert.ok(a.turn < slowTurn / 3)
    run(a, hz, 1, sprint)
    near(a.turn, 0, 0.001)
    near(a.lean, 0, 0.001)
    const yaw = a.yaw
    run(a, hz, 1, sprint)
    near(a.yaw, yaw, 0.001)
  })
}

test('反向输入与空格同时按住，停稳后松刹即可推车，无需二次等待', () => {
  for (const hz of rates) {
    const b = makeRide()
    run(b, hz, 4, {forward: 0.5})
    near(b.speed, CRUISE * 0.5)
    run(b, hz, 1, {forward: -1, brake: true})
    assert.equal(b.speed, 0)
    const {dz} = stepRide(b, {forward: -0.5}, 1 / hz)
    assert.ok(dz < 0 && !b.brake)
    run(b, hz, 1, {forward: -0.5})
    near(b.speed, -0.65)
  }
})

test('同一段变速、换向转弯、持续翘头和急停，逐段核对四档帧率的轨迹与姿态', () => {
  function trace(hz) {
    const b = makeRide(0.72)
    return [
      [1, ride],
      [1.2, {forward: 0.7, steer: -0.5, lift: true}],
      [0.6, {forward: 1, sprint: true, lift: true}],
      [0.6, {forward: 0.7, steer: -0.5}],
      [2, {...sprint, steer: 1}],
      [0.4, {steer: -1}],
      [0.6, {}],
      [2, {brake: true, steer: 0.6}],
      [1, {forward: -0.6, steer: -0.4}]
    ].map(([seconds, input]) => ({...run(b, hz, seconds, input), ...b}))
  }
  const reference = trace(120)
  for (const hz of rates.slice(0, -1)) {
    trace(hz).forEach((frame, i) => {
      for (const [key, value] of Object.entries(frame)) {
        if (typeof value === 'number') near(value, reference[i][key])
        else assert.equal(value, reference[i][key])
      }
    })
  }
})

test('太慢按 C 不翘头并触发慢速提示，约 4 km/h 以上短按小抬、松开回落', () => {
  const slow = makeRide()
  const first = stepRide(slow, {lift: true}, 1 / 60)
  assert.equal(first.liftHint, 'slow')
  near(slow.lift, 0)
  slow.speed = LIFT_MIN_SPEED - 0.05
  slow.liftHeld = false
  assert.equal(stepRide(slow, {lift: true}, 1 / 60).liftHint, 'slow')
  near(slow.lift, 0)

  // 刚过 4 km/h 短按 C：触发小抬并在 0.8s 内落回，滑行不增速
  const b = makeRide()
  b.speed = LIFT_MIN_SPEED + 0.1
  const coast = {...b}
  let peak = 0
  for (let i = 0; i < 60; i++) {
    const out = stepRide(b, {lift: i === 0}, 1 / 60)
    stepRide(coast, {}, 1 / 60)
    assert.equal(out.liftHint, '')
    peak = Math.max(peak, b.lift)
  }
  assert.ok(peak > 0.2 && peak < 0.3, `短按峰值异常: ${peak}`)
  near(b.lift, 0)
  near(b.speed, coast.speed)
  near(b.wheel, coast.wheel)
})

test('按住 W+C 稳定在约 60° 并带轻微晃动，转向变弱不反打，只按 C 不蹬缓慢回落，松 C 平稳落回', () => {
  const b = makeRide()
  run(b, 60, 2, ride)
  run(b, 60, 2, {...ride, lift: true})
  let minDeg = Infinity, maxDeg = -Infinity
  for (let i = 0; i < 180; i++) {
    const {liftHint} = stepRide(b, {...ride, lift: true}, 1 / 60)
    assert.equal(liftHint, '')
    const deg = b.lift / DEG
    minDeg = Math.min(minDeg, deg)
    maxDeg = Math.max(maxDeg, deg)
  }
  assert.ok(minDeg >= 57 && maxDeg <= 60.5, `W+C 稳定区间 ${minDeg.toFixed(1)}°..${maxDeg.toFixed(1)}°`)
  assert.ok(maxDeg - minDeg > 0.8, '缺少平衡前后晃动感')
  assert.equal(b.liftRecover, false)

  // 翘头时转向明显减弱，且方向不反转（右打把 yaw 仍减小）
  const flat = makeRide(), lifted = makeRide()
  flat.speed = lifted.speed = 5
  run(lifted, 60, 1.8, {...ride, lift: true})
  const yawBefore = lifted.yaw
  run(flat, 60, 0.5, {...ride, steer: 1})
  run(lifted, 60, 0.5, {...ride, steer: 1, lift: true})
  assert.ok(lifted.yaw < yawBefore, '翘头转向不得反打')
  assert.ok(Math.abs(lifted.yaw - yawBefore) < Math.abs(flat.yaw) * 0.45, '翘头转向应明显减弱')

  // 只按 C 不蹬：缓慢回落（0.5s 后仍在空中，2.5s 内落回）
  const holdOnly = makeRide()
  holdOnly.speed = 5
  run(holdOnly, 60, 2, {...ride, lift: true})
  const startLift = holdOnly.lift
  run(holdOnly, 60, 0.5, {lift: true})
  assert.ok(holdOnly.lift < startLift - 0.15 && holdOnly.lift > 0.5, '只按 C 不蹬应缓慢回落')
  run(holdOnly, 60, 2.5, {lift: true})
  near(holdOnly.lift, 0)

  // 松开 C：比只按 C 不蹬落得更利落且平稳落回 0
  run(b, 60, 0.25, ride)
  assert.ok(b.lift > 0.2 && b.lift < startLift)
  run(b, 60, 0.45, ride)
  near(b.lift, 0)
})

test('W+C+Shift 继续加力到最高 75° 硬上限，超 60° 有约 1 秒容错窗口可控回，耗尽才自动回落，空格立刻落', () => {
  // 1) 超过 60° 进入容错窗口，持续加力不超 75°，耗尽后自动回落并给提示
  const b = makeRide()
  b.speed = 5
  let overFrames = 0, peak = 0, hint = ''
  for (let i = 0; i < 240; i++) {
    const out = stepRide(b, {...sprint, lift: true}, 1 / 60)
    peak = Math.max(peak, b.lift)
    assert.ok(b.lift <= WHEELIE_MAX + 1e-12, `超过 75° 上限: ${(b.lift / DEG).toFixed(2)}°`)
    if (b.lift > WHEELIE_BALANCE && !b.liftRecover) overFrames++
    if (out.liftHint === 'over') {
      hint = out.liftHint
      break
    }
  }
  const overSeconds = overFrames / 60
  assert.ok(peak >= 73 * DEG && peak <= WHEELIE_MAX + 1e-12, `高角峰值 ${(peak / DEG).toFixed(1)}°`)
  assert.ok(overSeconds >= 0.8 && overSeconds <= 1.2, `容错窗口 ${overSeconds.toFixed(2)}s 不在 0.8-1.2s`)
  assert.equal(hint, 'over')
  assert.equal(b.liftRecover, true)
  const atTrigger = b.lift
  run(b, 60, 0.4, {...sprint, lift: true})
  assert.ok(b.lift < atTrigger - 0.4, '容错耗尽后应自动回落')
  run(b, 60, 0.8, {...sprint, lift: true})
  near(b.lift, 0)

  // 2) 容错窗口内松 W 或点刹车可自行控回，不触发强制回落
  for (const recovery of [
    {label: '松 W', input: {lift: true}, time: 0.45},
    {label: '点 S 轻刹', input: {forward: -1, lift: true}, time: 0.1},
    {label: '短点空格', input: {brake: true, lift: true}, time: 0.04},
  ]) {
    const r = makeRide()
    r.speed = 5
    run(r, 60, 1.25, {...sprint, lift: true})
    assert.ok(r.lift > 65 * DEG && r.overTime > 0.2 && r.overTime < OVER_BALANCE_WINDOW, recovery.label)
    run(r, 60, recovery.time, recovery.input)
    assert.ok(r.lift <= WHEELIE_BALANCE && !r.liftRecover, `${recovery.label} 未能控回 60° 内`)
    run(r, 60, 1.0, {...ride, lift: true})
    assert.ok(r.lift >= 57 * DEG && r.lift <= 60.5 * DEG && !r.liftRecover, `${recovery.label} 控回后应恢复稳态`)
  }

  // 3) 按空格刹车：从 75° 立刻落回地面
  const br = makeRide()
  br.speed = 6
  run(br, 60, 1.5, {...sprint, lift: true})
  assert.ok(br.lift > 70 * DEG)
  run(br, 60, 0.2, {brake: true, lift: true})
  near(br.lift, 0)
})

test('30 Hz 与 60 Hz 翘头拉升、60° 保持、75° 容错和回落结果接近', () => {
  function sample(hz) {
    const b = makeRide()
    b.speed = 5
    const phases = []
    run(b, hz, 1.5, {...ride, lift: true})
    phases.push(b.lift)
    run(b, hz, 0.7, {...sprint, lift: true})
    phases.push(b.lift, b.overTime)
    run(b, hz, 0.6, {...sprint, lift: true})
    phases.push(b.lift, b.liftRecover)
    run(b, hz, 0.5, ride)
    phases.push(b.lift)
    return phases
  }
  const a = sample(30), b = sample(60)
  for (let i = 0; i < a.length; i++) {
    if (typeof a[i] === 'number') near(a[i], b[i], 1e-6)
    else assert.equal(a[i], b[i])
  }
})

test('碰撞限幅保留有符号速度和朝向，停住不改轮踏累计', () => {
  const b = makeRide(1.25)
  run(b, 30, 3, {...ride, steer: 0.4})
  const {speed, yaw, wheel, pedal} = b
  hitRide(b, 1.5)
  near(b.speed, speed)
  hitRide(b, 0.35)
  near(b.speed, speed * 0.35)
  hitRide(b, -1)
  assert.equal(b.speed, 0)
  near(b.yaw, yaw)
  near(b.wheel, wheel)
  near(b.pedal, pedal)
  run(b, 30, 1, {forward: -1})
  const reverse = b.speed
  hitRide(b, 0.5)
  near(b.speed, reverse * 0.5)
})
