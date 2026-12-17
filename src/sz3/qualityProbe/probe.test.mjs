import test from 'node:test'
import assert from 'node:assert/strict'
import { installP0, isolated } from './index.js'
import { connectSamples, p0Sample } from './samples.js'
import { fixtures, lowerCondition } from './fixtures.js'
import { snapshot } from './snapshot.js'
import { assessOffense, isRestricted } from '../order/law.js'
import { bindPedestrians, hitPedestrians, personRadius } from '../avatar/crowdMotion.js'
import { fillPuffs, makePuffs } from '../vehicleSmokeData.js'
import { gesturePose, startGesture, tickGesture, stopGesture } from '../avatar/gestures.js'
import { view } from '../guide/camera.js'
import { touch, steering } from '../touch/input.js'

function car(condition = 100) {
  return {
    id: 'test', kind: 'car', spec: { length: 4.3, width: 1.76 }, x: -600, z: -350, groundY: .096,
    condition, speed: 0, yaw: Math.PI / 2, vx: 0, vz: 0, driving: true, nextDamage: 0,
  }
}

test('only the installed localhost QA object and matching bound save qualify', () => {
  const qa = { read() {}, place() {} }
  const location = { hostname: '127.0.0.1', search: '?qa=1&profile=qa' }
  const win = { location, __cityQA: qa }
  const key = 'opensz-save-v1:qa'
  assert.ok(isolated(win, qa, key))
  assert.ok(!isolated(win, { ...qa }, key))
  assert.ok(!isolated(win, qa, 'opensz-save-v1'))
  assert.ok(!isolated(win, qa, key + '1'))
  location.hostname = 'localhost.example'
  assert.ok(!isolated(win, qa, key))
  location.hostname = 'localhost'
  for (const search of ['?perf=1', '?qa=0&profile=qa', '?qa=1&profile=primary']) {
    location.search = search
    assert.ok(!isolated(win, qa, key))
  }
  location.search = '?qa=1&profile=city-qa_2'
  assert.ok(isolated(win, qa, 'opensz-save-v1:city-qa_2'))
  installP0(qa)()
  assert.equal(qa.p0, undefined)
  assert.equal(p0Sample, null)
})

test('damage respects production cooldown, limp mode and engine failure, never heals', async () => {
  const v = { ...car(), vx: 22, speed: 22, engineRpm: 4100, gear: 3, throttle: 1, nextDamage: 125 }
  let now = 0
  const lower = n => lowerCondition(n, () => v, async ms => { now += ms }, () => now)
  await assert.rejects(lower(25))
  assert.equal(await lower(50), 50)
  assert.ok(now >= 125 + 1350)
  assert.equal(v.limp, false)
  assert.equal(await lower(30), 30)
  assert.equal(v.limp, true)
  assert.ok(v.speed <= 40 / 3.6)
  await assert.rejects(lower(50))
  assert.equal(v.condition, 30)
  await lower(0)
  assert.equal(v.condition, 0)
  assert.equal(v.driving, true)
  assert.equal(v.handbrake, true)
  assert.deepEqual([v.vx, v.vz, v.speed, v.gear, v.engineRpm, v.throttle], [0, 0, 0, 0, 0, 0])
  assert.equal(v.repairAt, 30125)
})

test('pending damage aborts if the driver changes cars or a natural impact crosses the target', async () => {
  const a = car(60), b = car()
  a.nextDamage = 100
  let current = a
  await assert.rejects(lowerCondition(50, () => current, async () => { current = b }, () => 0))
  assert.equal(a.condition, 60)
  assert.equal(b.condition, 100)
  await assert.rejects(lowerCondition(50, () => a, async () => { a.condition = 48 }, () => 0))
  assert.equal(a.condition, 48)
})

test('only a synchronous flash dispatch confirms a pulse and stale shake is never reused', async t => {
  const samples = connectSamples()
  t.after(() => samples.dispose())
  p0Sample.impact({ fx: true, shakeMs: 220, strength: .6 })
  assert.equal(samples.read().impact.fx, undefined)
  p0Sample.flash()
  assert.deepEqual(samples.read().impact, { fx: true, shakeMs: 220, strength: .6 })
  p0Sample.impact({ shakeMs: 150 })
  await Promise.resolve()
  p0Sample.flash()
  assert.deepEqual(samples.read().impact, { fx: true })
})

