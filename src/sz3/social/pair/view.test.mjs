import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Quaternion} from 'three'
import {decodePair, FRAME, NEAR, FAR} from './wire.js'
import {createPairView} from './view.js'

const origin = Object.freeze({scene:'street', x:1, y:.075, z:0, pose:0, car:0})
const driver = Object.freeze({scene:'street', x:0, y:.061, z:0, yaw:0, pose:7, car:1})
const session = Object.freeze({id:41, born:1797500000000, nonce:29, car:1,
  startedAt:0, origin, driver})
const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a-b) < e, a + ' vs ' + b)
const quaternion = s => new Quaternion(s.qx, s.qy, s.qz, s.qw)

function frame(seq = 1, ms = 0, {car = 1, x = 0, y = .061, z = 0, yaw = 0,
  orbit = 0, arm = 1.68, dy = .83, far = false, fov = 55, sign = 1} = {}) {
  const dx = -Math.sin(orbit) * arm, dz = -Math.cos(orbit) * arm
  const camera = new PerspectiveCamera()
  camera.position.set(dx, dy, dz)
  camera.lookAt(-dx/2, .235, -dz/2)
  const q = camera.quaternion.toArray().map(n => n * sign)
  const f = decodePair([1, FRAME, session.id, session.born, session.nonce, seq, ms,
    car, x, y, z, yaw, far ? FAR : NEAR, dx, dy, dz, ...q, fov])
  assert.ok(f)
  return f
}

test('a first frame needs the accepted ticket, street poses and a nearby matching car', () => {
  const f = frame()
  assert.equal(createPairView().push(f, 0), false)
  for (const patch of [
    {origin:null}, {origin:{...origin, scene:'indoor'}}, {origin:{...origin, gesture:30}},
    {origin:{...origin, pose:7}}, {origin:{...origin, x:1.61}}, {driver:{...driver, scene:'roof'}},
    {origin:{...origin, car:undefined}}, {driver:{...driver, gesture:31}},
    {driver:{...driver, pose:0}}, {driver:{...driver, car:2}}, {driver:{...driver, yaw:1}},
    {driver:{...driver, x:.5}}, {startedAt:NaN}, {id:7}, {nonce:8}, {born:9},
  ]) {
    assert.equal(createPairView({...session, ...patch}).push(f, 50), false)
  }
  const view = createPairView(session)
  for (const invalid of [null, frame(1, 0, {x:100}), frame(1, 0, {car:2}), frame(1, 1000),
    {...f, op:4}, {...f, fov:96}, {...f, qx:7}, {...f, yaw:NaN}, {...f, car:0},
    {...f, action:'drive'}, {...f, get dx() { assert.fail('getter') }}]) {
    assert.equal(view.push(invalid, 50), false)
    assert.equal(view.sample(50), null)
  }
  assert.equal(view.push(f, 50), true)
  assert.equal(view.sample(50).seq, 1)
})

test('render data is detached from sources, other sessions and the live buffer', () => {
  const start = {...origin}, vehicle = {...driver}
  const view = createPairView({...session, origin:start, driver:vehicle})
  const separate = createPairView(session)
  start.x = vehicle.x = 500
  const f = {...frame()}
  assert.ok(view.push(f, 0))
  f.x = 5
  const out = view.sample(0)
  assert.equal(out.x, 0)
  assert.deepEqual(Object.keys(out).sort(), ['seq','ms','car','view','stale','x','y','z','yaw',
    'dx','dy','dz','qx','qy','qz','qw','fov'].sort())
  out.x = 9
  assert.equal(view.sample(0).x, 0)
  assert.equal(separate.sample(0), null)
  view.clear()
  view.clear()
  assert.equal(view.sample(1), null)
  assert.equal(view.push(frame(2, 100), 100), false)
  assert.ok(separate.push(frame(), 100))
})

test('one timeline for reversing, crossing pi, short quaternion arc, FOV and view switches', () => {
  const yaw = Math.PI - .08
  const view = createPairView({...session, driver:{...driver, yaw}})
  const a = frame(1, 0, {yaw, orbit:3})
  const b = frame(2, 100, {z:-.5, yaw:-yaw, orbit:-3, arm:2.6, dy:1.22, far:true, fov:65})
  assert.ok(view.push(a, 50))
  assert.ok(view.push(b, 150))
  const mid = view.sample(210)
  assert.equal(mid.seq, 1)
  assert.equal(mid.ms, 50)
  assert.equal(mid.view, 'near')
  close(mid.z, -.25)
  close(Math.abs(mid.yaw), Math.PI)
  close(mid.fov, 60)
  for (const k of ['dx', 'dy', 'dz']) close(mid[k], (a[k]+b[k])/2)
  const expected = quaternion(a).slerp(quaternion(b), .5)
  close(quaternion(mid).angleTo(expected), 0, 1e-6)
  const end = view.sample(260)
  assert.equal(end.seq, 2)
  assert.equal(end.view, 'far')
  assert.equal(end.z, -.5)
  assert.equal(view.sample(420).ms, 100)
})

