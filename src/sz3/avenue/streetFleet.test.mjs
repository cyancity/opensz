import assert from 'node:assert/strict'
import test from 'node:test'
import { CARS, MOTORCYCLES } from '../../cars/registry.js'
import { assetById, restoreLife, roadCarId, transact } from '../life/economy.js'
import { NOW, base } from '../life/economy.fixtures.mjs'
import { canSummon, streetCars } from './streetFleet.js'
import { trialBays, ownedBay } from './parkingBays.js'
import demo from '../../mods/demo-mod.json' with { type: 'json' }
import { prepareTrial } from '../../mods/trial.js'
import { streetTrialVehicle, testDriveModel } from '../../mods/session.js'

test('原固定车位改用两辆城市汽车，车辆、声道与碰撞对象各有独立编号', () => {
  const street = streetCars(null)
  assert.equal(street.length, trialBays.length)
  assert.equal(new Set(street.map(s => s.model.id)).size, street.length)
  assert.equal(street[0].id, 'city-hatch')
  for (const [x,z,source] of [[-26.26,-75,'city-crossover'],[-137,-60,'city-hatch']]) {
    const bay = street.find(b => b.x === x && b.z === z)
    assert.equal(bay.kind, 'car')
    assert.equal(bay.model.build, CARS.find(c => c.id === source).build)
    assert.equal(bay.id, bay.model.id)
    assert.notEqual(bay.id, source)
    assert.equal(canSummon(bay.id, null), false)
  }
})

test('旧档摩托保留收藏，不能购入、设为常用、召车或生成街区车位', () => {
  assert.deepEqual(MOTORCYCLES.map(m => m.id).sort(), ['gpt-r1m','gpt-r6','gpt-s1000rr'])
  for (const {id} of MOTORCYCLES) {
    assert.equal(assetById(id).displayOnly, true)
    const save = base({ xp:4000, owned:{ [id]:1, 'city-hatch':1 }, carId:id })
    const loaded = restoreLife(save)
    assert.deepEqual(loaded.owned, save.owned)
    assert.equal(loaded.carId, null)
    assert.deepEqual(restoreLife(loaded).owned, save.owned)
    assert.equal(roadCarId(save), null)
    assert.equal(canSummon(id, id), false)
    assert.deepEqual(streetCars(id), streetCars(null))
    assert.ok(streetCars(id).every(s => s.kind === 'car' && s.model.id !== id))
    const valid = transact(save, { type:'park', id:'city-hatch' }, NOW, [0,0])
    assert.equal(valid.patch.carId, 'city-hatch')
    for (const type of ['purchase','park']) {
      const player = type === 'purchase' ? base({ xp:4000 }) : save
      const original = structuredClone(player)
      const result = transact(player, { type, id }, NOW, [0,0])
      assert.equal(result.ok, false)
      assert.match(result.message, /仅供车库展示/)
      assert.equal(result.patch, undefined)
      assert.deepEqual(player, original)
    }
  }
})

test('正常汽车沿用自有车位与原召车权限', () => {
  for (const {id} of CARS) {
    const s = restoreLife({ xp:4000, owned:{ [id]:1 }, carId:id })
    assert.equal(roadCarId(s), id)
    assert.equal(roadCarId({ ...s, owned:{} }), null)
    const cars = streetCars(s.carId).filter(b => b.id === id)
    assert.equal(cars.length, 1)
    assert.equal(cars[0].kind, 'car')
    if (!trialBays.some(b => b.id === id)) {
      assert.equal(cars[0].x, ownedBay.x)
      assert.equal(cars[0].z, ownedBay.z)
    }
    assert.equal(canSummon(id, s.carId), true)
    assert.equal(canSummon(id, null), ['city-hatch','gpt-992-gt3'].includes(id))
  }
})

test('MOD 试驾只接收已通过本次车型白名单的汽车，拒绝摩托或伪造的存档对象', () => {
  const opts = { consent:true, anchor:{ x:0,z:0,yaw:0 }, findSpace:()=>({ x:1,z:1,yaw:0 }) }
  const work = model => ({ ...demo, vehicles:[{ ...demo.vehicles[0], model }] })
  for (const slot of ['coupe','sedan','suv']) {
    const trial = prepareTrial(work(slot), opts)
    assert.equal(streetTrialVehicle(trial), trial.vehicle)
    assert.equal(streetTrialVehicle(JSON.parse(JSON.stringify(trial))), null)
  }
  for (const moto of MOTORCYCLES) {
    assert.throws(() => prepareTrial(work(moto.id), opts))
    assert.equal(streetTrialVehicle({ vehicle:{ model:moto } }), null)
    assert.throws(() => testDriveModel({ model:'coupe' }, [{ ...moto,id:'gpt-992-gt3',kind:'moto' }]))
  }
  assert.throws(() => prepareTrial(work('moto'), opts))
  assert.throws(() => prepareTrial(work('custom-1'), opts))
})
