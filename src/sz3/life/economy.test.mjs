// 等级、资产定价、钱包、福利与离线托管。运行全部经济测试可用
// node --test --test-concurrency=1 "src/sz3/life/economy*.test.mjs"
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ASSETS, CARS, HOUR, IDLE_MS, KITS, LEVELS, MIN, OFFERS, RANKS, assetById,
  idleIncome, levelOf, moneyChange, offerOf, restoreLife, transact, yuan,
} from './economy.js'
import { NOW, START_MONEY, base, merge } from './economy.fixtures.mjs'

// =====================================================================
// 等级、金额与静态表
// =====================================================================

test('等级由 XP 台阶决定，段位与等级一一对应', () => {
  assert.deepEqual(LEVELS, [0, 40, 155, 360, 660, 1120, 2000, 3800])
  assert.equal(LEVELS.length, RANKS.length)
  for (let i = 0; i < LEVELS.length; i++) {
    assert.equal(levelOf(LEVELS[i]), i + 1)
    if (i > 0) assert.equal(levelOf(LEVELS[i] - 1), i)
  }
  assert.equal(levelOf(0), 1)
  assert.equal(levelOf(1_000_000), 8)
})

test('金额格式化使用人民币符号与千分位', () => {
  assert.equal(yuan(0), '¥0')
  assert.equal(yuan(84), '¥84')
  assert.ok(yuan(4080).startsWith('¥'))
  assert.ok(yuan(4080).includes('4,080'))
})

test('资产表含五件建筑包与十二台车，价格与解锁等级成表', () => {
  assert.equal(ASSETS.length, 5 + 12)
  assert.equal(CARS.length, 12)
  assert.equal(new Set(ASSETS.map(a => a.id)).size, ASSETS.length)
  for (const a of ASSETS) {
    assert.ok(Number.isSafeInteger(a.price) && a.price > 0, a.id)
    assert.ok(Number.isInteger(a.level) && a.level >= 1 && a.level <= 8, a.id)
    assert.equal(typeof a.name, 'string')
  }
  assert.deepEqual(KITS.parking, { price: 100, level: 2, desc: '展出已购车辆' })
  assert.equal(KITS.garden.price, 160)
  assert.equal(KITS.studio.price, 1250)
  assert.equal(KITS.home.price, 4200)
  assert.equal(KITS.villa.price, 36000)
  assert.equal(assetById('studio').name, '摄影工作室')
  assert.equal(assetById('villa').level, 5)
  assert.equal(assetById('gpt-r6').price, 57800)
  assert.equal(assetById('gpt-r6').level, 4)
  assert.equal(assetById('gpt-r6').vehicle, true)
  assert.equal(assetById('studio').vehicle, undefined)
  assert.equal(assetById('__proto__'), undefined)
  assert.equal(assetById('constructor'), undefined)
})

test('未知操作一律拒绝', () => {
  const r = transact(base(), { type: 'nope' }, NOW, [0, 0])
  assert.equal(r.ok, false)
  assert.equal(r.message, '无效操作')
})

// =====================================================================
// 钱包记账
// =====================================================================

test('收支记账区分收入与支出，账本最新在前且最多 40 条', () => {
  const s = base({ money: 100, day: 3 })
  const income = moneyChange(s, 50, '收入')
  assert.equal(income.money, 150)
  assert.equal(income.earned, 50)
  assert.equal(income.spent, 0)
  assert.deepEqual(income.ledger[0], { label: '收入', amount: 50, day: 3 })

  const spend = moneyChange(s, -30, '支出')
  assert.equal(spend.money, 70)
  assert.equal(spend.earned, 0)
  assert.equal(spend.spent, 30)
  assert.deepEqual(spend.ledger[0], { label: '支出', amount: -30, day: 3 })

  assert.throws(() => moneyChange(s, -101, '超额'), /余额不足/)
  assert.throws(() => moneyChange(s, 1.5, '非整数'), /余额不足/)

  let long = s
  for (let i = 0; i < 50; i++) long = { ...long, ...moneyChange(long, 1, '第' + i + '条') }
  assert.equal(long.ledger.length, 40)
  assert.equal(long.ledger[0].label, '第49条')
  assert.equal(long.ledger[39].label, '第10条')
})

// =====================================================================
// 抽验福利（项目派单）计时
// =====================================================================

