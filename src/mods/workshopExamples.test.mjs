import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readWorkFile, exportWork, installWork, readLibrary, removeWork} from './library.js'
import {prepareTrial} from './trial.js'
import {streetTrialVehicle, project} from './session.js'
import {readWalkFile, createShelf, example} from './activities/shelf/shelf.js'
import {startActivity} from './activities/progress.js'
import {target, placeAt, routeIssue, clearPath, locate} from './activities/ui/route.js'
import {createWalk} from './activities/ui/session.js'
import {streetFloorAt} from '../sz3/geo/streetFloor.js'
import {startGesture, stopGesture, tickGesture} from '../sz3/avatar/gestures.js'
import {EXAMPLES} from '../sz3/script/examples.js'
import {parse} from '../sz3/script/parser.js'
import {simulate} from '../sz3/script/simenv.js'

// Read the same bytes a contributor would pick. No imports of user-supplied code.
function pick(path) {
  const url = new URL(path, import.meta.url)
  return new File([readFileSync(url)], url.pathname.split('/').at(-1))
}
const card = () => pick('../../docs/workshop/west-beat.json')
const changed = value => new File([JSON.stringify(value)], 'copy.json')
function sandbox() {
  const data = new Map([['character', 'unchanged']])
  return {data, getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v),
    removeItem: k => data.delete(k)}
}

test('原有三份 API 1 作品可重导，安装和刷新不授予试玩权', async () => {
  const storage = sandbox()
  const anchor = {x: 0, z: 0, yaw: Math.PI / 2}
  for (const [file, cars, routes] of [
    ['./demo-mod.json', 1, 1], ['./examples/garden.json', 0, 1], ['./examples/port.json', 2, 2],
  ]) {
    const work = await readWorkFile(pick(file))
    assert.deepEqual(await readWorkFile(new File([exportWork(work)], 'copy.json')), work)
    assert.equal(work.vehicles.length, cars)
    assert.equal(work.missions.length, routes)
    assert.ok(work.objects.length)
    assert.throws(() => installWork(storage, work), /同意/)
    installWork(storage, work, {consent: true})
    const [restored] = readLibrary(storage).items
    assert.deepEqual(restored, work)
    assert.throws(() => prepareTrial(restored, {anchor}), /授权/)
    for (let i = 0; i < routes; i++) {
      const trial = prepareTrial(restored, {consent: true, anchor, mission: i,
        car: i % (cars || 1), findSpace: () => ({x: 1, z: 2})})
      assert.deepEqual(trial.mission, work.missions[i])
      assert.equal(!!streetTrialVehicle(trial), cars > 0)
      assert.equal(streetTrialVehicle(JSON.parse(JSON.stringify(trial))), null)
      if (cars) assert.equal(trial.vehicle.model.owner, null)
    }
    removeWork(storage, restored, {consent: true})
  }
  assert.deepEqual([...storage.data], [['character', 'unchanged']])
  // API 1 turns with the camera, API 2 keeps the spawn orientation.
  assert.equal(project({x: 0, z: -5}, anchor).x, -1)
  assert.equal(target({x: 0, z: -5}).z, target({x: 0, z: 0}).z - 1)
})

test('分开选文件和授权，拒绝误用版本、额外能力、替换模板或混入脚本', async () => {
  const work = await readWalkFile(card())
  const garden = await readWorkFile(pick('./examples/garden.json'))
  assert.deepEqual(garden.permissions, ['scene', 'missions'])
  assert.deepEqual(work.permissions, ['missions', 'activities'])
  await assert.rejects(readWorkFile(card()))
  await assert.rejects(readWalkFile(pick('./examples/garden.json')))
  for (const patch of [
    {api: 3}, {permissions: ['missions']}, {permissions: ['missions', 'activities', 'scene']},
    {vehicles: []}, {objects: garden.objects}, {script: EXAMPLES[0].code},
    {activities: [{mission: 0, step: 0, template: 'reward'}]},
    {activities: [...work.activities, work.activities[0]]},
  ]) await assert.rejects(readWalkFile(changed({...work, ...patch})))
  for (const patch of [
    {permissions: ['missions']}, {permissions: [...garden.permissions, 'vehicles']},
    {activities: work.activities}, {script: EXAMPLES[0].code},
  ]) await assert.rejects(readWorkFile(changed({...garden, ...patch})))
  assert.throws(() => startActivity(work, {epoch: 1}), /activity.trial/)
  const storage = sandbox()
  const shelf = createShelf(storage)
  assert.throws(() => shelf.install(work), /确认/)
  assert.throws(() => shelf.install(example, {consent: true}), /内置/)
  assert.equal(storage.data.size, 1)
  shelf.install(work, {consent: true})
  assert.throws(() => shelf.install(work, {consent: true}), /已存在/)
  assert.deepEqual(createShelf(storage).get(work.id), work)
  assert.equal(createShelf(sandbox()).get(work.id), undefined)
})

