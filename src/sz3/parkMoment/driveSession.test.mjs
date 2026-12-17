import test from 'node:test'
import assert from 'node:assert/strict'
import { drive, onDrive } from '../../drive/store.js'
import { createVehicleState } from '../../drive/physics.js'
import { getState, sz } from '../store.js'
import { streetCars } from '../avenue/streetFleet.js'
import { doors, summon } from '../motoring/access.js'
import { sampleDriverInput } from '../motoring/useDriver.js'
import { motion } from '../contact.js'
import { watchPark } from './session.js'
import { safeAtDoor } from './site.js'
import { canRead } from './available.js'

test('未购车时也能从行驶中的 GT3 原地停稳换到 M4',t=>{
  const before={...drive}
  t.after(()=>Object.assign(drive,before))
  t.mock.method(globalThis,'setTimeout',()=>1)
  const fleet=streetCars(null).map(({model,x,z,yaw})=>({
    model,state:createVehicleState(model,'car',x*5,z*5,yaw)
  }))
  const gt=fleet.find(e=>e.model.id==='gpt-992-gt3').state
  const m4=fleet.find(e=>e.model.id==='gpt-m4-f82').state
  const pose=[gt.x,gt.z,gt.yaw]
  gt.speed=18
  Object.assign(drive,{vehicle:gt,mode:'drive',vehicles:fleet.map(e=>e.state)})
  sz.requestCar={id:m4.id,switchNow:true}
  summon(fleet,null,getState(),0)
  assert.equal(drive.vehicle,m4)
  assert.deepEqual([m4.x,m4.z,m4.yaw],pose)
  assert.equal(m4.speed,0)
  assert.equal(gt.speed,0)
})

test('the real station summon, car door event and next frame on foot produce a single parked visit', t => {
  const host = new EventTarget()
  const doc = { hasFocus: () => true, hidden: false, querySelector: () => null,
    body: { classList: { contains: () => false } } }
  const previous = { window: globalThis.window, document: globalThis.document }
  globalThis.window = host
  globalThis.document = doc
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  })
  // Door input schedules an ordinary save. No timer or storage is needed here.
  t.mock.method(globalThis, 'setTimeout', () => 1)
  const fleet = streetCars(null).map(({ x, z, yaw, model }) => ({
    model, state: createVehicleState(model, 'car', x * 5, z * 5, yaw),
  }))
  for (const entry of fleet) entry.obstacles = fleet.filter(other => other !== entry).map(other => other.state)
  drive.vehicles = fleet.map(entry => entry.state)
  const gt = drive.vehicles.find(v => v.id === 'gpt-992-gt3')
  let now = 0, showing = null
  const state = getState()
  const watch = watchPark({
    drive, player: sz, onDrive, safeExit: safeAtDoor, clock: () => now,
    timers: { setInterval: () => 1, clearInterval: () => {} },
    reading: () => false, change: v => { showing = v },
    valid: v => canRead(v, getState(), sz, drive, motion),
  })
  t.after(() => watch.dispose())
  sz.requestCar = gt.id
  summon(fleet, null, state, now)
  assert.equal(sz.calledVehicle, gt)
  assert.equal(watch.sync(), null)
  doors(fleet, null, true, now)
  assert.equal(drive.vehicle, gt)
  now = 400
  sampleDriverInput(gt, .03, getState(), null, false)
  assert.equal(watch.sync(), null)
  now = 800
  doors(fleet, null, true, now)
  assert.equal(drive.mode, 'walk')
  assert.equal(showing, null)
  doors(fleet, null, false, now)
  assert.equal(sz.nearVehicleState, gt)
  assert.equal(watch.sync(), gt)
  assert.equal(showing, gt)
  assert.equal(getState().money, state.money)
  assert.equal(getState().xp, state.xp)
  assert.equal(gt.condition, 100)
  doors(fleet, null, true, now + 100)
  assert.equal(drive.vehicle, gt)
  assert.equal(showing, null)
})
