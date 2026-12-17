import test from 'node:test'
import assert from 'node:assert/strict'
import { laneAt } from '../../avenue/axis.js'
import { pedestrianPaths } from '../../avenue/walkSafety.js'
import { bindPedestrians, getPedestrians, recoveryTime } from '../../avatar/crowdMotion.js'
import { createSteering, resetPedestrian } from '../../avatar/crowdSteering.js'
import { isRestricted } from '../../order/law.js'
import { pedestrianTarget } from '../fixtures.js'
import { dt, stop, streetRig } from './streetRig.mjs'

// Use the same car-relative position as qualityProbe.placePedestrian. Keep
// the same actor bound through recovery, including the first step afterwards.
async function encounter(t, r, x, speed = 0) {
  const { safety } = await import('../../avatar/crowdGround.js')
  const v = r.place(laneAt(x, 1, 1), speed)
  const person = { ...pedestrianTarget(v), sw: 0, s: 1, lat: 0, dir: 1, speed: .26 }
  resetPedestrian(person)
  person.chat = .8
  person.face = person.yaw
  const walkers = [person]
  const advance = createSteering(1, pedestrianPaths, safety)
  t.after(bindPedestrians({ walkers, active: 1 }))
  function step(input) {
    r.step(input)
    advance(walkers, 1, dt, v.x / 5, v.z / 5, false, true)
  }
  for (let i = 0; i < 40 && !person.down; i++) step({ throttle: 1 })
  assert.equal(getPedestrians()[0].status, 'recovering')
  assert.equal(person.touching, true)
  assert.ok(person.knockX * Math.sin(v.yaw) + person.knockZ * Math.cos(v.yaw) > .9)
  assert.ok(v.speed < r.impacts.at(-1).speed / 2)
  return { v, person, step }
}

test('深南东行三次独立行人接触依次警告、罚款、锁定，同一人倒地到起身不重复结算', async t => {
  const r = await streetRig(t)
  for (let i = 1; i <= 3; i++) {
    const { v, person, step } = await encounter(t, r, -127 + 3 * i)
    const first = v.condition
    assert.ok(first < 100)
    const { law, money, ledger } = r.state()
    assert.equal(law.count, i)
    assert.equal(law.history[0].kind, 'pedestrian')
    assert.equal(law.history[0].fine, i === 2 ? 100 : 0)
    assert.equal(money, i === 1 ? 1000 : 900)
    assert.deepEqual(ledger.map(e => e.amount), i === 1 ? [] : [-100])
    assert.equal(isRestricted(r.state()), i === 3)
    assert.equal(r.state().hp, 100)
    for (let f = 0; f < Math.ceil(recoveryTime / dt) + 15; f++) step(stop)
    assert.equal(person.down, 0)
    assert.equal(person.touching, true)
    assert.equal(getPedestrians()[0].status, 'walking')
    if (i < 3) {
      assert.equal(v.speed, 0)
      assert.equal(v.incident, null)
      // Nudge while the recovered actor still touches the bumper.
      step({ throttle: 1 })
    } else {
      assert.equal(v.paused, true)
      assert.equal(law.lockedUntil - law.history[0].at, 300000)
    }
    assert.equal(v.condition, first)
    assert.equal(r.impacts.length, i)
    assert.ok(r.impacts.every(h => h.kind === 'pedestrian' && h.driving))
    assert.equal(r.state().law.history.length, i)
    assert.equal(r.state().law.count, i)
  }
})

test('接触后不停驶离，达到时间和距离才加重，持续重叠或继续开行不重复触发', async t => {
  const r = await streetRig(t)
  const { v, step } = await encounter(t, r, -130, 9)
  const x = v.x
  for (let i = 0; i < 179; i++) step({ throttle: .2 })
  assert.ok(v.x - x > 8)
  assert.deepEqual(r.state().law.history.map(h => h.kind), ['pedestrian'])
  for (let i = 0; i < 120; i++) step({ throttle: .2 })
  const { law } = r.state()
  assert.deepEqual(law.history.map(h => h.kind), ['flee', 'pedestrian'])
  assert.equal(law.count, 3)
  assert.equal(v.incident, null)
  assert.equal(r.impacts.length, 1)
})

test('更换车或远距离重新定位，不用旧车残留的扫掠线给中途的路人记事故', async t => {
  const r = await streetRig(t)
  const v = r.place(laneAt(-127, 1, 1), 6)
  const person = { ...laneAt(-118, 1, 1), placed: true }
  t.after(bindPedestrians({ walkers: [person], active: 1 }))
  const next = laneAt(-109, 1, 1)
  v.x = next.x * 5
  v.z = next.z * 5
  r.step()
  r.place(laneAt(-127, 1, 1), 6)
  r.step()
  assert.equal(getPedestrians()[0].status, 'walking')
  assert.deepEqual(r.impacts, [])
  assert.equal(r.state().law.count, 0)
})
