import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildCardStacks,
  buildStepSummary,
  COUNT_PACKETS,
  countedTotal,
  evaluateSampleDecision,
  expectedTotal,
  isCountConfirmed,
  isSignatureReady,
  resolveStep,
  SAMPLE_CARDS,
  STREET_PEOPLE,
} from './model.js'

test('resolveStep 保留 scene.step 的题干与对错下标，缺省时回退到福田站迎宾', () => {
  const custom = resolveStep({
    index: 0,
    step: { title: '自定标题', brief: '自定说明', choices: ['甲', '乙', '丙'], correct: 2 },
  })
  assert.equal(custom.index, 0)
  assert.equal(custom.step.title, '自定标题')
  assert.equal(custom.step.correct, 2)
  assert.deepEqual(custom.step.choices, ['甲', '乙', '丙'])

  const fb0 = resolveStep({ index: 0 })
  assert.equal(fb0.step.choices[fb0.step.correct], '会展中心换乘指南')

  const fb1 = resolveStep({ index: 1 })
  assert.equal(fb1.step.choices[fb1.step.correct], '清点并登记交接')
})

test('buildCardStacks 准确映射三叠卡片对错状态', () => {
  const stacks = buildCardStacks(['机场出发须知', '会展中心换乘指南', '退票流程'], 1)
  assert.equal(stacks.length, 3)
  assert.deepEqual(stacks.map(s => s.isCorrect), [false, true, false])
  assert.equal(stacks[1].label, '会展中心换乘指南')
})

test('evaluateSampleDecision 正确判定新版留用与旧版/错版剔除', () => {
  const good = SAMPLE_CARDS.find(c => c.ok)
  const bad = SAMPLE_CARDS.find(c => !c.ok)
  assert.equal(evaluateSampleDecision(good, 'keep').pass, true)
  assert.equal(evaluateSampleDecision(good, 'reject').pass, false)
  assert.equal(evaluateSampleDecision(bad, 'reject').pass, true)
  assert.equal(evaluateSampleDecision(bad, 'keep').pass, false)
})

test('环节 1 人行道上有且只有一位佩戴工牌的交接同事', () => {
  const colleagues = STREET_PEOPLE.filter(p => p.isColleague)
  assert.equal(colleagues.length, 1)
  assert.equal(colleagues[0].prop, 'badge')
})

test('环节 1 逐捆清点与核对总数一致', () => {
  assert.equal(expectedTotal(), 35)
  assert.equal(countedTotal([]), 0)
  assert.equal(countedTotal(['p1', 'p2']), 20)
  assert.equal(countedTotal(COUNT_PACKETS.map(p => p.id)), 35)
  assert.equal(isCountConfirmed(35), true)
  assert.equal(isCountConfirmed(30), false)
})

test('签字校验支持手写滑动与一键落款，收工汇总反映失误与奖励', () => {
  assert.equal(isSignatureReady([], false), false)
  assert.equal(isSignatureReady([[[0, 0], [5, 0]]], false), false)
  assert.equal(isSignatureReady([[[0, 0], [30, 0]]], false), true)
  assert.equal(isSignatureReady([], true), true)

  const perfect0 = buildStepSummary(0, 0)
  const imperfect0 = buildStepSummary(0, 2)
  assert.equal(perfect0.perfect, true)
  assert.ok(perfect0.bonus > 0)
  assert.equal(imperfect0.perfect, false)
  assert.equal(imperfect0.bonus, 0)

  const perfect1 = buildStepSummary(1, 0)
  assert.equal(perfect1.perfect, true)
  assert.ok(perfect1.bonus > 0)
})
