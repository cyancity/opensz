import test from 'node:test'
import assert from 'node:assert/strict'
import { contractById } from '../../../life/contracts.js'
import {
  CLOSING_ABSENT,
  CLOSING_ROSTER,
  EXPECTED_ACCOUNT,
  EXPECTED_PIN,
  EXPO_VISITORS,
  HALL_BATCHES,
  absentCount,
  buildFinishPayload,
  checkTempLogin,
  checkVisitorLane,
  computeFlowScore,
  isChoiceCorrect,
  resolveStep,
  syncedGuestTotal,
} from './logic.js'

test('三个环节保留 contracts.js 原题对错判断', () => {
  const expo = contractById('expo')
  assert.equal(expo.steps.length, 3)
  expo.steps.forEach((rawStep, index) => {
    const resolved = resolveStep({ index, step: rawStep })
    assert.equal(resolved.index, index)
    assert.equal(resolved.correct, rawStep.correct)
    assert.equal(isChoiceCorrect(resolved, rawStep.correct), true)
    const wrongIdx = rawStep.correct === 0 ? 1 : 0
    assert.equal(isChoiceCorrect(resolved, wrongIdx), false)
  })
})

test('环节 0：临时账号登录校验与展厅名单同步', () => {
  assert.equal(checkTempLogin('EXPO-019', EXPECTED_PIN).ok, false)
  assert.equal(checkTempLogin(EXPECTED_ACCOUNT, '0000').ok, false)
  assert.equal(checkTempLogin(EXPECTED_ACCOUNT, EXPECTED_PIN).ok, true)

  const allSynced = Object.fromEntries(HALL_BATCHES.map(h => [h.id, true]))
  assert.equal(syncedGuestTotal({}), 0)
  assert.equal(syncedGuestTotal(allSynced), 42)
})

test('环节 1：预约与登记来宾分流与通畅度计算', () => {
  for (const v of EXPO_VISITORS) {
    assert.equal(checkVisitorLane(v, v.lane).ok, true)
    assert.equal(checkVisitorLane(v, v.lane === 1 ? 2 : 1).ok, false)
  }
  assert.equal(computeFlowScore(EXPO_VISITORS.length, 0), 100)
  assert.ok(computeFlowScore(EXPO_VISITORS.length, 2) < 100)
})

test('环节 2：未签到清点正好 3 人且结算信息完整', () => {
  const absentIds = CLOSING_ROSTER.filter(g => !g.arrived).map(g => g.id)
  assert.equal(absentIds.length, CLOSING_ABSENT)
  assert.equal(absentCount(absentIds), CLOSING_ABSENT)
  assert.equal(absentCount(['A-06', 'A-08']), 1)

  const clean = buildFinishPayload(2, 0)
  assert.equal(clean.bonus, 15)
  assert.equal(clean.stepIndex, 2)
  assert.equal(buildFinishPayload(2, 1).bonus, 0)
})
