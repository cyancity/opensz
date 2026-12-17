import test from 'node:test'
import assert from 'node:assert/strict'
import { roadZ, EDGE } from '../../avenue/axis.js'
import { avenueLamps, avenueTrees } from '../../collision/avenueLayout.js'
import { driveSweep } from '../../collision/world.js'
import { mainPoint, medianZ, HALF } from '../../geo/CoreStreets/layout.js'
import { dt, fleet, stop, streetRig } from './streetRig.mjs'

const forward = { throttle: 1 }
const reverse = { brake: 1 }
const offset = (x, z, yaw = 0) => ({ x, z: roadZ(x, 1) + z, yaw })
const reasons = r => r.state().law.history.map(h => h.kind)
const fixtures = [
  ['pole', avenueLamps(1).find(l => Math.abs(l.x + 116.8) < .01)],
  ['tree', avenueTrees(1).find(l => l.palm && Math.abs(l.x + 119.2) < .01)],
]

test('福田全部预置汽车及常用车从原车位起步、低速倒车不穿入相邻车、不扣车况', async t => {
  const r = await streetRig(t)
  assert.ok(fleet.some(b => b.id === 'gpt-emira'))
  for (const bay of fleet) for (const direction of [1, -1]) {
    const others = fleet.filter(b => b !== bay).map(b => ({ x: b.x * 5, z: b.z * 5, r: 2.5 }))
    const v = r.place(bay)
    r.run(42, direction === 1 ? forward : reverse, others)
    const along = (v.x - bay.x * 5) * Math.sin(bay.yaw) + (v.z - bay.z * 5) * Math.cos(bay.yaw)
    assert.ok(direction * along > .45, bay.id + ' ' + direction + ' ' + along)
    assert.ok(others.every(c => Math.hypot(v.x - c.x, v.z - c.z) >= 3.7))
    assert.equal(v.condition, 100)
    assert.equal(v.pendingImpact, 0)
  }
  assert.deepEqual(r.impacts, [])
  assert.deepEqual(reasons(r), [])
})

test('福华三路前车停在原位，挪车轻擦和加速追尾分别结算，倒出不再消费临时冲击', async t => {
  const r = await streetRig(t)
  const follower = fleet.find(b => b.id === 'gpt-m4-f82')
  const lead = fleet.find(b => b.id === 'gpt-992-gt3')
  const obstacles = [{ x: lead.x * 5, z: lead.z * 5, r: 2.5 }]
  for (const gentle of [true, false]) {
    r.reset()
    // In the first run leave 7 cm between the collision circles. In the
    // second start all the way back in the original M4 bay.
    const gap = (2.5 + 1.2 + .07) / 5
    const v = r.place(gentle ? { ...follower,
      x: lead.x - gap * Math.sin(follower.yaw),
      z: lead.z - gap * Math.cos(follower.yaw),
    } : follower)
    for (let i = 0; i < 120 && !r.impacts.length; i++) r.step(forward, obstacles)
    assert.deepEqual(r.impacts.map(h => h.kind), ['parked'])
    assert.equal(v.pendingImpact, 0)
    assert.equal(v.condition === 100, gentle)
    assert.equal(r.impacts[0].speed < 2.25, gentle)
    const at = v.x
    r.run(36, reverse, obstacles)
    assert.ok(v.x - at > .5)
    assert.equal(r.impacts.length, 1)
    assert.deepEqual(reasons(r), [])
  }
})

test('深南大道由静止挪到灯杆、棕榈树边轻蹭，不伤车、无设施处罚且可立即倒出', async t => {
  const r = await streetRig(t)
  for (const [kind, point] of fixtures) {
    const radius = kind === 'pole' ? .033 : .047 * point.k
    // 6 cm before the car capsule reaches the actual trunk/post.
    const v = r.place({ x: point.x, z: point.z - radius - .275 - .188 - .012, yaw: 0 })
    const start = v.z
    r.run(20, forward)
    assert.ok(v.z > start && v.z - start < .07, kind)
    assert.ok(r.impacts.some(h => h.kind === kind && h.speed < 1.35), kind)
    assert.equal(v.condition, 100)
    const touched = v.z
    r.run(35, reverse)
    assert.ok(touched - v.z > .5 && v.speed < 0)
  }
  assert.deepEqual(reasons(r), [])
})