test('real fleet buffers separate smoke, sparks and ring, including zero on repair', t => {
  const samples = connectSamples()
  t.after(() => samples.dispose())
  const v = car(0), other = car(50)
  const data = makePuffs(2)
  v.driving = false
  v.repairAt = 16000
  assert.deepEqual(samples.vehicle(v), {})
  const start = fillPuffs(data, [other], 0, 0, 1000)
  const end = fillPuffs(data, [other, v], 0, 0, 1000)
  p0Sample.beginSmoke([other, v])
  p0Sample.smoke(other, data.params, 0, start)
  p0Sample.smoke(v, data.params, start, end)
  assert.equal(samples.vehicle(other).particles, 10)
  assert.equal(samples.vehicle(other).smoke, 'grey')
  assert.equal(samples.vehicle(v).particles, 30)
  assert.equal(samples.vehicle(v).smoke, 'dense')
  assert.equal(samples.vehicle(v).ring, .5)
  v.condition = 30
  assert.deepEqual(samples.vehicle(v), {})
  p0Sample.beginSmoke([v])
  p0Sample.smoke(v, data.params, 0, fillPuffs(data, [v], 0, 0, 1000))
  assert.equal(samples.vehicle(v).particles, 20)
  assert.equal(samples.vehicle(v).sparks, 4)
  assert.equal(samples.vehicle(v).smoke, 'black')
  assert.ok(Math.abs(samples.vehicle(v).opacity - .71) < 1e-6)
  v.condition = 100
  p0Sample.beginSmoke([v])
  assert.equal(samples.vehicle(v).particles, 0)
  assert.equal(samples.vehicle(v).ring, undefined)
  assert.deepEqual(samples.vehicle(other), {})
})

test('launch observations copy only the active car timing and ready state', t => {
  const samples = connectSamples()
  t.after(() => samples.dispose())
  const v = { ...car(), launchHold: 2, launchReady: true, launchDrive: 0, launchPhase: .125 }
  const drive = { mode: 'drive', vehicle: v, vehicles: [v] }
  const win = { document: { documentElement: { dataset: {} }, querySelector: () => null }, navigator: {} }
  const read = () => snapshot(win, { day:1, minute:600 }, {}, drive, v, samples).vehicle
  const ready = read()
  assert.deepEqual([ready.launchHold, ready.launchReady, ready.launchDrive], [2, true, 0])
  assert.equal(ready.launchPhase, undefined)
  ready.launchReady = false
  assert.equal(v.launchReady, true)
  Object.assign(v, { launchHold:0, launchReady:false, launchDrive:1.1 })
  const moving = read()
  assert.deepEqual([moving.launchHold, moving.launchReady, moving.launchDrive], [0, false, 1.1])
  assert.equal(ready.launchDrive, 0)
  drive.vehicles.length = 0
  assert.equal(read(), undefined)
})

