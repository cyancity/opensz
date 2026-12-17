import test from 'node:test'
import assert from 'node:assert/strict'
import { parkedMinute, watchPark } from './session.js'

function fixture() {
  const car = { kind: 'car', x: 10, z: 4, yaw: .3, speed: 0, vx: 0, vz: 0, yawRate: 0 }
  const player = { pos: [2, 1.2] }
  const drive = { mode: 'drive', vehicle: car, vehicles: [car] }
  function exit() {
    drive.mode = 'walk'
    drive.vehicle = null
    player.nearVehicleState = car
    car.driving = false
    car.speed = car.vx = car.vz = car.yawRate = 0
  }
  return { drive, player, car, exit }
}

test('a parked vehicle seen on foot is not a drive; a moving F exit cannot retroactively count as a stop', () => {
  for (const patch of [{ speed: 5 }, { speed: -1 }, { vz: .4 }, { vx: -.45 }, { yawRate: .2 },
    { paused: true }, { kind: 'moto' }, { kind: 'bicycle' }]) {
    const { drive, player, car, exit } = fixture()
    const minute = parkedMinute()
    Object.assign(car, patch)
    assert.equal(minute.sample(drive, player, 0), null)
    exit()
    car.paused = false
    assert.equal(minute.sample(drive, player, 1000), null)
    assert.equal(minute.sample(drive, player, 3000), null)
    assert.equal(parkedMinute().sample(drive, player, 3000), null)
  }
})

test('the minute starts at a genuine stopped exit; reading is not cut off by a timer', () => {
  const { drive, player, car, exit } = fixture()
  const minute = parkedMinute()
  minute.sample(drive, player, 0)
  exit()
  player.nearVehicleState = null
  assert.equal(minute.sample(drive, player, 400), car)
  player.nearVehicleState = car
  assert.equal(minute.sample(drive, player, 60399), car)
  assert.equal(minute.sample(drive, player, 60400, true), car)
  assert.equal(minute.sample(drive, player, 60400), null)
  assert.equal(minute.sample(drive, player, 60401, true), null)
  for (const accepted of [true, false]) {
    const f = fixture(), next = parkedMinute(() => accepted)
    next.sample(f.drive, f.player, 0)
    f.exit()
    assert.equal(next.sample(f.drive, f.player, accepted ? 319 : 800), null)
  }
})

test('a change of vehicle, movement, leaving the door, preview or travel invalidates even an open card', () => {
  for (const invalidate of [
    ({ drive }) => { drive.bicycle = true },
    ({ drive }) => { drive.photoActive = true },
    ({ drive }) => { drive.vehicles = [] },
    ({ drive, car }) => { drive.mode = 'drive'; drive.vehicle = car },
    ({ player }) => { player.requestCar = 'city-hatch' },
    ({ player }) => { player.calledVehicle = {} },
    ({ player }) => { player.nearVehicleState = { kind: 'bicycle' } },
    ({ player }) => { player.pos = [2, 1.41] },
    ({ car }) => { car.yaw += .2 },
    ({ car }) => { car.x += .1 },
    ({ car }) => { car.driving = true },
    ({ car }) => { car.speed = .2 },
  ]) {
    const f = fixture(), m = parkedMinute()
    const at = time => m.sample(f.drive, f.player, time, true)
    at(30)
    f.exit()
    assert.equal(at(500), f.car)
    invalidate(f)
    assert.equal(at(501), null)
  }
})

test('door subscription rechecks a tap, survives the null-nearest frame and never polls idle pedestrians', () => {
  const { drive, player, car, exit } = fixture()
  const frames = new Set(), changes = []
  let event, now = 0, menu = false
  const timers = {
    setInterval(fn) { frames.add(fn); return fn },
    clearInterval(fn) { frames.delete(fn) },
  }
  const local = watchPark({
    drive, player, timers, clock: () => now,
    onDrive(fn) { event = fn; return () => { event = null } },
    reading: () => false, change: v => changes.push(v),
    valid: v => menu && player.nearVehicleState === v,
  })
  assert.equal(frames.size, 1)
  now = 720
  exit()
  player.nearVehicleState = null
  event()
  menu = true
  assert.equal(local.sync(), null)
  player.nearVehicleState = car
  for (const fn of frames) fn()
  assert.deepEqual(changes, [car])
  menu = false
  assert.equal(local.sync(), null)
  menu = true
  assert.equal(local.sync(), car)
  player.pos = [2, 2]
  assert.equal(local.sync(), null)
  assert.equal(frames.size, 0)
  player.pos = [2, 1.2]
  assert.equal(local.sync(), null)
  assert.deepEqual(changes, [car, null, car, null])
  local.dispose()
  assert.equal(event, null)
  assert.equal(frames.size, 0)
  assert.equal(local.sync(), null)
})
