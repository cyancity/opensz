import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from './session.js'
import { EXAMPLES } from './examples.js'
import { parse } from './parser.js'
import { simulate } from './simenv.js'

const [a, b] = EXAMPLES.map(example => example.code)
const key = 'opensz-script-v1'
const auth = key + '/run'
const initial = { money: 200, satiety: 90, stamina: 100, mood: 80, minute: 420, day: 1 }

function fixture(legacy) {
  let time = 1000000
  let serial = 0
  const data = new Map()
  const storage = {
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: k => data.delete(k),
  }
  if (legacy) data.set(key, JSON.stringify(legacy))
  const player = { ...initial }
  const settlements = []
  const starts = []
  function page(options = {}) {
    const state = {}
    const events = []
    let hooks
    const session = createSession({
      storage, key, now: () => time, id: () => String(++serial),
      parse, update: patch => Object.assign(state, patch), log() {},
      createDriver(ast, callbacks) {
        hooks = callbacks
        return {
          start() { starts.push(ast); events.push('start') },
          stop() { events.push('stop') },
          pause() { events.push('pause') },
          resume() { events.push('resume') },
        }
      },
      settle(ast, gameMinutes, current) {
        const result = simulate(ast, player, { gameMinutes })
        if (!current()) return
        settlements.push(gameMinutes)
        Object.assign(player, result.endState)
      },
      ...options,
    })
    const draft = session.loadDraft()
    return {
      ...session, draft, state, events,
      hooks: () => hooks,
      notify: () => session.storageChanged({ key: auth, newValue: null }),
      control: action => session[action](state.revision),
    }
  }
  return { page, player, data, storage, settlements, starts, wait: minutes => { time += minutes * 60000 } }
}

test('旧档只加载草稿，编辑保留附加字段，不沿用挂机标记', () => {
  const legacy = { script: b, idleActive: true, savedAt: 1, pos: [1, 2], note: '保留' }
  const f = fixture(legacy)
  const p = f.page()
  p.boot()
  assert.equal(p.draft, b)
  assert.equal(f.data.get(key), JSON.stringify(legacy))
  assert.deepEqual(f.player, initial)
  assert.deepEqual(f.starts, [])
  p.saveDraft('')
  assert.equal(f.page().draft, '')
  assert.equal(JSON.parse(f.data.get(key)).note, legacy.note)
  assert.equal(JSON.parse(f.data.get(key)).idleActive, false)
})

test('启动甲后编辑乙，重开只按甲结算和续挂，重复开机和第二页不重复领取', () => {
  const f = fixture()
  const p = f.page()
  p.start(a, true)
  const original = f.data.get(auth)
  p.saveDraft(b)
  assert.equal(f.data.get(auth), original)
  p.hide()
  f.wait(12)
  const q = f.page()
  assert.equal(q.draft, b)
  q.boot()
  q.boot()
  const r = f.page()
  r.boot()
  assert.equal(r.state.remote, true)
  assert.deepEqual(f.starts, [parse(a), parse(a)])
  assert.deepEqual(f.settlements, [1440])
  assert.deepEqual(f.player, simulate(parse(a), initial, { gameMinutes: 1440 }).endState)
  assert.notDeepEqual(f.player, simulate(parse(b), initial, { gameMinutes: 1440 }).endState)
  assert.equal(f.page().draft, b)
})

test('仅在线退出不续挂，明确允许离线时不足三分钟只续挂', () => {
  for (const offline of [false, true]) {
    const f = fixture()
    const p = f.page()
    p.start(a, offline)
    p.saveDraft('尚未写完')
    p.hide()
    f.wait(offline ? 2 : 20)
    const q = f.page()
    q.boot()
    assert.equal(q.draft, '尚未写完')
    assert.equal(q.state.running, offline)
    assert.deepEqual(f.player, initial)
    assert.equal(f.starts.length, offline ? 2 : 1)
  }
})

test('接管暂停与手动暂停均跨重开保留，继续只启动已确认的甲，停止后不续挂', () => {
  for (const takeover of [true, false]) {
    const f = fixture()
    const p = f.page()
    p.start(a, true)
    if (takeover) p.hooks().onPause('接管')
    else p.control('pause')
    p.saveDraft(b)
    p.hide()
    f.wait(30)
    const q = f.page()
    q.boot()
    assert.equal(q.state.paused, true)
    assert.equal(q.state.confirmed, a)
    assert.equal(q.draft, b)
    assert.deepEqual(f.starts, [parse(a)])
    q.control('resume')
    assert.deepEqual(f.starts, [parse(a), parse(a)])
    q.control('stop')
    q.hide()
    f.wait(20)
    f.page().boot()
    assert.equal(f.starts.length, 2)
    assert.deepEqual(f.settlements, [])
    assert.deepEqual(f.player, initial)
  }
})

