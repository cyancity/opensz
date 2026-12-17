import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS, MOTORCYCLES } from '../../cars/registry.js'
import { createVehicleState } from '../../drive/physics.js'
import { testDriveModel } from '../../mods/session.js'
import { streetCars } from '../avenue/streetFleet.js'
import { carCard } from './card.js'

test('cards use published game dimensions, finish and performance for every road vehicle including trial aliases', () => {
  const cars = streetCars(null).map(p => p.model).concat(CARS)
  for (const model of cars) {
    const v = createVehicleState(model, 'car', 0, 0, 0)
    const card = carCard(v, {})
    assert.equal(card.name, model.name)
    assert.equal(card.color, model.color.toUpperCase())
    assert.equal(card.kw, v.spec.kw)
    assert.equal(card.seconds, v.spec.seconds)
    for (const prop of ['length', 'height', 'frontRadius', 'radius', 'wheelbase']) {
      assert.equal(card[prop], v.spec[prop])
      assert.ok(card[prop] > 0)
    }
    const self = { carId: v.id, owned: { [v.id]: 1 } }
    if (v.id.startsWith('trial-')) assert.equal(carCard(v, self).scope, '街边试驾')
    else assert.equal(carCard(v, self).scope, '常用车')
    assert.equal(card.scope, v.id === 'gpt-992-gt3' ? '菜单试驾' : '街边试驾')
  }
  assert.equal(carCard(createVehicleState(MOTORCYCLES[0], 'moto', 0, 0, 0), {}), null)
})

test('workshop preview exposes a base model and bounded paint only; no custom name, plate, position, identity or ID', () => {
  const row = { model: 'coupe', id: 'private-id', title: 'custom-title', paint: '#a1b2c3' }
  const v = createVehicleState(testDriveModel(row, CARS), 'car', -187.5, 42.1, .3)
  Object.assign(v, { owner: 'private-user', plate: 'private-tag' })
  const data = carCard(v, { name: 'private-user', pos: [-8, 16], money: 128 })
  assert.deepEqual(Object.keys(data).sort(), [
    'body', 'color', 'frontRadius', 'height', 'kw', 'length', 'name', 'radius', 'scope', 'seconds', 'wheelbase',
  ])
  assert.equal(data.name, CARS.find(m => m.id === 'gpt-992-gt3').name)
  assert.equal(data.scope, '工坊试驾')
  assert.equal(data.color, '#A1B2C3')
  assert.doesNotMatch(JSON.stringify(data), /private|custom|-187\.5|42\.1/)
  const invalid = color => ({ ...v, model: { ...v.model, color } })
  for (const bad of ['red', '#ccc', 'url(x)', '#aaaaaa;--x:1', 123]) assert.equal(carCard(invalid(bad), {}), null)
  assert.equal(carCard({ ...v, spec: { ...v.spec, kw: 2 } }, {}), null)
  assert.equal(carCard({ ...v, id: 'unlisted' }, {}), null)
})
