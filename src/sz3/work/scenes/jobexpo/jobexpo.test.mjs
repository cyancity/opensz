import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BAG_NEED_TOTAL,
  BONUS_MAX,
  BOOTHS,
  CRATES,
  LANES,
  buildGateQueue,
  calcExpoResult,
  checkCrateBooth,
  checkLane,
  judgeBagWindow,
} from './data.js'

test('入口队列与通道匹配校验正确', () => {
  const queue = buildGateQueue(8, () => 0.42)
  assert.equal(queue.length, 8)
  const laneIds = new Set(LANES.map((l) => l.id))
  for (const v of queue) {
    assert.ok(laneIds.has(v.lane))
    assert.equal(checkLane(v, v.lane), true)
    assert.equal(checkLane(v, 'unknown'), false)
  }
})

test('展品与展位一一匹配且每展位 2 件', () => {
  const counts = Object.fromEntries(BOOTHS.map((b) => [b.id, 0]))
  for (const c of CRATES) {
    assert.equal(checkCrateBooth(c, c.booth), true)
    assert.equal(checkCrateBooth(c, 'other'), false)
    counts[c.booth] += 1
  }
  for (const b of BOOTHS) {
    assert.equal(counts[b.id], 2)
  }
})

test('节奏发袋判定窗口正常且 reduced 模式放宽', () => {
  assert.equal(judgeBagWindow(52, false), 'perfect')
  assert.equal(judgeBagWindow(65, false), 'good')
  assert.equal(judgeBagWindow(82, false), 'miss')
  // reduced 模式更宽容
  assert.equal(judgeBagWindow(63, true), 'perfect')
  assert.equal(judgeBagWindow(73, true), 'good')
})

test('表现结算分档合理且奖金不超过上限', () => {
  const perfect = calcExpoResult({
    gateFirstTry: 8,
    gateTotal: 8,
    crateTotal: 6,
    crateMistakes: 0,
    bagNeed: BAG_NEED_TOTAL,
    bagPerfect: BAG_NEED_TOTAL,
    bagGood: 0,
    bagWrong: 0,
  })
  assert.equal(perfect.grade, 'S')
  assert.equal(perfect.bonus, BONUS_MAX)
  assert.equal(perfect.totalScore, 100)

  const rough = calcExpoResult({
    gateFirstTry: 2,
    gateTotal: 8,
    crateTotal: 6,
    crateMistakes: 4,
    bagNeed: BAG_NEED_TOTAL,
    bagPerfect: 1,
    bagGood: 2,
    bagWrong: 5,
  })
  assert.ok(rough.bonus >= 0 && rough.bonus <= BONUS_MAX)
  assert.ok(['B', 'C'].includes(rough.grade))
})
