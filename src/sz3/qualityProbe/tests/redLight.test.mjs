import test from 'node:test'
import assert from 'node:assert/strict'
import { STOPS, signalAt, laneAt } from '../../avenue/axis.js'
import { advanceTraffic, bindTraffic, createContacts } from '../../avenue/mobileCollision.js'
import { createFlow, stepFlow } from '../../avenue/trafficFlow.js'
import { bindPedestrians, personRadius } from '../../avatar/crowdMotion.js'
import { fixtures } from '../fixtures.js'
import { selectRedLight } from '../redLight.js'
import { observeRoadClock, sampleRoadClock } from '../roadClock.js'
import { dt, streetRig, fleet } from './streetRig.mjs'

const hatch = fleet.find(v => v.id === 'city-hatch').model

test('signal sampling is ephemeral, exclusive and never fabricates a missing phase', () => {
  sampleRoadClock(60)
  const clock = observeRoadClock()
  try {
    assert.equal(clock.read(), null)
    assert.throws(observeRoadClock, /等待时钟/)
    for (const seconds of [undefined, null, NaN, Infinity, -1]) {
      sampleRoadClock(seconds)
      assert.equal(clock.read(), null)
      assert.equal(selectRedLight(seconds, { vehicles: [] }), null)
    }
    sampleRoadClock(0)
    assert.equal(clock.read(), 0)
  } finally {
    clock.dispose()
  }
  const next = observeRoadClock()
  assert.equal(next.read(), null)
  next.dispose()
})

test('each phase chooses a real red with margin, skipping occupied lanes without moving parked vehicles', () => {
  const drive = { vehicles: [] }
  for (let seconds = 0; seconds < 42; seconds += .5) {
    const spot = selectRedLight(seconds, drive)
    assert.ok(spot)
    assert.equal(signalAt(spot.stop, seconds), 'red')
    assert.equal(signalAt(spot.stop, seconds + 6), 'red')
    assert.ok((spot.line - spot.x) * spot.dir > 0)
    assert.equal(spot.line, spot.stop.x - spot.dir * spot.stop.half)
  }
  for (let n = 0; n < 24; n++) {
    const p = selectRedLight(4, drive)
    if (!p) break
    drive.vehicles.push(Object.freeze({ x: p.x * 5, z: p.z * 5 }))
  }
  assert.ok(drive.vehicles.length)
  assert.equal(selectRedLight(4, drive), null)
})

async function fixtureRig(t, traffic) {
  const rig = await streetRig(t)
  const { set, update } = await import('../../store.js')
  const { drive } = await import('../../../drive/store.js')
  const flow = createFlow(STOPS, signalAt)
  const contacts = createContacts()
  if (traffic) {
    for (let step = 1; step <= 120; step++) stepFlow(flow, step * dt, dt)
    t.after(bindTraffic(flow))
    rig.place({ x: -26.2, z: -71, yaw: -3.124, model: hatch })
  }
  const qa = {
    read: () => ({ ready: true }),
    async place({ spot, kind }) {
      assert.equal(spot, 'eastbound')
      assert.equal(kind, 'car')
      rig.place({ ...laneAt(-127, 1, 1), model: hatch })
    },
  }
  function step(input) {
    const result = rig.step(input)
    const seconds = performance.now() / 1000, v = drive.vehicle
    update(dt)
    sampleRoadClock(seconds)
    if (traffic) advanceTraffic(flow, contacts, seconds, dt, [v.x / 5, v.z / 5], v, [v], rig.hit)
    return result
  }
  const api = fixtures({ qa, drive, getState: rig.state, set, check() {},
    async pause(ms) {
      for (let i = 0; i < ms / (1000 * dt); i++) step()
    } })
  return { ...rig, api, drive, step }
}

test('stationary hatch clears the real red line under power, without a scripted offense or traffic collision', async t => {
  const r = await fixtureRig(t, true)
  const initial = r.state()
  const position = await r.api.placeRedLight()
  const v = r.drive.vehicle
  const stop = STOPS.find(s => s.name === position.stop)
  assert.equal(signalAt(stop, position.seconds), 'red')
  assert.equal(signalAt(stop, position.seconds + 5), 'red')
  assert.ok(position.remaining >= 5)
  assert.equal(position.seconds, performance.now() / 1000)
  assert.equal(r.state().day, 6)
  assert.equal(r.state().minute, 600)
  assert.equal(r.state().toast, null)
  assert.equal(v.speed, 0)
  assert.ok(Math.abs((position.lineX - v.x) * position.dir - position.centreGapM) < 1e-7)
  for (let i = 0; i < 5; i++) assert.deepEqual(r.step().events, [])
  let events = []
  for (let i = 0; !events.length && i < 24; i++) events = r.step({ throttle: 1 }).events
  assert.deepEqual(events, ['red'])
  assert.ok((v.x - position.lineX) * position.dir > 0)
  assert.equal(r.state().minute, 600)
  assert.match(r.state().toast.text, /闯红灯.*仅提醒/)
  assert.equal(r.state().money, initial.money)
  assert.equal(r.state().law.count, 0)
  assert.deepEqual(r.state().law.history, [])
  assert.deepEqual(r.impacts, [])
})

