import test from 'node:test'
import assert from 'node:assert/strict'
import { createVehicleState } from '../../drive/physics.js'
import { SPAWN } from '../locations.js'
import { parkingNear } from '../avenue/parking.js'
import { streetCars } from '../avenue/streetFleet.js'
import { exitSpot } from '../avenue/exitSpot.js'
import { EDGE, laneAt, roadZ } from '../avenue/axis.js'
import { fuhuaLane } from '../avenue/fuhuaTraffic.js'
import { pedestrianGround } from '../avenue/walkSafety.js'
import { available } from './available.js'
import { safeAtDoor, carOffRoad } from './site.js'

const cars = streetCars(null)
const gt = cars.find(b => b.id === 'gpt-992-gt3').model
function placed({ x, z, yaw, model = gt }) {
  return createVehicleState(model, 'car', x * 5, z * 5, yaw)
}
const unloaded = { hidden: false, hasFocus: () => true, body: { classList: { contains: () => false } },
  querySelector: () => null }

test('actual exit points at all trial bays and the summoned station car can access their cards', () => {
  for (const bay of [...cars, parkingNear(SPAWN, -1.05)]) {
    const v = placed(bay)
    const pos = exitSpot(bay.x, bay.z, bay.yaw, undefined, v)
    assert.ok(pos && safeAtDoor(pos, v), v.id)
    assert.ok(available(v, {}, { pos, nearVehicleState: v }, { mode: 'walk' }, {}, {}, unloaded))
  }
})

test('exclude both live avenues, the pedestrian side of a car straddling the kerb and a pedestrian on the road', () => {
  for (const dir of [-1, 1]) {
    for (let lane = 0; lane < 4; lane++) assert.ok(!carOffRoad(placed(laneAt(-91.55, dir, lane))))
    for (let lane = 0; lane < 3; lane++) assert.ok(!carOffRoad(placed(fuhuaLane(-38, dir, lane))))
  }
  const x = -91.55, z = roadZ(x, 1) + EDGE + .23
  assert.ok(pedestrianGround(x, z))
  assert.ok(!carOffRoad(placed({ x, z, yaw: Math.PI / 2 })))
  const bay = parkingNear(SPAWN, -1.05)
  assert.ok(!safeAtDoor([bay.x, roadZ(bay.x, 1) + EDGE], placed(bay)))
})

test('busy UI, animation, loss of focus and movement suppress the parked-car action', () => {
  const bay = parkingNear(SPAWN, -1.05), car = placed(bay)
  const pos = exitSpot(bay.x, bay.z, bay.yaw, undefined, car)
  const ready = (patch = {}) => available(car, patch.state || {}, { pos, nearVehicleState: car, ...patch.player },
    { mode: 'walk', ...patch.drive }, patch.pose || {}, patch.motion || {}, { ...unloaded, ...patch.doc })
  assert.ok(ready())
  for (const state of [{ panel: 'map' }, { job: {} }, { task: { until: 1 } }, { ride: {} }, { route: {} },
    { camMode: 'overlook' }, { hp: 0 }, { portrait: true }]) assert.ok(!ready({ state }))
  for (const patch of [
    { drive: { mode: 'drive' } }, { drive: { bicycle: true } }, { drive: { photoActive: true } },
    { player: { moving: true } }, { player: { running: true } }, { player: { nearVehicleState: { ...car } } },
    { pose: { id: 'sit' } }, { pose: { wheelOpen: true } }, { pose: { streetCardOpen: true } },
    { motion: { air: 1 } }, { motion: { stun: 1 } }, { motion: { respawn: 1 } },
    { doc: { hidden: true } }, { doc: { hasFocus: () => false } }, { doc: { querySelector: () => ({}) } },
  ]) assert.ok(!ready(patch))
})
