import assert from 'node:assert/strict'
import test from 'node:test'
import { levelOf, transact, yuan } from './economy.js'
import { CONTRACTS, contractById, stepDistance, TASK_RANGE } from './contracts.js'
import { SLOTS } from '../../cars/plot/plotData.js'
import { NOW, START_MONEY, base, merge, away } from './economy.fixtures.mjs'

// =====================================================================
// 每份合同的完整流程：错误答案、计时、金额、不能重复
// =====================================================================

for (const c of CONTRACTS) {
  test(`合同 ${c.id}（${c.title}）完整流程、错误答案与结算金额`, () => {
    let s = base({
      xp: 4000, licensed: true,
      owned: { studio: 1 },
      layout: { A: { type: 'studio', rotation: 0, style: 'cedar' } },
    })
    assert.equal(levelOf(s.xp), 8)

    // 接单：扣开工成本，登记任务起点
    const acc = transact(s, { type: 'accept', id: c.id }, NOW, [0, 0])
    assert.equal(acc.ok, true, acc.message)
    assert.ok(acc.message.startsWith('已接单 · 前往'))
    assert.equal(acc.patch.task.id, c.id)
    assert.equal(acc.patch.task.index, 0)
    assert.equal(acc.patch.task.until, 0)
    assert.equal(acc.patch.task.started, NOW)
    s = merge(s, acc.patch)
    assert.equal(s.money, START_MONEY - c.cost)
    assert.equal(s.spent, c.cost)
    assert.equal(s.earned, 0)
    assert.equal(s.closed, 0)
    if (c.cost > 0) {
      assert.deepEqual(s.ledger[0], { label: c.title + ' · 开工成本', amount: -c.cost, day: 1 })
    } else {
      assert.equal(s.ledger.length, 0)
    }

    // 手头已有工作不能再接
    const again = transact(s, { type: 'accept', id: c.id }, NOW, [0, 0])
    assert.equal(again.ok, false)
    assert.equal(again.message, '请先完成手头的工作')

    for (let i = 0; i < c.steps.length; i++) {
      const step = c.steps[i]
      const title = `${c.id} 第 ${i + 1} 步 ${step.title}`

      // 错误答案被拒，环节不推进，可以重来
      const wrongChoice = (step.correct + 1) % step.choices.length
      const bad = transact(s, { type: 'answer', id: c.id, index: i, choice: wrongChoice }, NOW, step.pos)
      assert.equal(bad.ok, false, title)
      assert.equal(bad.message, '再核对一下现场要求，可以重新选择', title)
      assert.equal(s.task.index, i, title)
      assert.equal(s.task.until, 0, title)

      // 环节号或合同号对不上都按已处理处理
      const badIndex = transact(s, { type: 'answer', id: c.id, index: i + 1, choice: step.correct }, NOW, step.pos)
      assert.equal(badIndex.ok, false, title)
      assert.equal(badIndex.message, '本环节已处理', title)
      const badId = transact(s, { type: 'answer', id: 'nope', index: i, choice: step.correct }, NOW, step.pos)
      assert.equal(badId.ok, false, title)
      assert.equal(badId.message, '本环节已处理', title)

      // 没到现场不能处理
      const far = transact(s, { type: 'answer', id: c.id, index: i, choice: step.correct }, NOW, away(step))
      assert.equal(far.ok, false, title)
      assert.equal(far.message, '先到现场再处理', title)

      // 正确答案：进入处理中，并给出倒计时
      const good = transact(s, { type: 'answer', id: c.id, index: i, choice: step.correct }, NOW, step.pos)
      assert.equal(good.ok, true, title)
      assert.equal(good.patch.task.until, NOW + step.seconds * 1000, title)
      assert.equal(good.patch.task.index, i, title)
      s = merge(s, good.patch)

      // 同一环节不能重复提交
      const dup = transact(s, { type: 'answer', id: c.id, index: i, choice: step.correct }, NOW, step.pos)
      assert.equal(dup.ok, false, title)
      assert.equal(dup.message, '本环节已处理', title)

      // 计时未到不能结算
      const early = transact(s, { type: 'finishStep' }, NOW, step.pos)
      assert.equal(early.ok, false, title)
      assert.equal(early.message, '尚未完成', title)

      // 离开现场结算失败，但清掉处理中状态，允许返回后重来
      const left = transact(s, { type: 'finishStep' }, s.task.until, away(step))
      assert.equal(left.ok, true, title)
      assert.equal(left.message, '已离开现场，请返回后重试', title)
      assert.equal(left.patch.task.until, 0, title)
      assert.equal(left.patch.task.index, i, title)
      s = merge(s, left.patch)

      // 重新作答并完成本环节
      const again2 = transact(s, { type: 'answer', id: c.id, index: i, choice: step.correct }, NOW, step.pos)
      assert.equal(again2.ok, true, title)
      s = merge(s, again2.patch)
      const fin = transact(s, { type: 'finishStep' }, s.task.until, step.pos)
      assert.equal(fin.ok, true, title)
      if (i + 1 < c.steps.length) {
        assert.equal(fin.patch.task.index, i + 1, title)
        assert.equal(fin.patch.task.until, 0, title)
        assert.ok(fin.message.startsWith('下一步 · '), title)
        assert.equal(s.closed, 0, title)
      } else {
        assert.equal(fin.patch.task, null, title)
        assert.equal(fin.message, `${c.title} · 净赚 ${yuan(c.gross - c.cost)} · +${c.xp} XP`, title)
      }
      s = merge(s, fin.patch)
    }

    // 结算：尾款到账、成本已扣、经验与完成计数增加
    assert.equal(s.money, START_MONEY - c.cost + c.gross)
    assert.equal(s.earned, c.gross)
    assert.equal(s.spent, c.cost)
    assert.equal(s.xp, 4000 + c.xp)
    assert.equal(s.closed, 1)
    assert.equal(s.stamina, 100 - c.energy)
    assert.equal(s.mood, 66)
    assert.equal(s.task, null)
    assert.equal(s.receipt.id, c.id)
    assert.ok(Number.isFinite(s.receipt.at))
    assert.deepEqual(s.ledger[0], { label: c.title + ' · 验收回款', amount: c.gross, day: 1 })
    assert.equal(s.ledger.length, c.cost > 0 ? 2 : 1)

    // 已完成的合同不能再结算一次
    const twice = transact(s, { type: 'finishStep' }, s.receipt.at, [0, 0])
    assert.equal(twice.ok, false)
    assert.equal(twice.message, '尚未完成')

    // 完成一份合同后可以接下一份
    const next = transact(s, { type: 'accept', id: 'welcome' }, NOW + 1000, [0, 0])
    assert.equal(next.ok, true, next.message)
  })
}