test('spawn is retained and detached samples never expose actors, assets or history', t => {
  const samples = connectSamples()
  t.after(() => { samples.dispose(); stopGesture(); view.camera = null; touch.x = steering.axis = 0 })
  const v = car(30)
  const drive = { mode: 'drive', vehicle: v, vehicles: [v] }
  const state = { day: 1, minute: 600, money: 175, camMode: 'third',
    law: { count: 2, lockedUntil: 0, history: [{ at: 125, kind: 'pedestrian' }, { at: 123 }] } }
  const marker = { closest: () => null, checkVisibility: () => true, hasAttribute: () => true }
  const win = {
    document: { documentElement: { dataset: { art: 'bc' } },
      querySelector: s => s.includes('marker') ? marker : null },
    navigator: { userAgent: 'iPhone' }, visualViewport: { width: 375, height: 812 },
  }
  const read = () => snapshot(win, state, {}, drive, v, samples)
  assert.equal(read().impact, undefined)
  assert.equal(read().law.lastContactAt, 0)
  assert.equal(read().vehicle.particles, undefined)
  p0Sample.spawn(0, 0, [{ placed: false }, { placed: true, x: .3, z: .4 }], 2)
  p0Sample.spawn(0, 0, [{ placed: true, x: 0, z: 0 }], 1)
  p0Sample.map({ chunks: 3, labels: 2, segments: 7, hatched: true, asset: v })
  p0Sample.impact({ fx: false, shakeMs: 0, vehicle: v })
  p0Sample.camera(v, 'near')
  p0Sample.trialIcon(false)
  view.camera = { matrixWorld: { elements: { 8: 1, 10: 0 } } }
  touch.x = .4
  steering.axis = -.5
  startGesture('wave')
  tickGesture(.1, {})
  const a = read()
  assert.equal(a.spawnNearestM, 2.5)
  assert.equal(a.trialIcon, false)
  assert.equal(a.touch.x, .4)
  assert.equal(a.touch.axis, -.5)
  assert.equal(a.screen.guide, true)
  assert.equal(a.guide.edge, true)
  assert.deepEqual(a.art, { preset: 'bc', switchVisible: false })
  assert.deepEqual(a.camera, { mode: 'near', yaw: Math.PI / 2 })
  assert.equal(a.gesture.id, 'wave')
  assert.ok(a.gesture.weight > 0 && a.gesture.weight === gesturePose.weight)
  assert.equal(a.law.at, 125)
  assert.equal(a.law.history, undefined)
  assert.equal(a.vehicle.spec, undefined)
  assert.equal(a.map.asset, undefined)
  assert.deepEqual(a.impact, { fx: false, shakeMs: 0 })
  a.map.chunks = 0
  a.vehicle.condition = 0
  assert.equal(read().map.chunks, 3)
  assert.equal(v.condition, 30)
  drive.mode = 'walk'
  drive.vehicle = null
  assert.equal(read().vehicle.id, v.id)
  assert.equal(read().camera.mode, 'third')
  drive.vehicles = [car()]
  assert.equal(read().vehicle, undefined)
  samples.dispose()
  assert.equal(p0Sample, null)
})

test('setup leaves history and wallet intact, actual forward motion intersects the held actor', async t => {
  const samples = connectSamples()
  const walkers = [{ placed: true, x: 0, z: 0, generation: 1 }]
  const release = bindPedestrians({ active: 1, walkers })
  t.after(() => { release(); samples.dispose() })
  const v = car()
  const drive = { mode: 'drive', vehicle: v, vehicles: [v] }
  const law = { count: 1, lockedUntil: 0, history: [{ kind: 'pedestrian', at: 1 }] }
  const state = { money: 173, day: 2, minute: 840, law }
  const qa = { read: () => ({ ready: true }), async place(p) { assert.equal(p.spot, 'eastbound') } }
  const api = fixtures({
    qa, drive, getState: () => state, check() {}, pause: async () => { state.minute++ },
    set(patch) { assert.deepEqual(patch, { day: 1, minute: 600 }); Object.assign(state, patch) },
  })
  const staging = api.placePedestrian()
  await assert.rejects(api.damage(0))
  await staging
  assert.equal(state.law, law)
  assert.equal(state.money, 173)
  assert.equal(samples.read().lastContactAt, 0)
  const body = { x: v.x / 5, z: v.z / 5, yaw: v.yaw, halfLength: v.spec.length / 10, halfWidth: v.spec.width / 10, speed: 2 }
  assert.ok(walkers[0].x - body.x > body.halfLength + personRadius)
  assert.deepEqual(hitPedestrians(body), [])
  const hits = hitPedestrians({ ...body, fromX: body.x, x: body.x + .15 })
  assert.equal(hits.length, 1)
  if (hits.length) p0Sample.contact()
  assert.ok(samples.read().lastContactAt > 0)
  assert.equal(law.count, 1)
  // A stale time stamp on its own is intentionally ignored by save migration.
  // Exercise the fixture guard with an actual three-contact driving suspension.
  const now=Date.now()
  delete state.law
  for(let i=0;i<3;i++)state.law=assessOffense(state,'pedestrian',{},now-2000+i*1000).law
  assert.equal(state.law.lockedUntil,now+300000)
  assert.equal(isRestricted(state),true)
  await assert.rejects(api.placePedestrian())
  await assert.rejects(api.damage(0))
  assert.equal(v.condition, 100)
})