test('福田站西行三站全程通行，逐站检查 32 个方向和三圈落脚点', async () => {
  const work = await readWalkFile(card())
  assert.equal(routeIssue(work, 0), '')
  assert.equal(work.missions.length, 1)
  assert.equal(work.missions[0].steps.length, 3)
  let previous = target({x: 0, z: 0})
  const emptyStreet = () => true // static pavement and obstacles remain active
  for (const point of work.missions[0].steps) {
    const b = target(point)
    const floor = streetFloorAt(b.x, b.z)
    assert.ok(b.x < previous.x && Math.hypot(previous.x-b.x, previous.z-b.z) * 5 > 5.6)
    assert.ok(clearPath([previous.x, previous.z], b, floor, emptyStreet))
    assert.ok(!placeAt(b.x, b.z))
    for (const metres of [1, 2, 2.75]) for (let i = 0; i < 32; i++) {
      const t = Math.PI * i / 16
      const pos = [b.x + Math.cos(t)*metres/5, b.z + Math.sin(t)*metres/5]
      assert.ok(!placeAt(...pos))
      const actor = {pos, yaw: 0, stepFloor: streetFloorAt(...pos)}
      assert.ok(locate(point, actor, emptyStreet).reachable)
      assert.equal(locate(point, actor, () => false).reachable, false)
    }
    previous = b
  }
  const blocked = await readWalkFile(changed({...work,
    activities: [{mission: 0, step: 0, template: 'wavePair'}]}))
  assert.match(routeIssue(blocked, 0), /暂不支持/)
})

test('西行卡用真实动作首帧推进，刷新后手动继续，卸载清掉对应活动记录', async t => {
  await play(t, await readWalkFile(card()), 'clap')
})

test('照教程改第二站为比心后，鼓掌不再推进，原卡仍可用', async t => {
  const copy = JSON.parse(await card().text())
  copy.id = 'west-heart'
  copy.missions[0].steps[1].text = '停下来，向深南大道比心'
  copy.activities[1].gesture = 'heart'
  await play(t, await readWalkFile(changed(copy)), 'heart')
})

async function play(t, work, action) {
  const storage = sandbox(), events = new EventTarget(), pose = {}
  const shelf = createShelf(storage, events)
  const original = await readWalkFile(card())
  if (work.id !== original.id) shelf.install(original, {consent: true})
  const actor = {yaw: 0}
  let ms = 0
  const options = {shelf, events, pose, storage: () => storage, key: 'progress', now: () => ms += 250,
    read: run => ({...locate(run.point, actor, () => true), walkFree: true, near: !!placeAt(...actor.pos)})}
  let session = createWalk(options)
  t.after(() => session.dispose())
  const visit = i => {
    const {x, z} = target(work.missions[0].steps[i])
    actor.pos = [x, z]
    actor.stepFloor = streetFloorAt(x, z)
    session.frame()
  }
  const perform = (id, flags = {}) => {
    stopGesture(pose)
    startGesture(id, flags, pose)
    events.dispatchEvent(new Event('sz-gesture-selected'))
    tickGesture(.04, {}, pose)
    session.frame()
  }
  assert.equal(session.start(work, 0), false)
  shelf.install(work, {consent: true})
  assert.equal(session.getState().active, false)
  assert.ok(session.start(work, 0))
  visit(0)
  assert.equal(session.interact(true), false)
  assert.ok(session.interact())
  visit(1)
  perform(action, {auto: true})
  perform(action === 'clap' ? 'heart' : 'clap')
  assert.deepEqual(session.getState().draft.completed, [0])
  perform(action)
  assert.ok(session.pause())
  session.dispose()
  session = createWalk(options)
  assert.equal(session.getState().active, false)
  assert.deepEqual(session.getState().draft.completed, [0, 1])
  assert.ok(session.start(work, 0))
  visit(2)
  perform('dance')
  assert.equal(session.getState().active, false)
  assert.deepEqual(session.getState().kept.completed, [0, 1, 2])
  const installed = shelf.get(work.id)
  assert.throws(() => shelf.remove(installed), /确认/)
  shelf.remove(installed, {consent: true})
  assert.equal(session.getState().kept, null)
  assert.equal(session.getState().draft, null)
  assert.ok(!storage.getItem('progress').includes(work.id))
  assert.equal(storage.getItem('character'), 'unchanged')
  if (work.id !== original.id) assert.deepEqual(shelf.get(original.id), original)
}

test('内置玩法 DSL 全部只在隔离副本仿真，未知指令不能执行', () => {
  const start = Object.freeze({money: 200, satiety: 90, stamina: 100, mood: 80, minute: 420,
    day: 1, pos: Object.freeze([0, -38])})
  assert.ok(EXAMPLES.some(item => item.id === 'daily'))
  for (const {code} of EXAMPLES) {
    const run = () => simulate(parse(code), start, {gameMinutes: 1440})
    const report = run()
    assert.ok(report.steps > 0 && Number.isFinite(report.endState.money))
    assert.deepEqual(report, run())
    assert.notEqual(report.endState, start)
  }
  assert.throws(() => parse('执行 外部命令'), /不认识的词/)
})
