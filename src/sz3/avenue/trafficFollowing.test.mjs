import assert from 'node:assert/strict'
import test from 'node:test'
import { laneAt } from './axis.js'
import { createFlow, QUEUE_GAP } from './trafficFlow.js'
import { advanceTraffic, createContacts } from './mobileCollision.js'

const listener = globalThis.addEventListener
globalThis.addEventListener = () => {}
const { createVehicleState, advanceVehicleFrame } = await import('../../drive/physics.js')
if (listener) globalThis.addEventListener = listener
else delete globalThis.addEventListener

function trial(dir, lane, x, speed, count = 1, kind = 'sedan') {
  const flow = createFlow([])
  const row = flow.lanes.find(r => r.dir === dir && r.lane === lane)
  const cars = row.cars.filter(c => c.kind === kind).slice(0, count + 1)
  const far = cars.pop()
  far.x = x + dir * 70
  for (const [i, c] of cars.entries()) {
    c.x = x - dir * i * 4.8
    c.v = c.cruise = speed / 5
    c.plate = 4
  }
  row.cars = [...cars].reverse().concat(far)
  flow.lanes = [row]
  const contacts = createContacts(), hits = []
  let time = 0
  function tick(v, dt) {
    time += dt
    advanceTraffic(flow, contacts, time, dt, [], v, [v], h => hits.push(h))
    return contacts.best.t !== Infinity
  }
  return { cars, tick, hits }
}

test('真实车辆缓刹或急刹到停，后车依次排队、等待、再起步', () => {
  for (const dir of [-1, 1]) for (const hz of [10, 30, 60]) for (const brake of [.25, 1]) {
    const p = laneAt(-108, dir, 2)
    const v = createVehicleState({ id: 'gpt-992-gt3' }, 'car', p.x * 5, p.z * 5, p.yaw)
    Object.assign(v, { driving: true, bound: 10000, speed: 15, vx: 15 * Math.sin(p.yaw),
      vz: 15 * Math.cos(p.yaw), controls: { brake, hold: true } })
    const { cars, tick } = trial(dir, 2, p.x - dir * 3.2, 15, 3)
    const [first] = cars
    for (let i = 0; i < 20 * hz; i++) {
      advanceVehicleFrame(v, 1 / hz)
      const prior = first.v
      assert.ok(!tick(v, 1 / hz), `接触 dir=${dir} hz=${hz} brake=${brake}`)
      assert.ok(prior - first.v <= 1.57 / hz + 1e-8)
      for (let j = 1; j < cars.length; j++) {
        const a = cars[j - 1], b = cars[j]
        assert.ok((a.x - b.x) * dir >= a.half + b.half + QUEUE_GAP - 1e-6)
      }
    }
    assert.equal(v.speed, 0)
    assert.equal(first.v, 0)
    const gap = (v.x / 5 - first.x) * dir - first.half - .5
    assert.ok(gap > .2 && gap < .5)
    assert.ok(cars.every(c => c.v < .01 && c.brake === 1 && !c.shift))
    v.controls = { throttle: 1 }
    for (let i = 0; i < 6 * hz; i++) {
      advanceVehicleFrame(v, 1 / hz)
      assert.ok(!tick(v, 1 / hz))
    }
    assert.ok(cars.every(c => c.v > .1))
  }
})

test('制动距离边缘可停，突然出现且已来不及停车仍触发真实碰撞', () => {
  for (const hz of [5, 20, 60]) for (const kind of ['sedan', 'bus']) for (const late of [false, true]) {
    const p = laneAt(-68, 1, 3)
    const v = { kind: 'car', x: p.x * 5, z: p.z * 5, yaw: p.yaw, speed: 0, vx: 0, vz: 0 }
    const { cars: [car], tick, hits } = trial(1, 3, p.x, 12, 1, kind)
    const limit = kind === 'bus' ? 1.19 : 1.57
    car.x -= car.half + .5 + (late ? .6 : car.v ** 2 / (2 * limit) + .08)
    for (let i = 0; i < 5 * hz; i++) {
      const prior = car.v
      if (tick(v, 1 / hz)) break
      assert.ok(prior - car.v <= limit / hz + 1e-8)
    }
    if (late) assert.ok(v.collided && hits.length === 1 && hits[0].closing > 4)
    else assert.ok(!car.holdUntil && car.v < .01 && p.x - car.x > car.half + .5)
  }
})

// 东行终点前的玩家采样（秒、米、弧度、米/秒），末段沿碰撞前的方向延续。
const approach = [
  [0, -300.642, -987.194, 1.5141, 5.426], [.510, -297.979, -987.013, 1.4741, 5.041],
  [1.001, -295.644, -986.743, 1.4105, 4.478], [1.509, -293.344, -986.311, 1.3339, 4.825],
  [2.002, -291.043, -985.699, 1.2629, 4.980], [2.511, -288.599, -984.873, 1.2128, 4.998],
  [3.001, -286.337, -984.017, 1.2083, 5], [3.501, -284, -983.13, 1.2083, 5],
]

test('终点前向外侧并线，后车提前礼让，平行相邻车道保持巡航', () => {
  for (const hz of [10, 30, 60]) for (const merging of [true, false]) {
    const { cars: [car], tick } = trial(1, 3, (approach[0][1] - 28) / 5, 12.8)
    const v = { kind: 'car' }
    for (let i = 1; i <= 3.5 * hz; i++) {
      const t = i / hz, j = approach.findIndex(a => a[0] >= t)
      const a = approach[j - 1], b = approach[j]
      const [, x, z, yaw, speed] = a.map((n, k) => n + (b[k] - n) * (t - a[0]) / (b[0] - a[0]))
      const p = laneAt(x / 5, 1, 2)
      Object.assign(v, { x, z: merging ? z : p.z * 5, yaw: merging ? yaw : p.yaw, speed })
      v.vx = speed * Math.sin(v.yaw)
      v.vz = speed * Math.cos(v.yaw)
      assert.ok(!tick(v, 1 / hz))
      if (!merging) assert.equal(car.v, car.cruise)
      if (merging && i === 2 * hz) assert.ok(car.v < car.cruise)
    }
  }
})