test('抽验福利按项目时长与完成单数结算，并进入冷却', () => {
  assert.equal(OFFERS.length, 3)
  assert.deepEqual(OFFERS.map(o => [o.name, o.count, o.pay]),
    [['新来深餐补', 1, 60], ['一天社区协作', 3, 380], ['双日创意市集', 5, 960]])
  assert.equal(OFFERS[0].duration, 30 * MIN)
  assert.equal(OFFERS[1].duration, 24 * HOUR)
  assert.equal(OFFERS[2].duration, 48 * HOUR)

  let s = base({ closed: 0 })
  const join = transact(s, { type: 'joinOffer' }, NOW, [0, 0])
  assert.equal(join.ok, true, join.message)
  assert.deepEqual(join.patch.offer, { start: NOW, base: 0 })
  s = merge(s, join.patch)

  // 同一时间不能重复报名
  const join2 = transact(s, { type: 'joinOffer' }, NOW, [0, 0])
  assert.equal(join2.ok, false)
  assert.equal(join2.message, '暂无新派单')

  // 时间没到不能领
  assert.equal(transact(s, { type: 'claimOffer' }, NOW + 29 * MIN, [0, 0]).message, '项目条件尚未达成')
  // 时间到了但单数不够也不能领
  assert.equal(transact(s, { type: 'claimOffer' }, NOW + 30 * MIN, [0, 0]).message, '项目条件尚未达成')

  const claim = transact({ ...s, closed: 1 }, { type: 'claimOffer' }, NOW + 30 * MIN, [0, 0])
  assert.equal(claim.ok, true, claim.message)
  assert.equal(claim.patch.money, START_MONEY + 60)
  assert.equal(claim.patch.offer, null)
  assert.equal(claim.patch.offerIndex, 1)
  assert.equal(claim.patch.nextOffer, NOW + 30 * MIN + 6 * HOUR)
  assert.deepEqual(claim.patch.ledger[0], { label: '新来深餐补', amount: 60, day: 1 })

  // 冷却期内不能再次报名
  s = merge(s, claim.patch)
  const cooled = transact(s, { type: 'joinOffer' }, NOW + 30 * MIN + HOUR, [0, 0])
  assert.equal(cooled.ok, false)
  assert.equal(cooled.message, '暂无新派单')

  // 冷却结束后可以报下一单
  const join3 = transact(s, { type: 'joinOffer' }, NOW + 30 * MIN + 6 * HOUR + 1, [0, 0])
  assert.equal(join3.ok, true, join3.message)
  s = merge(s, join3.patch)
  assert.deepEqual(s.offer, { start: NOW + 30 * MIN + 6 * HOUR + 1, base: 0 })
  assert.equal(offerOf(s).name, '一天社区协作')

  // 第二单需要 24 小时且完成 3 单
  assert.equal(transact(s, { type: 'claimOffer' }, s.offer.start + 24 * HOUR, [0, 0]).message, '项目条件尚未达成')
  const claim2 = transact({ ...s, closed: 3 }, { type: 'claimOffer' }, s.offer.start + 24 * HOUR, [0, 0])
  assert.equal(claim2.ok, true, claim2.message)
  assert.equal(claim2.patch.money, START_MONEY + 60 + 380)
  assert.equal(claim2.patch.offerIndex, 2)
  assert.deepEqual(claim2.patch.ledger[0], { label: '一天社区协作', amount: 380, day: 1 })

  // 领奖后同一单不能重复领取
  s = merge(s, claim2.patch)
  assert.equal(transact(s, { type: 'claimOffer' }, s.nextOffer + 48 * HOUR, [0, 0]).message, '项目条件尚未达成')
})

