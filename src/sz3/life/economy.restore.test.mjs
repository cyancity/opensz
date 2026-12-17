import assert from 'node:assert/strict'
import test from 'node:test'
import { initialLife, restoreLife } from './economy.js'
import { base } from './economy.fixtures.mjs'

// =====================================================================
// 存档迁移
// =====================================================================

test('空档迁移回默认生活状态', () => {
  assert.deepEqual(restoreLife({}), initialLife())
  assert.deepEqual(restoreLife({}).owned, {})
  assert.deepEqual(restoreLife({}).layout, {})
})

test('存档迁移丢弃非法数值与越权资产', () => {
  const s = restoreLife({
    xp: -5, closed: 1.5, earned: 'x', spent: NaN, offerIndex: -1, nextOffer: Infinity,
    licensed: 'yes', ridePass: false,
    owned: { studio: 1, garden: 2, 'gpt-evija': 1, 'gpt-r6': 1 },
    carId: 'gpt-r6',
  })
  assert.equal(s.xp, 0)
  assert.equal(s.closed, 0)
  assert.equal(s.earned, 0)
  assert.equal(s.spent, 0)
  assert.equal(s.offerIndex, 0)
  assert.equal(s.nextOffer, 0)
  assert.equal(s.licensed, false)
  assert.equal(s.ridePass, false)
  // 等级不足的资产被丢弃，数值不为 1 的条目也丢弃
  assert.deepEqual(s.owned, {})
  assert.equal(s.carId, null)
})

test('存档迁移保留合法资产、常用车与天台布局', () => {
  const s = restoreLife({
    xp: 4000,
    owned: { studio: 1, garden: 1, 'city-hatch': 1 },
    carId: 'city-hatch',
    layout: { A: { type: 'studio', rotation: 0, style: 'cedar' } },
  })
  assert.deepEqual(s.owned, { studio: 1, garden: 1, 'city-hatch': 1 })
  assert.equal(s.carId, 'city-hatch')
  assert.deepEqual(s.layout, { A: { type: 'studio', rotation: 0, style: 'cedar' } })

  // 等级不足的常用车被丢弃
  const low = restoreLife({ xp: 0, owned: { 'gpt-r6': 1 }, carId: 'gpt-r6' })
  assert.equal(low.carId, null)
  assert.deepEqual(low.owned, {})

  // 布局损坏或越权时只丢弃布局，不影响其它字段
  const broken = restoreLife({ xp: 4000, owned: { studio: 1 }, layout: { A: { type: 'studio' } } })
  assert.deepEqual(broken.layout, {})
  assert.deepEqual(broken.owned, { studio: 1 })
  const unknown = restoreLife({ xp: 4000, layout: { E: { type: 'garden', rotation: 0, style: 'cedar' } } })
  assert.deepEqual(unknown.layout, {})
  const notOwned = restoreLife({ xp: 4000, layout: { A: { type: 'villa', rotation: 0, style: 'cedar' } } })
  assert.deepEqual(notOwned.layout, {})
})

test('存档迁移修正任务、托管、福利与账本', () => {
  const task = restoreLife({ task: { id: 'welcome', index: 1, started: 123 } })
  assert.deepEqual(task.task, { id: 'welcome', index: 1, started: 123, until: 0 })
  assert.equal(restoreLife({ task: { id: 'welcome', index: 9 } }).task, null)
  assert.equal(restoreLife({ task: { id: 'nope', index: 0 } }).task, null)
  assert.equal(restoreLife({ task: { id: 'welcome', index: 0, started: -5 } }).task.started, 0)

  assert.deepEqual(restoreLife({ idle: { start: 100, collected: 47 } }).idle, { start: 100, collected: 47 })
  assert.equal(restoreLife({ idle: { start: 100, collected: 48 } }).idle, null)
  assert.equal(restoreLife({ idle: { start: 100, collected: -1 } }).idle, null)

  assert.deepEqual(restoreLife({ closed: 5, offer: { start: 100, base: 3 } }).offer, { start: 100, base: 3 })
  assert.equal(restoreLife({ closed: 2, offer: { start: 100, base: 3 } }).offer, null)

  const ledger = restoreLife({
    ledger: [
      { label: '有效', amount: -12, day: 3 },
      { label: '金额非法', amount: 'x', day: 1 },
      { amount: 5, day: 1 },
      null,
      { label: '负数合法', amount: -1, day: 0 },
    ],
  })
  assert.deepEqual(ledger.ledger, [
    { label: '有效', amount: -12, day: 3 },
    { label: '负数合法', amount: -1, day: 0 },
  ])

  const many = restoreLife({
    ledger: Array.from({ length: 60 }, (_, i) => ({ label: '第' + i + '条', amount: i, day: 1 })),
  })
  assert.equal(many.ledger.length, 40)
  assert.equal(many.ledger[0].label, '第0条')
  assert.equal(many.ledger[39].label, '第39条')
})

test('存档迁移不负责钱包与体力等运行时字段', () => {
  const s = restoreLife({ xp: 100, money: 5000, day: 4, stamina: 30, mood: 20, hp: 70, satiety: 10 })
  assert.equal(s.money, undefined)
  assert.equal(s.day, undefined)
  assert.equal(s.stamina, undefined)
  assert.equal(s.mood, undefined)
  assert.equal(s.hp, undefined)
  assert.equal(s.satiety, undefined)
  assert.equal(s.xp, 100)
})
