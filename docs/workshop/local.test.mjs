import test from 'node:test'
import assert from 'node:assert/strict'
import {openAsBlob} from 'node:fs'
import {Box3, Vector3} from 'three'
import {check} from './check.mjs'
import {exhibit} from './showcar.mjs'
import {makeRoofObjects, disposeRoof} from '../../src/cars/roof.js'
import {openRoofBundle} from '../../src/cars/roofLayout.js'
import {openPrivatePack, loadPrivateVehicle} from '../../src/cars/privateVehicles.js'
import {releaseVehicle} from '../../src/cars/vehicleStreamAssets.js'
import {streetTrialVehicle} from '../../src/mods/session.js'

async function pick(path) {
  const url = new URL(path, import.meta.url)
  return new File([await openAsBlob(url)], url.pathname.split('/').at(-1))
}

test('本地预检按指定版本读取，只输出固定字段和数量，识别内置卡保留编号', async () => {
  const card = await pick('./west-beat.json')
  const garden = await pick('../../src/mods/examples/garden.json')
  const builtIn = await pick('../../src/mods/activities/futian.json')
  assert.deepEqual(await check('2', card), {
    api: 2, permissions: ['missions','activities'], routes: [3], activities: 3, issues: [],
  })
  assert.deepEqual(await check('1', garden), {
    api: 1, permissions: ['scene','missions'], vehicles: 0, objects: 14, routes: [3], issues: [],
  })
  assert.match((await check('2', builtIn)).issues[0], /只读/)
  await assert.rejects(check('1', card))
  await assert.rejects(check('2', garden))
  await assert.rejects(check('3', card))
  const tooBig = {name: 'big.json', size: 128*1024 + 1, arrayBuffer: assert.fail}
  await assert.rejects(check('2', tooBig), /128/)
  const draft = JSON.parse(await card.text())
  draft.activities = [{mission:0, step:1, template:'wavePair'}]
  const report = await check('2', new File([JSON.stringify(draft)], 'draft.json'))
  assert.match(report.issues[0], /路线 1 .*第 2 站.*暂不支持/)
  draft.activities[0].step = 3
  await assert.rejects(check('2', new File([JSON.stringify(draft)], 'draft.json')), /从 0 开始/)
  draft.exampleUntrustedKey = 'exampleUntrustedText'
  await assert.rejects(check('2', new File([JSON.stringify(draft)], 'draft.json')), error =>
    /额外字段/.test(error.message) && !error.message.includes('exampleUntrusted'))
})

test('潮汐车包从内存解码，轮底归零，单车与展台尺寸匹配，不能拿来街头试驾', async t => {
  const files = await exhibit()
  assert.deepEqual(files.map(f => f.name), ['tide.glb', 'pack.json', 'roof.json'])
  const {layout, cars} = await openRoofBundle(files, openPrivatePack)
  assert.equal(cars.length, 1)
  assert.equal(cars[0].title, '潮汐')
  assert.equal(streetTrialVehicle({vehicle: {model: cars[0]}}), null)
  const car = await loadPrivateVehicle(cars[0])
  t.after(() => releaseVehicle(car))
  const box = new Box3().setFromObject(car, true)
  const size = box.getSize(new Vector3())
  assert.ok(Math.abs(box.min.y) < 1e-6)
  assert.deepEqual([size.z, size.x, size.y].map(m => Math.round(m*1000)), cars[0].dims.slice(0, 3))
  let triangles = 0
  car.traverse(node => {
    if (!node.isMesh) return
    const g = node.geometry
    triangles += (g.index?.count ?? g.getAttribute('position').count)/3
    assert.equal(node.material.map, null)
  })
  assert.ok(triangles > 0 && triangles < 2500)
  const deck = makeRoofObjects(true, layout, true)
  t.after(() => disposeRoof(deck))
  assert.ok(new Box3().setFromObject(deck, true).max.y <= .087)
  assert.ok(layout.rings.every(([,r,w]) => r-w > Math.hypot(size.x, size.z)/2))
  const plain = await openRoofBundle([files[0]], openPrivatePack)
  assert.equal(plain.layout, null)
  assert.equal(plain.cars.length, 1)
})

test('错误搭配不进入展厅，清单不能指向选取范围以外的资源', async () => {
  const [car, manifest, roof] = await exhibit()
  await assert.rejects(openRoofBundle([roof], openPrivatePack), /GLB/)
  await assert.rejects(openRoofBundle([car, roof, roof], openPrivatePack), /一份/)
  await assert.rejects(openRoofBundle([car, manifest, manifest], openPrivatePack), /车包/)
  const pack = JSON.parse(await manifest.text())
  for (const change of [{id: 'other'}, {uri: 'remote.glb'}, {script: 'play'}]) {
    const data = {version: 1, cars: [{...pack.cars[0], ...change}]}
    const bad = new File([JSON.stringify(data)], 'pack.json')
    await assert.rejects(openRoofBundle([car, bad, roof], openPrivatePack), /车包/)
  }
})
