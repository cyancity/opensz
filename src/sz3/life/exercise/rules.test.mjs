import test from 'node:test'
import assert from 'node:assert/strict'
import { channels, exercises, hasExercise, resume, shipment, tolerance, validValues } from './rules.js'
import { CONTRACTS, contractById } from '../contracts.js'
import { transact } from '../economy.js'
import { base, NOW } from '../economy.fixtures.mjs'

const exact = Object.fromEntries(channels.map(c => [c.key, c.target - c.base]))
const solutions = {
  'stock:1': { ...resume(exercises['stock:1'].fields, 'new'), 3: 1, 14: 1 },
  'photo:1': { angle: -40, expo: 52 },
  'catalog:2': exact,
  'expo:1': { 0: 1, 1: 2, 2: 2, 3: 1 },
  'software:1': { reduction: 20, due: 115 },
  'retainer:2': { sets: 8, each: 3 },
}

test('校色可精确匹配，旧上限仍不合格，保留四舍五入后的 6 / 7 分界', () => {
  const { fields, review } = exercises['catalog:2']
  assert.equal(tolerance, 6)
  assert.deepEqual(exact, { r: -54, g: 20, b: 94 })
  assert.equal(validValues(fields, exact), true)
  assert.equal(review(exact).diff, 0)
  assert.deepEqual(review(exact).samples.map(s => s.value), [96, 148, 186])
  for (const { key, base } of channels) {
    assert.ok(base + fields[key].min >= 0 && base + fields[key].max <= 255)
  }
  for (const [b, diff, pass] of [[60, 8, false], [65, 7, false], [66, 6, true], [94, 0, true]]) {
    const r = review({ ...exact, b })
    assert.equal(r.diff, diff)
    assert.equal(r.pass, pass)
    assert.equal(r.samples[2].delta, 94 - b)
  }
})

test('左右侧光和曝光上下限均包含端点，单项越界不通过', () => {
  const { review } = exercises['photo:1']
  for (const angle of [-61, -60, -28, -27, 0, 27, 28, 60, 61]) {
    for (const expo of [34, 35, 68, 69]) {
      const pass = [28, 60].includes(Math.abs(angle)) && [35, 68].includes(expo)
      assert.equal(review({ angle, expo }).pass, pass)
    }
  }
})

test('入库必须选中两盒漏液品，误标、漏选、全选、只凑对数量都不通过', () => {
  const { review } = exercises['stock:1']
  const good = solutions['stock:1']
  assert.equal(shipment.total, 20)
  assert.equal(review(good).count, 18)
  for (const v of [{ 3: 0 }, { 14: 0 }, { 5: 1 }, { 14: 0, 5: 1 }]) {
    assert.equal(review({ ...good, ...v }).pass, false)
  }
  assert.equal(review(Object.fromEntries(Object.keys(good).map(i => [i, 1]))).pass, false)
})

test('分流不能只凑人数，核销不能只猜应收，交图不能只凑总数', () => {
  assert.equal(exercises['expo:1'].review({ 0: 2, 1: 1, 2: 2, 3: 1 }).pass, false)
  assert.equal(exercises['software:1'].review({ reduction: 10, due: 115 }).pass, false)
  assert.equal(exercises['retainer:2'].review({ sets: 6, each: 4 }).pass, false)
})

test('只接入六个现有步骤，原选择题仍由外层处理', () => {
  const keys = CONTRACTS.flatMap(c => c.steps.flatMap((_, i) =>
    hasExercise(c.id, i) ? [c.id + ':' + i] : []))
  assert.deepEqual(keys.sort(), Object.keys(solutions).sort())
  assert.deepEqual(Object.keys(exercises).sort(), keys)
})

for (const [key, solution] of Object.entries(solutions)) {
  const { fields, review } = exercises[key]
  test(key + ' 不能默认提交或只动一处，合法输入可达，草稿不串单', () => {
    const start = resume(fields, 'A')
    assert.ok(validValues(fields, start))
    assert.equal(review(start).pass, false)
    for (const [name, field] of Object.entries(fields)) {
      const values = field.options || Array.from({ length: field.max - field.min + 1 }, (_, i) => field.min + i)
      for (const v of values) assert.equal(review({ ...start, [name]: v }).pass, false)
    }
    assert.ok(validValues(fields, solution))
    assert.ok(review(solution).pass)
    const first = Object.keys(fields).find(name => solution[name] !== start[name])
    const partial = { ...start, [first]: solution[first] }
    assert.deepEqual(resume(fields, 'A', { attempt: 'A', values: partial }), partial)
    const draft = { attempt: 'A', values: solution }
    assert.deepEqual(resume(fields, 'A', JSON.parse(JSON.stringify(draft))), solution)
    assert.deepEqual(resume(fields, 'B', draft), start)
    for (const values of [null, {}, [], { ...solution, [Object.keys(fields)[0]]: 999 }]) {
      assert.deepEqual(resume(fields, 'A', { attempt: 'A', values }), start)
    }
  })

  test(key + ' 接入真实委托，现场、工时、拒绝重复和一次结算保持不变', () => {
    const [id, index] = key.split(':')
    const c = contractById(id)
    let state = base({ xp: 4000, licensed: true, owned: { studio: 1 },
      layout: { A: { type: 'studio', rotation: 0, style: 'cedar' } } })
    const before = state
    let now = NOW
    function apply(action, pos) {
      const result = transact(state, action, now, pos)
      assert.ok(result.ok, result.message)
      state = { ...state, ...result.patch }
    }
    apply({ type: 'accept', id }, [0, 0])
    for (const [i, step] of c.steps.entries()) {
      const answer = { type: 'answer', id, index: i, choice: step.correct }
      if (i === Number(index)) {
        assert.ok(review(solution).pass)
        assert.equal(transact(state, answer, now, [step.pos[0] + 10, step.pos[1]]).ok, false)
        const expected = { stock: '18 盒', photo: '同一背景下的侧光特写', catalog: '校准色卡，复打小样',
          expo: '分成预约与登记两列', software: '¥115', retainer: '24' }
        assert.equal(step.choices[step.correct], expected[id])
      }
      apply(answer, step.pos)
      assert.equal(state.task.until, now + step.seconds * 1000)
      assert.equal(transact(state, answer, now, step.pos).ok, false)
      now = state.task.until
      const finish = { type: 'finishStep' }
      assert.equal(transact(state, finish, now - 1, step.pos).ok, false)
      apply(finish, step.pos)
      assert.equal(transact(state, finish, now, step.pos).ok, false)
    }
    assert.equal(state.closed, before.closed + 1)
    assert.equal(state.money, before.money + c.gross - c.cost)
    assert.equal(state.xp, before.xp + c.xp)
    assert.equal(state.stamina, before.stamina - c.energy)
  })
}
