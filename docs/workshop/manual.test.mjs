import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, statSync} from 'node:fs'
import {check} from './check.mjs'
import {exhibit} from './showcar.mjs'
import {readProposal, compareProposal, approvedLayout} from '../../src/cars/plot/proposal.js'
import {openRoofBundle} from '../../src/cars/roofLayout.js'
import {openPrivatePack} from '../../src/cars/privateVehicles.js'
import {parse} from '../../src/sz3/script/parser.js'
import {prepareTrial} from '../../src/mods/trial.js'
import {gestureList} from '../../src/sz3/avatar/gestures.js'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const manuals = ['../MODS.md', '../MODS.en.md']
const file = (value, name = 'example.json') => new File([JSON.stringify(value)], name)
const blocks = path => [...read(path).matchAll(/^```json\r?\n([\s\S]*?)^```/gm)]
  .map(match => JSON.parse(match[1]))

test('Workshop guides link to existing local files', () => {
  for (const path of [...manuals, './README.md', './README.en.md']) {
    const base = new URL(path, import.meta.url)
    for (const [,target] of read(path).matchAll(/\]\(([^)]+)\)/g)) {
      const url = new URL(target, base)
      if (url.protocol === 'file:') assert.ok(statSync(url).isFile(), target)
    }
  }
})

test('Both manuals use the same examples and the host accepts each one', async () => {
  const examples = blocks(manuals[0])
  assert.deepEqual(blocks(manuals[1]), examples)
  assert.equal(examples.length, 7)
  const [car, bench, walk, card, proposal, pack, roof] = examples
  const combined = {...bench, permissions:['scene','missions'], missions:walk.missions}
  for (const work of [car, bench, walk, combined, card]) {
    const report = await check(String(work.api), file(work))
    assert.deepEqual(report.issues, [], work.id + ' ' + report.issues.join())
  }
  await assert.rejects(check('1', file({...combined, permissions:['scene']})))
  const trial = {consent:true, anchor:{x:0,z:0,yaw:0}, findSpace:()=>({x:1,z:1})}
  for (const model of ['coupe','sedan','suv','custom-1']) {
    const mod = {...car, vehicles:[{...car.vehicles[0], model}]}
    if (model === 'custom-1') assert.throws(() => prepareTrial(mod, trial), /车型槽/)
    else assert.ok(prepareTrial(mod, trial).vehicle)
  }
  for (const path of manuals) {
    const bindings = [...read(path).matchAll(/`(\{"mission":.*?\})`/g)]
    assert.equal(bindings.length, 5)
    for (const [,json] of bindings) {
      const report = await check('2', file({...card, activities:[JSON.parse(json)]}))
      assert.deepEqual(report.issues, [])
    }
    const script = read(path).match(/^```text\r?\n([\s\S]*?)^```/m)[1]
    assert.doesNotThrow(() => parse(script))
  }
  const draft = readProposal(JSON.stringify(proposal))
  const state = {xp:10000, owned:{garden:1,parking:1}, layout:{
    B:draft.A, D:{type:'parking',style:'sand',rotation:0},
  }}
  const plan = compareProposal(state, draft)
  assert.deepEqual(plan.changes.map(g => g.key), ['AB','D'])
  assert.deepEqual(approvedLayout(state, plan, ['AB']), {A:draft.A,D:state.layout.D})
  const [glb, manifest] = await exhibit()
  const bundle = await openRoofBundle([new File([glb], 'car.glb'), file(pack, 'pack.json'),
    file(roof, 'roof.json')], openPrivatePack)
  assert.deepEqual(bundle.layout, roof)
  const remix = await openRoofBundle([glb, manifest, file(roof, 'roof.json')], openPrivatePack)
  assert.deepEqual(remix.layout.rings, [['gold',2.9,0.03,0.085]])
  assert.ok(remix.layout.slots.every(([x,z]) => Math.hypot(x,z) > 6))
})

test('Wheel labels match both manuals and each ID works for gesture and solo', async () => {
  const card = JSON.parse(read('./west-beat.json'))
  for (const {id,label} of gestureList) {
    for (const path of manuals) assert.ok(read(path).includes('| ' + label + ' | `' + id + '` |'))
    for (const binding of [{template:'gesture',gesture:id}, {template:'companion',solo:id}]) {
      card.activities[1] = {mission:0, step:1, ...binding}
      assert.deepEqual((await check('2', file(card))).issues, [])
    }
  }
})

test('Light Port accepts the repaint and the edit without cars', async () => {
  const work = JSON.parse(read('../../src/mods/examples/port.json'))
  work.id = 'mint-port'
  const car = work.vehicles[0]
  assert.equal(car.model, 'sedan')
  car.title = '薄荷绿'
  car.paint = '#29B893'
  assert.deepEqual((await check('1', file(work))).issues, [])
  const trial = {consent:true, anchor:{x:0,z:0,yaw:0}, findSpace:()=>({x:1,z:1})}
  assert.equal(prepareTrial(work, trial).vehicle.model.color, car.paint)
  car.model = 'custom-1'
  assert.match((await check('1', file(work))).issues[0], /预留槽/)
  assert.throws(() => prepareTrial(work, trial), /车型槽/)
  delete work.vehicles
  work.permissions = work.permissions.filter(p => p !== 'vehicles')
  assert.deepEqual((await check('1', file(work))).issues, [])
  assert.equal(prepareTrial(work, trial).vehicle, undefined)
})

test('The gesture remix is playable under static route checks', async () => {
  const card = JSON.parse(read('./west-beat.json'))
  card.id = 'west-heart'
  card.missions[0].steps[1].text = '停下来，向深南大道比心'
  card.activities[1].gesture = 'heart'
  assert.deepEqual((await check('2', file(card))).issues, [])
  card.activities[1].gesture = 'browse'
  await assert.rejects(check('2', file(card)))
})