test('路灯按设施记一次、行道树只提醒，持续顶住不穿柱，倒车可以脱离', async t => {
  const r = await streetRig(t)
  for (const [kind, point] of fixtures) {
    r.reset()
    const v = r.place(offset(point.x, 1), 9)
    r.run(240, forward)
    const hit = r.impacts.find(h => h.kind === kind)
    assert.ok(hit?.speed > 5 && Math.hypot(hit.x - point.x, hit.z - point.z) < .09, kind)
    assert.ok(v.condition < 100 && v.condition >= 70)
    assert.deepEqual(reasons(r), kind === 'tree' ? [] : ['facility'])
    assert.equal(driveSweep(v.x / 5, v.z / 5 - .275, v.x / 5, v.z / 5 + .275, .188), 1)
    assert.ok(v.z / 5 < point.z - .46)
    const before = v.z
    r.run(40, reverse)
    assert.ok(v.z < before - .6 && v.speed < 0)
    assert.deepEqual(reasons(r), kind === 'tree' ? [] : ['facility'])
  }
})

// The authority coalesces repeated sidewalk entries within six seconds,
// including across vehicles. Keep independent routes on separate simulated
// clock windows. Never reset or skip time during the manoeuvre itself.
let routeNumber = 0
function approach(r, start, speed = 0) {
  r.reset()
  const v = r.place(start, speed)
  const gap = ++routeNumber * 30_000 - performance.now()
  assert.ok(gap > 6000)
  r.park(v, gap)
  r.board(v)
  return v
}

function checkTickets(r, v, count) {
  const { hp, law, money, spent, ledger } = r.state()
  assert.deepEqual(reasons(r), Array(count).fill('sidewalk'))
  assert.deepEqual(ledger.map(e => e.amount), Array(count).fill(-20))
  assert.equal(money, 1000 - 20 * count)
  assert.equal(spent, 20 * count)
  assert.equal(law.license.points, 12 - count)
  for (const ticket of law.history) {
    assert.equal(ticket.fine, 20)
    assert.equal(ticket.deducted, 1)
    assert.equal(ticket.lockMinutes, 0)
  }
  assert.equal(hp, 100)
  assert.equal(law.count, 0)
  assert.equal(law.ordinaryCount, 0)
  assert.equal(law.lockedUntil, 0)
  assert.equal(v.paused, false)
  assert.equal(v.driving, true)
}

const pastEdge = v => v.z - (roadZ(v.x / 5, 1) + EDGE) * 5

test('深南大道慢速直行与斜擦均能驶过低路缘并倒回，位置连续且只罚一次', async t => {
  const r = await streetRig(t)
  for (const [start, speed, tangent] of [[offset(-97, EDGE - .02), .7, 0],
    [offset(-97, EDGE - .004, 1.3), 1.7, .4]]) {
    const v = approach(r, start, speed)
    const events = []
    assert.ok(pastEdge(v) < 0)
    for (let i = 0; i < 30; i++) {
      const x = v.x, z = v.z
      const { barrier, events: step } = r.step()
      assert.equal(barrier, null)
      assert.ok(Math.hypot(v.x - x, v.z - z) <= speed * dt + .001)
      assert.ok(v.z >= z && v.x >= x - 1e-6)
      assert.equal(v._px, v.x)
      assert.equal(v._pz, v.z)
      events.push(...step)
    }
    assert.ok(pastEdge(v) > .05 && v.x - start.x * 5 >= tangent - 1e-5)
    assert.deepEqual(events, ['sidewalk'])
    assert.match(r.state().toast?.text ?? '', /驶入步行区.*罚款 ¥20/)
    checkTickets(r, v, 1)
    r.run(80, reverse)
    assert.ok(pastEdge(v) < -.5 && v.speed < 0)
    assert.equal(v.condition, 100)
    assert.deepEqual(r.impacts, [])
    checkTickets(r, v, 1)
  }
})

