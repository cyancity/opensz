import assert from 'node:assert/strict'
import test from 'node:test'
import { contractById } from '../../../life/contracts.js'
import {
  CALC_INIT,
  GALLERY_PHOTOS,
  NET_PAY,
  calcStep,
  checkContractClauses,
  evaluateSelection,
  evaluateShot,
  settlementFeedback,
} from './logic.js'

test('环节0：拍摄单条款勾选需全选合规项且避开顾客肖像红线', () => {
  assert.equal(checkContractClauses({}).pass, false)
  assert.equal(checkContractClauses({ goods: true, usage: true, privacy: true }).pass, true)
  const bad = checkContractClauses({ goods: true, usage: true, privacy: true, customer: true })
  assert.equal(bad.pass, false)
  assert.match(bad.hint, /顾客/)
})

test('环节1：布光与样片复用 rules 侧光/曝光规则并验证构图模式', () => {
  // 正面平光不通过
  assert.equal(evaluateShot({ angle: 0, expo: 50, mode: 'side_closeup' }).pass, false)
  // 侧光 + 合理曝光 + 侧光特写通过，且纹理清晰度高于平光
  const good = evaluateShot({ angle: 42, expo: 52, mode: 'side_closeup' })
  const flat = evaluateShot({ angle: 0, expo: 52, mode: 'side_closeup' })
  assert.equal(good.pass, true)
  assert.ok(good.textureScore > flat.textureScore)
  // 错选大面积滤镜不通过
  assert.equal(evaluateShot({ angle: 42, expo: 52, mode: 'heavy_filter' }).pass, false)
})

test('环节2：灯箱精准挑出12张合格图，计算器算出840并核对原题', () => {
  const goodIds = GALLERY_PHOTOS.filter(p => p.ok).map(p => p.id)
  const badPhoto = GALLERY_PHOTOS.find(p => !p.ok)
  assert.equal(goodIds.length, 12)
  assert.equal(evaluateSelection(goodIds).pass, true)
  assert.equal(evaluateSelection([...goodIds.slice(0, 11), badPhoto.id]).pass, false)

  // 用计算器按 12 × 90 - 240 = 840
  let s = CALC_INIT
  for (const k of ['1', '2', '×', '9', '0', '-', '2', '4', '0', '=']) {
    s = calcStep(s, k)
  }
  assert.equal(s.lastResult, NET_PAY)
  assert.equal(Number(s.display), 840)

  const photoContract = contractById('photo')
  const step2 = photoContract.steps[2]
  assert.equal(settlementFeedback(step2.correct, step2.correct, step2.choices).ok, true)
  assert.equal(settlementFeedback(0, step2.correct, step2.choices).ok, false)
})
