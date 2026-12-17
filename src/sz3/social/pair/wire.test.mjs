import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {VEHICLE_SPECS} from '../../../drive/powertrain.js'
import {carNames} from '../pose.js'
import {createDriveFocus, stepDriveFocus} from '../../driveFocus.js'
import {responsiveFov} from '../../touch/fov.js'
import {ASK, YES, FRAME, ACK, END, NEAR, FAR, capturePairFrame, pairCarCode,
  pairSpeed, decodePair, decodePairMessage} from './wire.js'

const born = 1797500000000
const ticket = Object.freeze({scene:'street', id:4, born, nonce:9, seq:1, ms:0, car:5})
const vehicle = Object.freeze({kind:'car', spec:VEHICLE_SPECS['gpt-992-gt3'],
  x:-85, y:.05, z:-250, yaw:6.5, groundY:.1, speed:-3, impact:0})

function cameraFor(v, far, yaw = 0, pitch = 0, wall = 1) {
  const f = stepDriveFocus(createDriveFocus(), v, 1/60, far, false,
    () => true, () => wall, {yaw, pitch})
  const camera = new PerspectiveCamera(responsiveFov(f.fov, .46, true), .46)
  camera.position.set(f.x, f.y, f.z)
  camera.lookAt(f.lookX, f.lookY, f.lookZ)
  return camera
}

const capture = () => capturePairFrame(cameraFor(vehicle, false), vehicle, 'near', ticket)

test('v1 exact control arrays and envelope, no coercion or extensions', () => {
  for (const [value, expected] of [
    [[1, ASK, 4, born, 5], {op:ASK, id:4, born, car:5}],
    [[1, YES, 4, born, 9], {op:YES, id:4, born, nonce:9}],
    [[1, ACK, 4, born, 9, 1], {op:ACK, id:4, born, nonce:9, seq:1}],
    [[1, END, 4, born], {op:END, id:4, born}],
  ]) {
    assert.deepEqual(decodePairMessage({op:'pair', value}), expected)
    assert.equal(decodePairMessage({op:'other', value}), null)
    assert.equal(decodePairMessage({op:'pair', value, key:0}), null)
    assert.equal(decodePair([...value, 0]), null)
    assert.equal(decodePair(value.slice(1)), null)
    for (let i = 0; i < value.length; i++) {
      for (const n of [0, -1, .5, '1', null, NaN, Infinity, 2**53]) {
        assert.equal(decodePair(value.with(i, n)), null)
      }
    }
  }
  for (const value of [null, {}, [1, 6, 1, born], [1, ASK, 1, born, 10],
    [1, ASK, 1, born, 32], new Array(100000), new Uint8Array([1, END, 1, 1])]) {
    assert.equal(decodePair(value), null)
  }
})

test('only own dense numeric fields are read, even for loopback', () => {
  const fail = () => assert.fail('incoming code ran')
  const f = capture()
  const hole = [...f]
  delete hole[13]
  assert.equal(decodePair(hole), null)
  assert.equal(decodePair(Object.assign([...f], {toJSON:fail})), null)
  assert.equal(decodePair(Object.assign([...f], {[Symbol.iterator]:fail})), null)
  assert.equal(decodePair(Object.defineProperty([...f], '13', {get:fail})), null)
  assert.equal(decodePair(f.with(8, {valueOf:fail})), null)
  assert.equal(decodePairMessage({op:'pair', get value() { return fail() }}), null)
  assert.equal(decodePairMessage(Object.create({op:'pair', value:f})), null)
})

test('all nine public car codes match powertrain limits, unknown fallback and bikes rejected', () => {
  for (const [code, id] of carNames.entries()) {
    const spec = VEHICLE_SPECS[id]
    const ok = spec && !spec.bike
    assert.equal(pairCarCode({kind:'car', model:{id}, spec}), ok ? code : 0)
    assert.equal(!!decodePair([1, ASK, 4, born, code]), !!ok)
    if (ok) assert.ok(Math.abs(pairSpeed(code) - spec.top / 5) < 1e-9)
  }
  const hatch = VEHICLE_SPECS['city-hatch']
  assert.equal(pairCarCode({kind:'car', model:{id:'trial-mintian'}, spec:hatch}), 1)
  assert.equal(pairCarCode({kind:'car', model:{id:'trial-central'}}), 2)
  assert.equal(pairCarCode({kind:'car', model:{id:'other'}, spec:hatch}), 0)
  assert.equal(pairCarCode({...vehicle, model:{id:'city-hatch'}}), 0)
})

