import test from 'node:test'
import assert from 'node:assert/strict'

const dawn = 6 * 60
const dusk = 18 * 60
const halfDaySeconds = 30 * 60

function replaceGlobal(key, value) {
  const old = Object.getOwnPropertyDescriptor(globalThis, key)
  Object.defineProperty(globalThis, key, { configurable: true, value })
  return () => {
    if (old) Object.defineProperty(globalThis, key, old)
    else delete globalThis[key]
  }
}

// 每例使用空白存档，在同一时钟上显式重置日期，隔离前例的帧余量。
let initial
async function clock(t, minute, patch = {}) {
  const data = new Map()
  const restore = replaceGlobal('localStorage', {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  })
  let store
  t.after(() => {
    try { store?.saveNow() } finally { restore() }
  })
  store = await import('./store.js?cityClock')
  initial ??= store.getState()
  store.set({ ...initial, day: 0 })
  store.set({ day: 1, minute, ...patch })
  return store
}

function expectTime(store, day, minute, display) {
  const s = store.getState()
  const actual = store.fmtTime(s.minute)
  const detail = `第${s.day}天 ${actual} (minute=${s.minute})，应为第${day}天 ${display} (minute=${minute})`
  assert.equal(s.day, day, detail)
  assert.equal(actual, display, detail)
  assert.ok(Math.abs(s.minute - minute) < 1e-7, detail)
}

test('连续两次 update(1800) 从清晨到傍晚，再到次日清晨', async t => {
  const store = await clock(t, dawn)
  assert.equal(store.CITY_MINUTES_PER_SECOND, 720 / halfDaySeconds)
  store.update(halfDaySeconds)
  expectTime(store, 1, dusk, '18:00')
  store.update(halfDaySeconds)
  expectTime(store, 2, dawn, '06:00')
})

test('白天和夜间各 30 分钟，最后 2.5 秒走完一个游戏分钟', async t => {
  const store = await clock(t, dawn)
  store.update(halfDaySeconds - 2.5)
  expectTime(store, 1, dusk - 1, '17:59')
  store.update(2.5)
  expectTime(store, 1, dusk, '18:00')
  store.update(halfDaySeconds - 2.5)
  expectTime(store, 2, dawn - 1, '05:59')
  store.update(2.5)
  expectTime(store, 2, dawn, '06:00')
})

// 与场景一样逐帧调用 update，不额外补帧或四舍五入 HUD 时间。
for (const hz of [10, 30, 60, 75]) {
  for (const [start, day, end, display] of [
    [dawn, 1, dusk, '18:00'],
    [dusk, 2, dawn, '06:00'],
  ]) {
    test(`${hz} Hz 从 ${start / 60} 点连续运行 30 分钟到 ${display}`, async t => {
      const store = await clock(t, start)
      const frames = halfDaySeconds * hz
      for (let i = 1; i < frames; i++) store.update(1 / hz)
      const before = store.getState()
      assert.ok((before.day - 1) * 1440 + before.minute < (day - 1) * 1440 + end)
      store.update(1 / hz)
      expectTime(store, day, end, display)
    })
  }
}

for (const hz of [5, 8]) {
  test(`${hz} Hz 前台仍一小时过一天，体力和心情沿用每帧 100ms 上限`, async t => {
    const store = await clock(t, dawn, {stamina: 30, satiety: 100, mood: 100})
    const frame = 1 / hz
    const frames = halfDaySeconds * hz
    const tick = () => store.update(Math.min(frame, 0.1), frame)
    // 5 秒在两种帧率下都正好跨到整分钟，不需要手动结清帧余量。
    const first = hz * 5
    for (let i = 0; i < first; i++) tick()
    expectTime(store, 1, dawn + 2, '06:02')
    assert.ok(Math.abs(store.getState().stamina - (30 + 1.35 * first * 0.1)) < 1e-7)
    assert.ok(Math.abs(store.getState().satiety - (100 - 0.11 * first * 0.1)) < 1e-7)
    for (let i = first; i < frames; i++) tick()
    expectTime(store, 1, dusk, '18:00')
    for (let i = 0; i < frames; i++) tick()
    expectTime(store, 2, dawn, '06:00')
    assert.ok(Math.abs(store.getState().mood - (100 - 0.012 * frames * 2 * 0.1)) < 1e-7)
  })
}