test('q and -q remain stationary, abrupt wall retraction and free orbit are legal', () => {
  const view = createPairView(session)
  assert.ok(view.push(frame(), 0))
  assert.ok(view.push(frame(2, 84, {sign:-1}), 84))
  close(quaternion(view.sample(152)).angleTo(quaternion(frame())), 0, 1e-6)
  assert.ok(view.push(frame(3, 168, {arm:.37, dy:.44, orbit:1.2}), 168))
  assert.ok(view.push(frame(4, 252, {arm:.42, dy:.6, orbit:2.4}), 252))
  close(quaternion(view.sample(320)).length(), 1)
})

test('out-of-order, replayed, foreign, jumping or backlogged packets cannot advance the buffer', () => {
  const view = createPairView(session)
  assert.ok(view.push(frame(), 0))
  assert.ok(view.push(frame(3, 166), 166))
  const f = frame(4, 250)
  assert.equal(view.push(f, 160), false)
  assert.equal(view.push(f, NaN), false)
  for (const invalid of [frame(2, 83), frame(3, 250), frame(4, 166), frame(4, 150),
    {...f, id:40}, {...f, born:2}, {...f, nonce:3}, {...f, car:2}, frame(4, 399),
    frame(4, 250, {x:1.7}), frame(4, 250, {yaw:2}), frame(4, 250, {orbit:Math.PI}),
    frame(4, 250, {fov:95}), frame(4, 250, {y:.31})]) {
    assert.equal(view.push(invalid, 250), false)
  }
  assert.ok(view.push(f, 250))
  assert.equal(view.push(frame(5, 333), 260), false)
  assert.equal(view.push(frame(5, 333), 550), false)
  assert.equal(view.sample(550).seq, 4)
  assert.ok(view.push(frame(8, 583), 583))
  assert.ok(view.push(frame(15, 1166, {x:2}), 1166))
  assert.equal(view.sample(1166).seq, 15)
})

test('model speeds, rolling receive limit and timeouts use local monotonic time', () => {
  const fast = createPairView({...session, car:9, driver:{...driver, car:9}})
  assert.ok(fast.push(frame(1, 0, {car:9}), 50))
  assert.ok(fast.push(frame(2, 84, {car:9, x:1.63}), 95))
  const busy = createPairView(session)
  for (let i = 0; i < 18; i++) assert.ok(busy.push(frame(i+1, i*50), i*50))
  assert.equal(busy.push(frame(19, 900), 900), false)
  assert.ok(busy.push(frame(21, 1000), 1000))
  const view = createPairView(session)
  assert.ok(view.push(frame(), 0))
  assert.equal(view.sample(350).stale, false)
  assert.equal(view.sample(351).stale, true)
  assert.equal(view.push(frame(), 1950), false)
  assert.equal(view.push(frame(25, 2000), 2000), false)
  assert.equal(view.sample(2000), null)
  assert.equal(view.push(frame(26, 2083), 2083), false)
  assert.equal(createPairView(session).push(frame(), 2000), false)
})

test('12 Hz with 50 ±20 ms one-way delay, then 30 seconds stationary, no fast-forward', () => {
  const view = createPairView(session)
  const ages = []
  let next = 0, previous = 0
  for (let now = 0; now <= 40000; now += 10) {
    const ms = Math.round(next * 1000 / 12)
    const at = ms + 50 + [0, 20, -20, 10, -10][next % 5]
    if (now >= at) {
      const z = -Math.min(ms, 10000) * .005
      assert.ok(view.push(frame(next+1, ms, {z}), at))
      next++
    }
    const sample = view.sample(now)
    if (!sample) {
      assert.ok(now < 50)
      continue
    }
    assert.ok(sample.ms >= previous)
    assert.equal(sample.stale, false)
    close(sample.z, -Math.min(sample.ms, 10000) * .005, .05)
    previous = sample.ms
    ages.push(now - sample.ms)
  }
  ages.sort((a, b) => a-b)
  assert.ok(ages[Math.floor(.95 * ages.length)] <= 250)
  close(view.sample(40000).z, -50)
})
test('a late first frame can settle once without replay or extra lifetime', () => {
  for(const skew of [121, 180, 310, 630]){
    const start=9654,view=createPairView({...session,startedAt:start})
    assert(view.push(frame(1,0),start+skew))
    assert(!view.push(frame(2,skew+150),start+skew+100),'future')
    assert(!view.push(frame(2,skew+100,{x:4}),start+skew+100),'teleport')
    assert(view.push(frame(2,skew+100),start+skew+100))
    assert.equal(view.sample(start+skew+100).seq,2)
    assert(view.push(frame(3,skew+183),start+skew+183))
    assert(!view.push(frame(4,skew+266),start+skew+500),'backlog')
    assert.equal(view.sample(start+skew+2183),null)
  }
})
test('calibration never rolls forward to accept accelerated remote clocks', () => {
  const view=createPairView(session)
  assert(view.push(frame(1,0),400))
  assert(view.push(frame(2,300),500)) // apparent transit 200
  assert.equal(view.sample(500).seq,2)
  assert(!view.push(frame(3,600),600)) // apparent transit 0
  assert(view.push(frame(3,500),700))
  assert(!view.push(frame(4,2190),2190))
  const steady=createPairView(session)
  assert(steady.push(frame(1,0),350))
  assert(steady.push(frame(2,1000),1350))
  assert(!steady.push(frame(3,1990),2000),'no late reset')
  assert(steady.push(frame(3,2000),2350))
})
