import test from 'node:test'
import assert from 'node:assert/strict'
import { routeClear } from '../collision/world.js'
import { expoArrival } from '../geo/expoMetro.js'
import { PLACES } from './data.js'
import { createWalk } from './walk.js'
import { autopilot, stopAutoMove } from './autopilot.js'
import { parse } from './parser.js'

function follow(start, goal, run) {
  const walk = createWalk(goal)
  let pos = [...start]
  for (let tick = 0; tick < 3000; tick++) {
    const result = walk.step(pos, run)
    assert.equal(autopilot.teleportTo, null)
    if (result) {
      assert.deepEqual(result, { ok: true }, JSON.stringify({ start, goal, pos, result }))
      assert.deepEqual([autopilot.x, autopilot.z], [0, 0])
      assert.ok(Math.hypot(goal[0] - pos[0], goal[1] - pos[1]) < 0.18)
      return pos
    }
    if (!run) assert.equal(autopilot.run, false)
    const stride = autopilot.run ? 0.22 : 0.1
    const next = [pos[0] + stride * autopilot.x, pos[1] + stride * autopilot.z]
    assert.ok(routeClear(...pos, ...next), JSON.stringify({ pos, next }))
    pos = next
  }
  assert.fail('导航没有结束')
}

test('按真实碰撞路径从 D 口去展馆再步行返回，逐拍检查移动', () => {
  const venue = follow(expoArrival.pos, PLACES.job_expo.pos, true)
  follow(venue, expoArrival.pos, false)
})

test('打工人日常从公寓出发，经便利店到展馆', () => {
  const shop = follow(PLACES.home_apt.pos, PLACES.shop_store.pos, true)
  follow(shop, PLACES.job_expo.pos, true)
})

test('受阻后先停车再从当前位置重新规划，手动恢复也重算', t => {
  t.after(stopAutoMove)
  const starts = []
  const walk = createWalk([8, 0], {
    routeAround(x, z) {
      starts.push([x, z])
      return starts.length === 1 ? [[8, 0]] : [[x, 2], [8, 2], [8, 0]]
    },
    routeClear: (x, z, u, v) => !(x > 0 && u === 8 && v === 0),
  })
  walk.step([0, 0], true)
  assert.equal(autopilot.x, 1)
  walk.step([1, 0], true)
  assert.deepEqual([autopilot.x, autopilot.z], [0, 0])
  for (let i = 0; i < 5; i++) walk.step([1, 0], true)
  assert.deepEqual([autopilot.x, autopilot.z], [0, 1])
  walk.replan()
  walk.step([3, 4], false)
  assert.deepEqual(starts, [[0, 0], [1, 0], [3, 4]])
  assert.deepEqual([autopilot.x, autopilot.z, autopilot.run], [0, -1, false])
})

test('无路或持续原地卡住时重试有限，不穿墙也不瞬移', () => {
  for (const path of [[], [[8, 0]]]) {
    let plans = 0
    const walk = createWalk([8, 0], {
      routeAround() { plans++; return path },
      routeClear: () => true,
    })
    let result
    for (let i = 0; i < 100 && !result; i++) {
      result = walk.step([0, 0], true)
      if (!path.length) assert.equal(autopilot.x, 0)
    }
    assert.equal(result?.ok, false)
    assert.equal(plans, 4)
    assert.deepEqual([autopilot.x, autopilot.z, autopilot.teleportTo], [0, 0, null])
  }
})

test('在线接管、暂停、继续和停止不会留下移动意图', async t => {
  // 仅替换在线存档，使用实际解释器、导航和自动移动单例。
  const { registerHooks } = await import('node:module')
  const stub = 'data:text/javascript,' + encodeURIComponent(`
    export const sz = { pos: [] }
    export const getState = () => ({ stamina: 90 })
    export function set() { throw Error('导航不应改写存档') }
    export { set as addMoney, set as toast }
  `)
  const hook = registerHooks({
    resolve(id, context, next) {
      if (id === '../store' && context.parentURL === new URL('./liveenv.js', import.meta.url).href)
        return { url: stub, shortCircuit: true }
      return next(id, context)
    },
  })
  t.after(() => hook.deregister())
  const { createLiveDriver } = await import('./liveenv.js')
  const { sz } = await import(stub)
  sz.pos = PLACES.job_expo.pos
  const pauses = []
  const driver = createLiveDriver(parse('去 会展中心站D口\n停止'), { onPause: s => pauses.push(s) })
  t.after(() => driver.stop())
  t.mock.timers.enable({ apis: ['setInterval'] })
  const stopped = () => assert.deepEqual(
    [autopilot.active, autopilot.x, autopilot.z, autopilot.teleportTo], [false, 0, 0, null])
  driver.start()
  assert.ok(autopilot.active && Math.hypot(autopilot.x, autopilot.z) > 0)
  autopilot.onTakeover()
  assert.deepEqual(pauses, ['玩家接管'])
  t.mock.timers.tick(30000)
  await Promise.resolve()
  stopped()
  sz.pos = PLACES.shop_store.pos
  driver.resume()
  t.mock.timers.tick(100)
  await Promise.resolve()
  assert.ok(autopilot.active && Math.hypot(autopilot.x, autopilot.z) > 0)
  driver.pause()
  stopped()
  driver.resume()
  driver.stop()
  t.mock.timers.tick(1000)
  await Promise.resolve()
  stopped()
  assert.equal(driver.running(), false)
})
