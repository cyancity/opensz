import test from 'node:test'
import assert from 'node:assert/strict'
import { contractById } from '../../../life/contracts.js'
import {
  SOFTWARE_ORDER,
  STEP2_EVIDENCE,
  calcBonus,
  checkStep1Cart,
  reviewStep1Audit,
  stepMeta,
  validateMockOrder,
  validateStep0Choice,
  validateStep2Ticket,
} from './logic.js'

const software = contractById('software')

test('商户小程序验收 3 个环节与 contracts.js 完整对齐', () => {
  assert.ok(software)
  assert.equal(software.steps.length, 3)
  assert.equal(stepMeta(0).venue, 'park')
  assert.equal(stepMeta(1).venue, 'park')
  assert.equal(stepMeta(2).venue, 'tower')
})

test('环节 0：拒绝借用顾客账号，校验两组独立模拟订单', () => {
  const step0 = software.steps[0]
  assert.equal(validateStep0Choice(0, step0).ok, false)
  assert.equal(validateStep0Choice(step0.correct, step0).ok, true)

  assert.equal(validateMockOrder('A', 'real_cust', 135).ok, false)
  assert.equal(validateMockOrder('A', 'test_01_used', 135).ok, false)
  assert.equal(validateMockOrder('A', 'test_01_new', 85).ok, false)
  assert.equal(validateMockOrder('A', 'test_01_new', 135).ok, true)

  assert.equal(validateMockOrder('B', 'test_01_new', 110).ok, false)
  assert.equal(validateMockOrder('B', 'test_01_used', 50).ok, false)
  assert.equal(validateMockOrder('B', 'test_01_used', 110).ok, true)
})

test('环节 1：手机点单凑满 ¥135，并复用 coupon 练习规则核对 ¥115', () => {
  const step1 = software.steps[1]
  assert.equal(SOFTWARE_ORDER.price, 135)
  assert.equal(checkStep1Cart({ meal: 1, latte: 1 }).ok, false)
  assert.equal(checkStep1Cart({ meal: 1, latte: 1, bread: 1, sleeve: 1 }).ok, false)
  assert.equal(checkStep1Cart({ meal: 1, latte: 1, bread: 1 }).ok, true)

  assert.equal(reviewStep1Audit({ reduction: 10, due: 115 }, step1).pass, false)
  assert.equal(reviewStep1Audit({ reduction: 20, due: 125 }, step1).pass, false)
  assert.equal(reviewStep1Audit({ reduction: 20, due: 105 }, step1).pass, false)
  const ok = reviewStep1Audit({ reduction: 20, due: 115 }, step1)
  assert.equal(ok.pass, true)
  assert.equal(ok.expectedDue, 115)
})

test('环节 2：必须先录屏复现并附齐证据、定级 P0、选择修复后复测才能交付', () => {
  const step2 = software.steps[2]
  const allAttached = Object.fromEntries(STEP2_EVIDENCE.map(e => [e.id, true]))
  const valid = {
    reproduced: true,
    evidenceSaved: true,
    bugTag: 'dup_redeem',
    severity: 'p0',
    attached: allAttached,
    verdict: step2.correct,
  }
  assert.equal(validateStep2Ticket(valid, step2).pass, true)
  assert.equal(validateStep2Ticket({ ...valid, reproduced: false }, step2).pass, false)
  assert.equal(validateStep2Ticket({ ...valid, evidenceSaved: false }, step2).pass, false)
  assert.equal(validateStep2Ticket({ ...valid, bugTag: 'img_slow' }, step2).pass, false)
  assert.equal(validateStep2Ticket({ ...valid, severity: 'p3' }, step2).pass, false)
  assert.equal(validateStep2Ticket({ ...valid, attached: { order_id: true } }, step2).pass, false)
  assert.equal(validateStep2Ticket({ ...valid, verdict: 1 }, step2).pass, false)
  assert.equal(calcBonus(0), 1)
  assert.equal(calcBonus(2), 0)
})
