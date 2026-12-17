import test from 'node:test'
import assert from 'node:assert/strict'
import { STOPS, laneAt, signalAt } from '../../avenue/axis.js'
import { advanceTraffic, createContacts } from '../../avenue/mobileCollision.js'
import { createFlow } from '../../avenue/trafficFlow.js'
import { LIMP_KMH, REPAIR_MS } from '../../carCondition.js'
import { dt, stop, streetRig } from './streetRig.mjs'

// Each independent contact starts with two real city sedans on the same
// eastbound lane. Place the follower inside its stopping distance, or hold
// the lead car and let the player accelerate from rest. No synthetic impact.
function encounter(r, v, driverAtFault = false) {
  const flow = createFlow(STOPS, signalAt)
  const row = flow.lanes.find(l => l.dir === 1 && l.lane === 2)
  const [other, lead] = row.cars.filter(c => c.kind === 'sedan')
  other.x = v.x / 5 + (driverAtFault ? 2.1 : -1.08)
  other.v = other.cruise = driverAtFault ? 0 : 3
  other.holdUntil = driverAtFault ? 1000 : 0
  lead.x = other.x + 70
  row.cars = [other, lead]
  flow.lanes = [row]
  const contacts = createContacts()
  const before = r.impacts.length
  for (let i = 0; i < 177; i++) {
    r.step(driverAtFault && r.impacts.length === before ? { throttle: 1 } : stop)
    advanceTraffic(flow, contacts, performance.now() / 1000, dt, [v.x / 5, v.z / 5], v, [v], r.hit)
  }
  assert.equal(r.impacts.length, before + 1)
  const hit = r.impacts.at(-1)
  assert.equal(hit.kind, 'traffic')
  assert.equal(hit.driving, true)
  assert.ok(hit.closing > 4)
  assert.equal(v.speed, 0)
  return hit
}

test('深南大道停车被后车追尾三次，确有碰撞及车损，不累计主动撞车次数', async t => {
  const r = await streetRig(t)
  const v = r.place(laneAt(-122, 1, 2))
  for (let i = 0; i < 3; i++) {
    const before = v.condition
    const hit = encounter(r, v)
    assert.ok(Math.abs(hit.driverClosing) < .01)
    assert.ok(v.condition < before)
    assert.equal(v.roadStrikes?.length || 0, 0)
    assert.equal(r.state().law.count, 0)
    assert.equal(r.state().law.ordinaryCount, 0)
  }
  assert.deepEqual(r.state().law.history, [])
  assert.equal(r.state().money, 1000)
  assert.equal(r.state().hp, 100)
})

test('同一路段主动加速追尾三次才记一次反复撞车，排除责任判断从未接通的假阳性', async t => {
  const r = await streetRig(t)
  const v = r.place(laneAt(-122, 1, 2))
  for (let i = 1; i <= 3; i++) {
    const hit = encounter(r, v, true)
    assert.ok(hit.driverClosing >= 4 && hit.driverClosing >= .55 * hit.closing)
    // Only pedestrian offences count towards a driving suspension.
    const {count,ordinaryCount,history} = r.state().law
    assert.equal(count, 0)
    assert.equal(ordinaryCount, i === 3 ? 1 : 0)
    assert.equal(history.length, i === 3 ? 1 : 0)
  }
  assert.deepEqual(r.state().law.history.map(h => h.kind), ['repeatedCrash'])
  assert.equal(r.state().law.history[0].lockMinutes, 0)
})

test('追尾车损进入跛行后实跑限速，上下车沿用首次车损的期限，驾驶中也能恢复正常动力', async t => {
  const r = await streetRig(t)
  const v = r.place(laneAt(-122, 1, 2))
  for (let i = 0; i < 7 && v.condition > 30; i++) encounter(r, v)
  assert.ok(v.condition > 0 && v.condition <= 30 && v.limp)
  for (let i = 0; i < 210; i++) {
    r.step({ throttle: 1 })
    assert.ok(v.speed * 3.6 <= LIMP_KMH + 1e-6)
  }
  assert.ok(v.speed * 3.6 >= LIMP_KMH - .1)
  r.run(80, stop)
  assert.equal(v.speed, 0)
  const condition = v.condition
  const deadline = v.repairAt
  for(let i=0;i<3;i++){
    r.park(v, 400)
    r.board(v)
    r.run(2, stop)
    assert.equal(v.repairAt, deadline)
    assert.equal(v.condition, condition)
  }
  r.park(v, deadline - performance.now() - 1)
  assert.equal(v.condition, condition)
  r.board(v)
  r.run(2,stop)
  assert.equal(v.repairAt,0)
  assert.equal(v.condition, 100)
  assert.equal(v.limp, false)
  assert.equal(v.nextDamage, 0)
  r.board(v)
  r.run(108, { throttle: 1 })
  assert.ok(v.speed * 3.6 > LIMP_KMH + 5 && !v.handbrake)
  assert.equal(v.condition, 100)
  assert.equal(r.state().law.count, 0)
  assert.equal(r.state().law.ordinaryCount, 0)
})

test('车况归零的实车不能给油，完整检修后能挂挡起步，不遗留上一场碰撞', async t => {
  const r = await streetRig(t)
  const v = r.place(laneAt(-122, 1, 2))
  for (let i = 0; i < 9 && v.condition; i++) encounter(r, v)
  assert.equal(v.condition, 0)
  r.run(90, { throttle: 1 })
  assert.equal(v.speed, 0)
  assert.equal(v.gear, 0)
  const before = r.impacts.length
  r.park(v, REPAIR_MS)
  r.board(v)
  r.run(108, { throttle: 1 })
  assert.ok(v.speed * 3.6 > LIMP_KMH && v.gear >= 1)
  assert.equal(v.limp, false)
  assert.equal(v.condition, 100)
  assert.equal(r.impacts.length, before)
  assert.equal(r.state().law.count, 0)
  assert.equal(r.state().law.ordinaryCount, 0)
})