test('queued red approaches leave the player parked until an actual traffic gap opens', async t => {
  const flow = createFlow(STOPS, signalAt)
  t.after(bindTraffic(flow))
  let now = 0
  t.mock.method(performance, 'now', () => now)
  const state = { day: 1, minute: 530 }
  const drive = { mode: 'walk', vehicle: null, vehicles: [] }
  function frame() {
    now += 50
    if (now % 500 === 0) state.minute++
    sampleRoadClock(now / 1000)
    stepFlow(flow, now / 1000, .05)
  }
  for (let i = 0; i < 200; i++) frame()
  assert.equal(selectRedLight(now / 1000, drive), null)
  let boarded = 0
  const api = fixtures({ drive, getState: () => state, set: patch => Object.assign(state, patch),
    check() {}, async pause(ms) { for (let i = 0; i < ms; i += 50) frame() },
    qa: { read: () => ({ ready: true }), async place() {
      assert.ok(selectRedLight(now / 1000, drive))
      assert.equal(state.day, 1)
      boarded++
      const v = { kind: 'car', speed: 0, vx: 0, vz: 0, driving: true }
      Object.assign(drive, { mode: 'drive', vehicle: v, vehicles: [v] })
      frame()
      frame()
    } },
  })
  const result = await api.placeRedLight()
  assert.equal(boarded, 1)
  assert.ok(result.seconds > 10 && result.seconds < 40)
  assert.equal(signalAt(STOPS.find(s => s.name === result.stop), result.seconds), 'red')
  assert.deepEqual(state, { day: 6, minute: 600 })
})

test('weekday fixture starts clear of a real actor, first contact needs throttle and occurs at 10:00', async t => {
  const r = await fixtureRig(t, false)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const actor = { x: 0, z: 0, placed: true, generation: 2 }
  t.after(bindPedestrians({ active: 1, walkers: [actor] }))
  await r.api.placePedestrian()
  const v = r.drive.vehicle
  const distance = Math.hypot(v.x - actor.x * 5, v.z - actor.z * 5)
  const gap = distance - v.spec.length / 2 - personRadius * 5
  assert.ok(Math.abs(gap - .10) < .001, 'the compact car must start exactly 10 cm clear of the pedestrian')
  for (let i = 0; i < 5; i++) r.step()
  assert.deepEqual(r.impacts, [])
  assert.equal(r.state().law.count, 0)
  for (let i = 0; !r.impacts.length && i < 24; i++) r.step({ throttle: 1 })
  assert.equal(r.impacts.length, 1)
  assert.equal(r.impacts[0].kind, 'pedestrian')
  assert.equal(r.state().law.history[0].minute, 600)
  assert.equal(r.state().law.history[0].day, 1)
})

test('missing canvas clock and lost QA session abort without rewriting the calendar and release the wait', async t => {
  let now = 0, cancel = false
  t.mock.method(performance, 'now', () => now)
  const v = { driving: true, kind: 'car', x: 1, z: 2, vx: 0, vz: 0, speed: 0 }
  const api = fixtures({
    drive: { mode: 'drive', vehicle: v, vehicles: [v] },
    qa: { async place() {}, read: () => ({ ready: true }) },
    getState: () => ({ day: 2, minute: 911 }),
    set: () => assert.fail('unexpected calendar write'),
    check() { if (cancel) throw new Error('session ended') },
    async pause(ms) { now += ms },
  })
  await assert.rejects(api.placeRedLight(), /时钟超时/)
  const pending = api.placeRedLight()
  await assert.rejects(api.damage(50), /正在布景/)
  cancel = true
  await assert.rejects(pending, /session ended/)
  assert.deepEqual([v.x, v.z], [1, 2])
  const next = observeRoadClock()
  next.dispose()
})