test('派单类型按 offerIndex 轮转，且以报名时的完成数为基准', () => {
  assert.equal(offerOf({ offerIndex: 0 }).name, '新来深餐补')
  assert.equal(offerOf({ offerIndex: 1 }).name, '一天社区协作')
  assert.equal(offerOf({ offerIndex: 2 }).name, '双日创意市集')
  assert.equal(offerOf({ offerIndex: 3 }).name, '新来深餐补')
  assert.equal(offerOf({ offerIndex: 4 }).name, '一天社区协作')

  // 报名时记录完成数，之后只统计新增的单
  let s = base({ closed: 7 })
  const join = transact(s, { type: 'joinOffer' }, NOW, [0, 0])
  s = merge(s, join.patch)
  assert.equal(s.offer.base, 7)
  assert.equal(transact({ ...s, closed: 7 }, { type: 'claimOffer' }, NOW + 48 * HOUR, [0, 0]).message, '项目条件尚未达成')
  const claim = transact({ ...s, closed: 8 }, { type: 'claimOffer' }, NOW + 48 * HOUR, [0, 0])
  assert.equal(claim.ok, true, claim.message)
  assert.equal(claim.patch.money, START_MONEY + 60)
  assert.equal(claim.patch.offerIndex, 1)

  // 双日创意市集需要 5 单
  const s2 = base({ closed: 12, offerIndex: 2, nextOffer: 0 })
  const join2 = transact(s2, { type: 'joinOffer' }, NOW, [0, 0])
  const t = merge(s2, join2.patch)
  assert.equal(offerOf(t).name, '双日创意市集')
  assert.equal(transact({ ...t, closed: 16 }, { type: 'claimOffer' }, NOW + 48 * HOUR, [0, 0]).message, '项目条件尚未达成')
  const claim2 = transact({ ...t, closed: 17 }, { type: 'claimOffer' }, NOW + 48 * HOUR, [0, 0])
  assert.equal(claim2.ok, true, claim2.message)
  assert.equal(claim2.patch.money, START_MONEY + 960)
  assert.equal(claim2.patch.offerIndex, 3)
})

// =====================================================================
// 离线托管领取
// =====================================================================

test('离线托管每满 5 分钟结算一元，最多累积 4 小时', () => {
  assert.equal(IDLE_MS, 4 * HOUR)
  let s = base()
  assert.equal(idleIncome(s, NOW), 0)

  const start = transact(s, { type: 'idle' }, NOW, [0, 0])
  assert.equal(start.ok, true, start.message)
  assert.deepEqual(start.patch.idle, { start: NOW, collected: 0 })
  s = merge(s, start.patch)

  // 托管中不能再开一次
  const again = transact(s, { type: 'idle' }, NOW, [0, 0])
  assert.equal(again.ok, false)
  assert.equal(again.message, '正在托管')

  // 未满一格没有收益
  assert.equal(idleIncome(s, NOW + 4 * MIN), 0)
  assert.equal(idleIncome(s, NOW + 5 * MIN), 1)
  assert.equal(idleIncome(s, NOW + 12 * MIN), 2)

  // 没有可结算的份额
  const none = transact(s, { type: 'collectIdle' }, NOW + 5 * MIN - 1, [0, 0])
  assert.equal(none.ok, false)
  assert.equal(none.message, '每满 5 分钟结算 ¥1')

  const c1 = transact(s, { type: 'collectIdle' }, NOW + 12 * MIN, [0, 0])
  assert.equal(c1.ok, true, c1.message)
  assert.equal(c1.patch.money, START_MONEY + 2)
  assert.deepEqual(c1.patch.idle, { start: NOW, collected: 2 })
  assert.deepEqual(c1.patch.ledger[0], { label: '寄存柜分成', amount: 2, day: 1 })
  s = merge(s, c1.patch)

  // 领过的份额不会重复计算
  assert.equal(idleIncome(s, NOW + 12 * MIN), 0)
  // 离线再久也只按 4 小时封顶
  assert.equal(idleIncome(s, NOW + 12 * MIN + 10 * HOUR), 48 - 2)

  const c2 = transact(s, { type: 'collectIdle' }, NOW + 12 * MIN + 10 * HOUR, [0, 0])
  assert.equal(c2.ok, true, c2.message)
  assert.equal(c2.patch.money, START_MONEY + 48)
  assert.equal(c2.patch.idle, null)
  s = merge(s, c2.patch)
  assert.equal(s.idle, null)
  assert.equal(idleIncome(s, NOW + 20 * HOUR), 0)
  const c3 = transact(s, { type: 'collectIdle' }, NOW + 20 * HOUR, [0, 0])
  assert.equal(c3.ok, false)
})

test('离线托管在存档中保留进度与已领份额', () => {
  const s = restoreLife({ idle: { start: 1000, collected: 7 } })
  assert.deepEqual(s.idle, { start: 1000, collected: 7 })
  assert.equal(idleIncome(s, 1000 + 40 * MIN), 8 - 7)
  // 4 小时封顶后剩余 48-7 = 41 格
  assert.equal(idleIncome(s, 1000 + 4 * HOUR), 48 - 7)
  // 已领超过累计时不产生负数
  assert.equal(idleIncome(s, 1000 + 30 * MIN), 0)
})