test('从午夜起每半秒更新一次，15 分钟后正好显示 06:00', async t => {
  const store = await clock(t, 0)
  for (let i = 0; i < 1800; i++) store.update(0.5)
  expectTime(store, 1, dawn, '06:00')
})

test('23:59 经 25 个 100ms 帧只跨日一次，零时长更新不重复计时', async t => {
  const store = await clock(t, 1439)
  for (let i = 0; i < 25; i++) store.update(0.1)
  expectTime(store, 2, 0, '00:00')
  store.update(0)
  store.update(0)
  expectTime(store, 2, 0, '00:00')
  store.update(2.5)
  expectTime(store, 2, 1, '00:01')
})

test('一次跨多个午夜保留余下的游戏分钟', async t => {
  const store = await clock(t, 1439)
  store.update(2 * 3600 + 5)
  expectTime(store, 4, 1, '00:01')
})

test('不齐帧长在最后一个毫秒跨日，不能提前进位', async t => {
  const store = await clock(t, 1439)
  store.update(2.499)
  expectTime(store, 1, 1439.9996, '23:59')
  store.update(0.001)
  expectTime(store, 2, 0, '00:00')
})

test('午夜前一毫秒保存再载入，最后一帧精度不丢失', async t => {
  const store = await clock(t, 1439)
  store.update(2.499)
  store.saveNow()
  const restored = await import('./store.js')
  try {
    expectTime(restored, 1, 1439.9996, '23:59')
    restored.update(0.001)
    expectTime(restored, 2, 0, '00:00')
  } finally {
    restored.saveNow()
  }
})

test('休息失败和无关状态更新保留帧余量，主动跳时则丢弃', async t => {
  const store = await clock(t, 1439)
  store.update(.25)
  assert.equal(store.act({type:'rest'}), false)
  store.set({panel:null})
  store.update(2.25)
  expectTime(store, 2, 0, '00:00')
  store.update(.25)
  store.set({minute:600})
  store.update(2.25)
  expectTime(store, 2, 600.9, '10:00')
})

test('后台时间不推进城市时钟，回到前台后接着计时', async t => {
  const store = await clock(t, dusk - 1)
  const doc = { hidden: true }
  t.after(replaceGlobal('document', doc))
  store.update(3600)
  store.update(0.1, 3600)
  expectTime(store, 1, dusk - 1, '17:59')
  doc.hidden = false
  store.update(2.5)
  expectTime(store, 1, dusk, '18:00')
})

test('余额不足时睡眠失败，不跳日且保留已走过的帧时间', async t => {
  const store = await clock(t, 1439, { money: 0 })
  store.update(0.25)
  store.sleep()
  assert.equal(store.getState().day, 1)
  store.update(2.25)
  expectTime(store, 2, 0, '00:00')
})

for (const home of [false, true]) {
  test(`${home ? '天台休息' : '公寓睡眠'}到次日 08:00，醒后只计新帧`, async t => {
    const store = await clock(t, 1439, home ? {
      owned: { home: 1 }, layout: { A: { type: 'home', rotation: 0, style: 'cedar' } },
    } : { money: 200 })
    for (let i = 0; i < 4; i++) store.update(1 / 16)
    if (home) assert.equal(store.act({ type: 'rest' }), true)
    else store.sleep()
    expectTime(store, 2, 480, '08:00')
    store.update(2.25)
    expectTime(store, 2, 480.9, '08:00')
  })
}