test('合同金额表与提示文案逐份核对', () => {
  const expect = {
    welcome: { gross: 84, cost: 0, xp: 40, energy: 8, level: 1 },
    stock: { gross: 108, cost: 0, xp: 45, energy: 12, level: 1 },
    expo: { gross: 152, cost: 0, xp: 55, energy: 15, level: 1 },
    survey: { gross: 236, cost: 12, xp: 70, energy: 17, level: 2 },
    software: { gross: 480, cost: 0, xp: 85, energy: 19, level: 2 },
    photo: { gross: 1080, cost: 240, xp: 105, energy: 18, level: 2 },
    catalog: { gross: 5200, cost: 1120, xp: 175, energy: 26, level: 3 },
    retainer: { gross: 26800, cost: 7900, xp: 290, energy: 36, level: 5 },
  }
  assert.equal(CONTRACTS.length, 8)
  for (const c of CONTRACTS) {
    const e = expect[c.id]
    assert.ok(e, c.id)
    assert.equal(c.gross, e.gross, c.id)
    assert.equal(c.cost, e.cost, c.id)
    assert.equal(c.xp, e.xp, c.id)
    assert.equal(c.energy, e.energy, c.id)
    assert.equal(c.level, e.level, c.id)
    assert.ok(c.steps.length >= 2, c.id)
    for (const step of c.steps) {
      assert.ok(step.choices.length >= 2, c.id)
      assert.ok(step.correct >= 0 && step.correct < step.choices.length, c.id)
      assert.ok(step.seconds > 0, c.id)
      assert.equal(step.pos.length, 2, c.id)
    }
    // 需要工作室的商业单等级不低于 3
    if (c.studio) assert.equal(c.level >= 3, true, c.id)
  }
})