test('深南大道慢行越过整段低绿篱，进退有轻微颠簸但不伤车，独立再驶入才再次扣款', async t => {
  const r = await streetRig(t)
  const v = approach(r, offset(-91.55, EDGE - .67))
  for (const [sign, target, count] of [[1, 5.5, 1], [-1, -3.35, 1], [1, 5.5, 2]]) {
    const events = []
    const before = r.impacts.length
    let peak = 0
    for (let i = 0; i < 400 && sign * (target - pastEdge(v)) > 0; i++) {
      const input = sign * v.speed > 2 ? null : sign > 0 ? forward : reverse
      const step = r.step(input)
      assert.equal(step.barrier, null)
      assert.ok(v.kerb == null)
      assert.equal(v.condition, 100)
      peak = Math.max(peak, v._curb)
      for (const event of step.events) {
        assert.ok(pastEdge(v) >= 1.79 && pastEdge(v) < 1.85, '花境后沿 1.8 米处才进入步行区')
        events.push(event)
      }
    }
    assert.ok(sign * (pastEdge(v) - target) >= 0 && sign * v.speed > 0)
    assert.ok(peak > .01 && peak < .04 && v._curb < .001 && !v._planting)
    assert.deepEqual(events, sign > 0 ? ['sidewalk'] : [])
    assert.deepEqual(r.impacts.slice(before).map(h => h.kind), ['curb'])
    assert.ok(r.impacts.at(-1).speed < 2.25)
    r.run(25, stop)
    assert.equal(v.speed, 0)
    assert.equal(v.condition, 100)
    checkTickets(r, v, count)
  }
})

test('深南大道越过低路缘后才撞到实体站台，持续顶住只伤一次，倒出再撞单独结算', async t => {
  const r = await streetRig(t)
  const v = approach(r, offset(-97, 1), 9)
  r.run(30, forward)
  assert.ok(pastEdge(v) > 2 && v.speed > 9)
  assert.equal(v.condition, 100)
  assert.deepEqual(r.impacts, [])
  checkTickets(r, v, 1)
  r.run(30, forward)
  const remaining = v.condition
  assert.ok(remaining < 100)
  r.run(240, forward)
  assert.equal(v.condition, remaining)
  assert.deepEqual(r.impacts.map(i => i.kind), ['curb'])
  assert.ok(v.kerb && v.kerb.nz < -.9 && pastEdge(v) > 4 && pastEdge(v) < 5)
  checkTickets(r, v, 1)
  const edge = v.z
  r.run(72, reverse)
  assert.ok(edge - v.z > 2)
  r.run(120, forward)
  assert.deepEqual(r.impacts.map(i => i.kind), ['curb', 'curb'])
  assert.ok(v.condition < remaining)
  checkTickets(r, v, 1)
})

test('福华三路南北两侧可上步道再倒回，六秒内重入合并罚款，非执法时段只提醒', async t => {
  const r = await streetRig(t)
  const { set } = await import('../../store.js')
  for (const side of [-1, 1]) for (const hour of [10, 19]) {
    const [x, z] = mainPoint(-200, side * (HALF - 1.5))
    const v = approach(r, { x: x / 5, z: z / 5, yaw: side < 0 ? Math.PI : 0 }, 6)
    set({ minute: hour * 60 })
    const distance = () => (v.z - medianZ(v.x)) * side - HALF
    const tickets = hour === 10 ? 1 : 0
    const entries = []
    function move(input) {
      const { events, barrier } = r.step(input)
      assert.equal(barrier, null)
      for (const event of events) {
        assert.equal(event, 'sidewalk')
        entries.push(Date.now())
      }
    }
    for (let i = 0; i < 50; i++) move(null)
    assert.ok(distance() > 2.9 && v.speed > 0)
    assert.equal(entries.length, 1)
    assert.match(r.state().toast?.text ?? '', tickets ? /罚款 ¥20/ : /非执法时段.*仅提醒/)
    checkTickets(r, v, tickets)
    for (let i = 0; i < 180 && distance() > -1.5; i++) move(reverse)
    assert.ok(distance() <= -1.5 && v.speed < 0)
    assert.equal(entries.length, 1)
    for (let i = 0; i < 180 && distance() < 1; i++) move(forward)
    assert.ok(distance() >= 1 && v.speed > 0)
    assert.equal(entries.length, 2)
    assert.ok(entries[1] > entries[0] && entries[1] - entries[0] < 6000)
    assert.deepEqual(r.impacts, [])
    assert.equal(v.condition, 100)
    checkTickets(r, v, tickets)
  }
})