test('actual chase view round trip preserves world camera, final vertical FOV and street units', () => {
  for (const far of [false, true]) for (const pitch of [-.72, 0, .6]) {
    for (const wall of [0, .4, 1]) {
      const camera = cameraFor(vehicle, far, 2.9, pitch, wall)
      const before = camera.toJSON()
      const view = far ? 'far' : 'near'
      const value = capturePairFrame(camera, vehicle, view, ticket)
      assert.deepEqual(value.slice(0, 11), [1, FRAME, 4, born, 9, 1, 0, 5, -17, .11, -50])
      assert.equal(value[12], far ? FAR : NEAR)
      assert.deepEqual(value.slice(16, 20), camera.quaternion.toArray())
      const packet = JSON.stringify({op:'pair', value})
      assert.ok(Buffer.byteLength(packet) <= 512)
      const f = decodePairMessage(JSON.parse(packet))
      assert.ok(Object.isFrozen(f))
      assert.equal(f.view, view)
      assert.equal(f.fov, camera.fov)
      assert.ok(Math.abs(f.yaw - (6.5 - 2*Math.PI)) < 1e-10)
      assert.deepEqual([f.x + f.dx, f.y + f.dy, f.z + f.dz], camera.position.toArray())
      assert.deepEqual(camera.toJSON(), before)
    }
  }
})

test('no capture for a different scene, vehicle, paused drive, cockpit or invalid local data', () => {
  const camera = cameraFor(vehicle, false)
  for (const scene of ['roof', 'indoor', undefined]) {
    assert.equal(capturePairFrame(camera, vehicle, 'near', {...ticket, scene}), null)
  }
  for (const view of ['seat', 'cycle', 1, null]) {
    assert.equal(capturePairFrame(camera, vehicle, view, ticket), null)
  }
  for (const patch of [{kind:'moto'}, {kind:'cycle'}, {paused:true}, {x:'-85'}, {groundY:NaN}]) {
    assert.equal(capturePairFrame(camera, {...vehicle, ...patch}, 'near', ticket), null)
  }
  assert.equal(capturePairFrame(camera, vehicle, 'near', {...ticket, car:1}), null)
})

test('reject out-of-region, non-finite, malformed, wrong-facing and rolled frames', () => {
  const f = capture()
  for (const a of [f.slice(0, -1), [...f, 0], ...f.map((_, i) => f.with(i, NaN))]) {
    assert.equal(decodePair(a), null)
  }
  for (const [i, n] of [[0,2], [1,YES], [2,0], [3,-1], [4,0], [5,0], [6,-1], [6,.5],
    [7,10], [8,-1181], [8,809], [9,-.01], [9,1], [10,-521], [10,241], [11,3.15],
    [12,0], [12,3], [13,6], [14,-1], [15,5], [19,2], [20,39.9], [20,95.1]]) {
    assert.equal(decodePair(f.with(i, n)), null, String(i))
  }
  assert.ok(decodePair(f.with(8, 750)))
  assert.ok(decodePair(f.with(20, 40)))
  assert.ok(decodePair(f.with(20, 95)))
  for (const q of [[0,0,0,0], [0,0,0,1], [0,1,0,0]]) {
    assert.equal(decodePair([...f.slice(0, 16), ...q, 60]), null)
  }
  for (const angle of [.1, Math.PI]) {
    const camera = cameraFor(vehicle, false)
    camera.rotateZ(angle)
    assert.equal(capturePairFrame(camera, vehicle, 'near', ticket), null)
  }
  const away = cameraFor(vehicle, false)
  away.rotateY(Math.PI)
  assert.equal(capturePairFrame(away, vehicle, 'near', ticket), null)
  // A correctly level camera aimed at the chase target can still be far
  // above the allowed orbit for a short horizontal arm.
  const steep = new PerspectiveCamera()
  steep.position.set(0, 3, -.4)
  steep.lookAt(0, .235, .2)
  assert.equal(decodePair([...f.slice(0, 13), 0, 3, -.4, ...steep.quaternion.toArray(), 55]), null)
})