test('接单前置条件：等级、经营登记、工作室、周转金、体力', () => {
  const busy = base({ task: { id: 'welcome', index: 0, started: 0, until: 0 } })
  assert.equal(transact(busy, { type: 'accept', id: 'welcome' }, NOW, [0, 0]).message, '请先完成手头的工作')
  assert.equal(transact(base({ job: { locId: 'job_pingan' } }), { type: 'accept', id: 'welcome' }, NOW, [0, 0]).message, '请先完成手头的工作')
  assert.equal(transact(base({ delivery: { name: 'x', pos: [0, 0] } }), { type: 'accept', id: 'welcome' }, NOW, [0, 0]).message, '请先完成手头的工作')

  assert.equal(transact(base(), { type: 'accept', id: 'nope' }, NOW, [0, 0]).message, '委托不存在')
  assert.equal(transact(base(), { type: 'accept', id: 'retainer' }, NOW, [0, 0]).message, '需要 Lv.5')
  assert.equal(transact(base({ xp: 40 }), { type: 'accept', id: 'photo' }, NOW, [0, 0]).message, '请先完成经营登记')

  const studio = {
    owned: { studio: 1 },
    layout: { A: { type: 'studio', rotation: 0, style: 'cedar' } },
  }
  assert.equal(transact(base({ xp: 660, licensed: true }), { type: 'accept', id: 'catalog' }, NOW, [0, 0]).message, '请先建好摄影工作室')
  assert.equal(transact(base({ xp: 155, licensed: true, ...studio, money: 1119 }), { type: 'accept', id: 'catalog' }, NOW, [0, 0]).message, '周转金不足')
  assert.equal(transact(base({ xp: 155, licensed: true, ...studio, stamina: 25 }), { type: 'accept', id: 'catalog' }, NOW, [0, 0]).message, '先吃饭或休息恢复体力')

  // 周转金刚好够时可以开工
  const tight = base({ xp: 155, licensed: true, ...studio, money: 1120 })
  const okAcc = transact(tight, { type: 'accept', id: 'catalog' }, NOW, [0, 0])
  assert.equal(okAcc.ok, true, okAcc.message)
  assert.equal(merge(tight, okAcc.patch).money, 0)
})

test('取消委托不退回已付成本，处理中不能取消', () => {
  const start = base({ xp: 4000, money: 500 })
  const acc = transact(start, { type: 'accept', id: 'survey' }, NOW, [0, 0])
  assert.equal(acc.ok, true, acc.message)
  let s = merge(start, acc.patch)
  assert.equal(s.money, 488)
  const cancel = transact(s, { type: 'cancel' }, NOW, [0, 0])
  assert.equal(cancel.ok, true)
  assert.equal(cancel.message, '已取消委托，已支付的成本不退回')
  s = merge(s, cancel.patch)
  assert.equal(s.task, null)
  assert.equal(s.money, 488)
  assert.equal(s.spent, 12)

  assert.equal(transact(base(), { type: 'cancel' }, NOW, [0, 0]).message, '当前无法取消')
  const busy = base({ task: { id: 'survey', index: 0, started: NOW, until: NOW + 5000 } })
  assert.equal(transact(busy, { type: 'cancel' }, NOW, [0, 0]).message, '当前无法取消')
})

// =====================================================================
// 距离与任务指向的一致性
// =====================================================================

test('任务指向与现场距离判定使用同一坐标', () => {
  const step = contractById('welcome').steps[0]
  assert.equal(stepDistance(step, step.pos), 0)
  assert.ok(stepDistance(step, away(step)) > TASK_RANGE)
  assert.equal(TASK_RANGE, 1.85)
  for (const c of CONTRACTS) {
    for (const s of c.steps) {
      assert.ok(Number.isFinite(s.pos[0]) && Number.isFinite(s.pos[1]), c.id)
    }
  }
  assert.equal(SLOTS.length, 4)
  assert.deepEqual(SLOTS.map(s => s.id), ['A', 'B', 'C', 'D'])
})