test('跨页暂停、原页继续、异页接手，旧回调和旧按钮不能控制新一轮', () => {
  const f = fixture()
  const p = f.page()
  p.start(a, true)
  const stale = p.hooks()
  const q = f.page()
  q.boot()
  q.control('pause')
  p.notify()
  p.control('resume')
  assert.deepEqual(p.events, ['start', 'pause', 'resume'])
  q.notify()
  p.control('pause')
  q.notify()
  q.control('resume')
  assert.equal(p.control('stop'), false)
  p.notify()
  assert.equal(p.events.at(-1), 'stop')
  assert.equal(p.state.remote, true)
  stale.onEnd('旧任务')
  stale.onPause('旧接管')
  p.hide()
  assert.equal(q.control('stop'), true)
  assert.equal(f.data.has(auth), false)
  assert.deepEqual(f.starts, [parse(a), parse(a)])
})

test('跨页停止先于旧页退出，延迟事件、旧页改稿和恢复均不能复活', () => {
  const f = fixture()
  const p = f.page()
  p.start(a, true)
  const q = f.page()
  q.boot()
  q.control('stop')
  p.saveDraft(b)
  p.hide()
  p.notify()
  f.wait(10)
  p.boot()
  assert.equal(p.state.running, false)
  assert.deepEqual(p.events, ['start', 'stop'])
  assert.equal(f.page().draft, b)
  assert.deepEqual(f.player, initial)
})

test('错误版本、缺字段、错误类型与被清除的草稿均不能触发离线写入', () => {
  for (const patch of [{ v: 2 }, { language: 2 }, { offline: 1 }, { code: undefined }, { paused: null }, null]) {
    const f = fixture()
    const p = f.page()
    p.start(a, true)
    p.hide()
    f.wait(10)
    if (patch) f.data.set(auth, JSON.stringify({ ...JSON.parse(f.data.get(auth)), ...patch }))
    else f.data.delete(key)
    const before = [...f.data]
    f.page().boot()
    assert.deepEqual([...f.data], before)
    assert.equal(f.starts.length, 1)
    assert.deepEqual(f.player, initial)
  }
})

test('并发编辑、坏档和写入失败时保留原档，不误报保存或领取成功', () => {
  const f = fixture()
  const p = f.page()
  const q = f.page()
  p.start(a, true)
  assert.equal(q.saveDraft(b), false)
  assert.ok(q.state.draftError)
  assert.equal(f.page().draft, a)
  p.hide()
  f.wait(10)
  f.storage.setItem = () => { throw Error() }
  const r = f.page()
  r.boot()
  assert.ok(r.state.sessionError)
  assert.deepEqual(f.player, initial)
  assert.equal(f.starts.length, 1)
  f.data.set(key, '{')
  assert.equal(f.page().saveDraft(b), false)
  assert.equal(f.data.get(key), '{')
})

test('点击停止或暂停立即关页，延迟取得的锁不能撤销操作或恢复离线', async () => {
  for (const action of ['pause', 'stop']) {
    const f = fixture()
    const locks = { request: (_, run) => Promise.resolve().then(run) }
    const p = f.page({ locks })
    await p.start(a, true)
    const pending = p.control(action)
    p.hide()
    f.wait(10)
    const q = f.page()
    q.boot()
    await pending
    assert.equal(q.state.paused, action === 'pause')
    assert.equal(q.state.running, action === 'pause')
    assert.deepEqual(f.starts, [parse(a)])
    assert.deepEqual(f.player, initial)
  }
})

test('离线启动解析期间被别页停止，不能写回授权或角色', () => {
  const f = fixture()
  const p = f.page()
  p.start(a, true)
  const q = f.page()
  q.boot()
  p.hide()
  f.wait(4)
  const r = f.page({ parse(code) {
    assert.equal(q.control('stop'), true)
    return parse(code)
  } })
  assert.equal(r.boot(), false)
  assert.equal(f.data.has(auth), false)
  assert.deepEqual(f.player, initial)
  assert.deepEqual(f.starts, [parse(a)])
})

test('收到别页新授权不启动；清空存储立即停止，延迟事件按现值处理', () => {
  const f = fixture()
  const p = f.page()
  const q = f.page()
  p.start(a, true)
  q.notify()
  assert.equal(q.state.confirmed, a)
  assert.deepEqual(q.events, [])
  q.refreshDraft()
  assert.equal(q.state.script, a)
  f.data.clear()
  p.storageChanged({ key: null })
  q.notify()
  assert.equal(q.state.running, false)
  assert.deepEqual(p.events, ['start', 'stop'])
  p.hide()
  assert.equal(f.data.size, 0)
})
