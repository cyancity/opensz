import test from 'node:test'
import assert from 'node:assert/strict'
import { DECAY_MS, isRestricted, restoreLaw } from './law.js'

function memorySave(t) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let saved = null
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => saved, setItem: (_, value) => { saved = value } },
  })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  })
  return () => JSON.parse(saved)
}

test('独立存档中提示不处罚，警告、账本与锁定立即落盘，刷新不重复扣款', async t => {
  const read = memorySave(t)
  const { set, getState, saveNow } = await import('../store.js')
  const { recordOffense } = await import('./authority.js')
  try {
    set({ day: 6, minute: 600, money: 32, law: restoreLaw(null) })
    recordOffense('red')
    assert.match(getState().toast.text, /仅提醒/)
    assert.equal(getState().law.count, 0)
    assert.equal(getState().money, 32)
    set({ day: 1 })
    recordOffense('pedestrian')
    assert.match(getState().toast.text, /警告/)
    assert.equal(read().law.count, 1)
    recordOffense('pedestrian')
    const fined = read()
    assert.equal(fined.money, 0)
    assert.equal(fined.spent, 32)
    assert.equal(fined.ledger[0].amount, -32)
    assert.equal(fined.law.count, 2)
    recordOffense('pedestrian')
    const raw = read()
    const law = restoreLaw(raw)
    assert.equal(isRestricted({ ...raw, law }), true)
    assert.equal(law.lockedUntil, getState().law.lockedUntil)
    assert.equal(law.reason, 'pedestrian')
    assert.deepEqual(raw.ledger, fined.ledger)
    assert.equal(raw.money, 0)
  } finally {
    saveNow()
  }
})

test('持续在线满一天自动降级，旧计时器不能覆盖后续事件', async t => {
  const read = memorySave(t)
  const { set, getState, saveNow } = await import('../store.js')
  const { recordOffense, scheduleDecay } = await import('./authority.js')
  const day = 86_400_000
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  try {
    set({ day: 1, minute: 600, money: 200, law: restoreLaw(null) })
    recordOffense('pedestrian')
    scheduleDecay(getState().law)
    t.mock.timers.tick(5000)
    recordOffense('pedestrian')
    scheduleDecay(getState().law)
    t.mock.timers.tick(day - 1)
    assert.equal(getState().law.count, 2)
    t.mock.timers.tick(1)
    assert.equal(getState().law.count, 1)
    t.mock.timers.tick(1000)
    assert.equal(read().law.count, 1)
  } finally {
    saveNow()
    t.mock.timers.reset()
  }
})

test('树木仅提醒，步行区连续触碰合并一次罚款，不挤掉撞人警告，刷新不追扣', async t => {
  const read = memorySave(t)
  const { set, getState, saveNow } = await import('../store.js')
  const { recordOffense } = await import('./authority.js')
  let now = 1_800_000_000_000
  t.mock.method(Date, 'now', () => now)
  try {
    set({ day: 1, minute: 600, money: 500, law: restoreLaw(null) })
    const before = read()
    assert.match(recordOffense('tree').message, /仅提醒/)
    assert.equal(recordOffense('facility', { kind: 'tree' }), null)
    assert.match(recordOffense('sidewalk').message, /罚款 ¥20/)
    const paid = read()
    assert.equal(paid.money,480)
    assert.equal(paid.ledger[0].amount,-20)
    assert.equal(paid.spent,before.spent+20)
    assert.deepEqual(paid.law.history.map(e=>e.kind),['sidewalk'])
    const toast = getState().toast
    for (let i = 0; i < 3; i++) {
      now += 3000
      assert.equal(recordOffense('tree'), null)
      assert.equal(recordOffense('sidewalk'), null)
    }
    assert.equal(getState().toast, toast)
    assert.deepEqual(getState().law, paid.law)
    assert.deepEqual(read().ledger,paid.ledger)
    assert.deepEqual(restoreLaw(read(),now),paid.law)
    now += 6000
    assert.match(recordOffense('tree').message, /仅提醒/)
    assert.match(recordOffense('pedestrian').message, /警告/)
    assert.equal(recordOffense('tree'), null)
    assert.match(getState().toast.text, /警告/)
    assert.equal(read().money, paid.money)
    assert.deepEqual(read().ledger, paid.ledger)
    assert.deepEqual(read().law.history.map(e => e.kind), ['pedestrian','sidewalk'])
    assert.equal(recordOffense('sidewalk').fine,20)
    assert.equal(read().money,460)
    assert.equal(read().law.count,1)
    assert.equal(read().law.ordinaryCount,0)
  } finally {
    saveNow()
  }
})

test('普通违规连续扣款立即落盘，在线计时先降普通违规，再降撞人', async t => {
  const read = memorySave(t)
  const { set, getState, saveNow } = await import('../store.js')
  const { recordOffense, scheduleDecay } = await import('./authority.js')
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 })
  try {
    set({ day: 1, minute: 600, money: 200, law: restoreLaw(null) })
    recordOffense('red')
    recordOffense('speeding')
    recordOffense('facility')
    assert.equal(read().money, 100)
    assert.equal(read().law.ordinaryCount, 3)
    assert.equal(read().law.lockedUntil, 0)
    scheduleDecay(getState().law)
    t.mock.timers.tick(5000)
    recordOffense('pedestrian')
    assert.equal(read().money, 100)
    scheduleDecay(getState().law)
    t.mock.timers.tick(DECAY_MS - 5001)
    assert.equal(getState().law.ordinaryCount, 3)
    t.mock.timers.tick(1)
    assert.equal(getState().law.ordinaryCount, 2)
    assert.equal(getState().law.count, 1)
    scheduleDecay(getState().law)
    t.mock.timers.tick(5000)
    assert.equal(getState().law.count, 0)
    t.mock.timers.tick(1000)
    assert.equal(read().law.ordinaryCount, 2)
    assert.equal(read().law.count, 0)
  } finally {
    saveNow()
    t.mock.timers.reset()
  }
})

test('站台挡车没有罚款；真实越线只扣余额，没钱不记债，补充钱包后不追扣', async t => {
  const read = memorySave(t)
  const { set, getState, saveNow } = await import('../store.js')
  const { recordOffense } = await import('./authority.js')
  let now = 1_800_010_000_000
  t.mock.method(Date,'now',()=>now)
  try {
    set({ day:1, minute:600, money:7, spent:0, ledger:[], law:restoreLaw(null) })
    const stop = recordOffense('sidewalk',{blocked:true,speedKmh:8,limitKmh:60})
    assert.match(stop.message,/仅提醒/)
    assert.equal(read().law.history.length,0)
    assert.equal(read().money,7)
    assert.equal(recordOffense('sidewalk',{blocked:false}).fine,7)
    assert.equal(read().money,0)
    assert.equal(read().spent,7)
    assert.equal(read().law.license.points,11)
    const paid = read()
    now+=6001
    const empty = recordOffense('sidewalk')
    assert.equal(empty.fine,0)
    assert.match(empty.message,/余额为零，未扣款/)
    assert.equal(read().money,0)
    assert.deepEqual(read().ledger,paid.ledger)
    assert.deepEqual(read().law.license,paid.law.license)
    set({money:100,law:restoreLaw(read())})
    assert.equal(getState().money,100)
    assert.equal(isRestricted(getState()),false)
    assert.equal(read().money,100)
    assert.deepEqual(read().ledger,paid.ledger)
  } finally {
    saveNow()
  }
})
