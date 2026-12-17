import test from 'node:test'
import assert from 'node:assert/strict'
import { assessOffense, isRestricted, mergeLaw, restoreLaw, strictHours } from './law.js'

const start = 1_800_000_000_000
const minute = 60_000
const day = 1440 * minute
const player = { day: 1, minute: 600, money: 200 }
const reload = (law, now) => restoreLaw(JSON.parse(JSON.stringify({ law })), now)

test('游戏工作日按七天循环，08:00 纳入，19:00 排除', () => {
  for (const d of [1, 5, 8, 12, 15]) {
    for (const [m, expected] of [[479.99,false], [480,true], [1139.99,true], [1140,false]]) {
      assert.equal(strictHours({ day: d, minute: m }), expected)
    }
  }
  for (const d of [0, 6, 7, 13, 14, -1, 1.5, undefined]) {
    assert.equal(strictHours({ day: d, minute: 600 }), false)
  }
})

test('周六 10:00 闯红灯等只提醒，已有记录及递减起点不变', () => {
  const law = assessOffense(player, 'pedestrian', {}, start).law
  const saturday = { ...player, day: 6, law }
  for (const kind of ['red', 'wrongWay', 'speeding', 'facility', 'drift', 'repeatedCrash']) {
    const hint = assessOffense(saturday, kind, {}, start + minute)
    assert.match(hint.message, /仅提醒/)
    assert.equal(hint.law, undefined)
    assert.equal(hint.fine, undefined)
    const first = assessOffense({ ...player, law }, kind, {}, start + minute)
    assert.equal(first.fine, 0)
    assert.match(first.message, /警告/)
    assert.equal(first.law.ordinaryCount, 1)
    assert.equal(first.law.count, 1)
  }
  assert.equal(law.count, 1)
  assert.equal(law.decayFrom, start)
  assert.equal(assessOffense(player, 'constructor'), null)
})

test('工作日 10:00 撞人逐级处罚，刷新后到期前 1 毫秒仍锁定，期满即放行', () => {
  let law = restoreLaw(null, start)
  let now = start
  for (const [index, duration] of [0, 0, 5, 15, 30, 60, 60].entries()) {
    const result = assessOffense({ ...player, law }, 'pedestrian', {}, now)
    assert.equal(result.law.count, index + 1)
    assert.equal(result.fine, index === 1 ? 50 : 0)
    if (index === 0) assert.match(result.message, /警告/)
    if (index === 1) assert.match(result.message, /罚款/)
    assert.equal(result.law.history[0].lockMinutes, duration)
    law = reload(result.law, now)
    if (duration) {
      assert.match(result.message, new RegExp('暂停驾驶 ' + duration + ' 分钟'))
      assert.doesNotMatch(result.message, /移动|步行/)
      const end = now + duration * minute
      assert.equal(law.reason, 'pedestrian')
      assert.equal(law.lockedUntil, end)
      assert.equal(isRestricted({ law: reload(law, end - 1) }, end - 1), true)
      assert.equal(isRestricted({ law }, end), false)
      assert.equal(reload(law, end).reason, null)
      now = end
    } else assert.equal(isRestricted({ law }, now), false)
    now++
  }
})

test('第二次罚款按余额一成取整，最低 50、最高 200，余额不足只扣现有金额', () => {
  const law = assessOffense(player, 'red', {}, start).law
  for (const [money, fine] of [[0,0],[12,12],[49,49],[50,50],[499,50],[755,76],[2000,200],[4000,200]]) {
    const result = assessOffense({ ...player, money, law }, 'facility', {}, start + 1)
    assert.equal(result.fine, fine)
    assert.equal(result.law.history[0].fine, fine)
  }
})

test('周末深夜撞人仍记一次，逃逸单次加重两级', () => {
  const night = { ...player, day: 7, minute: 1439 }
  const first = assessOffense(night, 'pedestrian', {}, start)
  assert.equal(first.law.count, 1)
  const second = assessOffense({ ...night, law: first.law }, 'flee', {}, start + 1)
  assert.equal(second.law.count, 3)
  assert.equal(second.law.lockedUntil, start + 1 + 5 * minute)
  assert.equal(second.law.history.length, 2)
  assert.match(second.message, /加重/)
  assert.equal(assessOffense(night, 'flee', {}, start).fine, 50)
})

test('按真实 24 小时逐级递减，刷新保留余量，新事件重置起点', () => {
  let law = restoreLaw(null, start)
  for (let i = 0; i < 4; i++) law = assessOffense({ ...player, law }, 'pedestrian', {}, start).law
  assert.equal(reload(law, start + day - 1).count, 4)
  const after = reload(law, start + day + minute)
  assert.equal(after.count, 3)
  assert.equal(reload(after, start + 2 * day).count, 2)
  assert.equal(reload(after, start + 10 * day).count, 0)
  const now = start + 3 * day + minute
  const result = assessOffense({ ...player, law }, 'pedestrian', {}, now)
  assert.equal(result.fine, 50)
  assert.equal(reload(result.law, now + day - 1).count, 2)
  assert.equal(reload(result.law, now + day).count, 1)
})

test('旧档、损坏字段安全恢复，历史只留最近 40 条和白名单数据', () => {
  const empty = restoreLaw({}, start)
  assert.equal(isRestricted({}, start), false)
  assert.deepEqual(restoreLaw({ law: { count: -2, lockedUntil: 'abc', history: [null, {}] } }, start), empty)
  let law = empty
  const details = { speedKmh: 89.8, limitKmh: 60 }
  details.vehicle = details
  for (let i = 0; i < 45; i++) {
    law = assessOffense({ ...player, law }, 'speeding', details, start + i * 61 * minute).law
  }
  assert.equal(law.history.length, 40)
  assert.equal(law.history[0].speedKmh, 90)
  assert.equal(law.history[0].limitKmh, 60)
  assert.equal(law.history.at(-1).count, 6)
  assert.equal('vehicle' in law.history[0], false)
  const saved = { ...law, history: [...law.history, ...law.history] }
  assert.deepEqual(reload(saved, law.ordinaryDecayFrom), law)
})

test('普通违规第二次起持续罚款，超过历史上限也不影响首次撞人', () => {
  let law
  for (let i = 0; i < 45; i++) {
    const result = assessOffense({ ...player, law }, i % 2 ? 'red' : 'speeding', {}, start + i)
    law = reload(result.law, start + i)
    assert.equal(result.fine, i ? 50 : 0)
    assert.equal(law.count, 0)
    assert.equal(law.ordinaryCount, i + 1)
    assert.equal(law.history[0].lockMinutes, 0)
    assert.equal(law.lockedUntil, 0)
    assert.equal(law.reason, null)
  }
  const first = assessOffense({ ...player, law }, 'pedestrian', {}, start + minute)
  assert.match(first.message, /警告/)
  assert.equal(first.law.count, 1)
  assert.equal(first.fine, 0)
  assert.equal(first.law.lockedUntil, 0)
})

test('两类事件独立递减，普通罚款既不提前结束也不延长暂停驾驶', () => {
  let law
  for (let i = 0; i < 3; i++) law = assessOffense({ ...player, law }, 'pedestrian', {}, start).law
  for (let i = 1; i <= 2; i++) {
    const result = assessOffense({ ...player, law }, 'wrongWay', {}, start + i * minute)
    assert.equal(result.fine, i === 1 ? 0 : 50)
    law = reload(result.law, start + i * minute)
    assert.equal(law.lockedUntil, start + 5 * minute)
    assert.equal(law.reason, 'pedestrian')
  }
  const after = reload(law, start + day + minute)
  assert.deepEqual([after.count, after.ordinaryCount, after.lockedUntil], [2, 2, 0])
  const next = reload(after, start + 2 * day)
  assert.deepEqual([next.count, next.ordinaryCount], [1, 1])
  assert.equal(next.ordinaryDecayFrom, start + day + 2 * minute)
  assert.equal(reload(next, start + 2 * day + 2 * minute).ordinaryCount, 0)
})

test('树木任何时段都只提醒，步行区非执法时段不进入处罚历史', () => {
  const law = assessOffense(player, 'red', {}, start).law
  for (const d of [1, 6]) {
    const reminders = [['tree'], ['facility', {kind:'tree'}], ['sidewalk',{blocked:true}]]
    if (d === 6) reminders.push(['sidewalk'])
    for (const [kind, details] of reminders) {
      const hint = assessOffense({ ...player, day: d, law }, kind, details, start + minute)
      assert.match(hint.message, /仅提醒/)
      assert.equal(hint.law, undefined)
      assert.equal(hint.fine, undefined)
    }
  }
  assert.equal(law.history.length, 1)
  assert.equal(law.ordinaryDecayFrom, start)
})

test('步行区只在工作日执法时段按次扣至多 20，零余额不扣不欠，普通和撞人阶梯保持独立', () => {
  const first = assessOffense(player,'pedestrian',{},start)
  const law = assessOffense({...player,law:first.law},'red',{},start+1).law
  for (const [d,m,enforce] of [[1,479.99,false],[1,480,true],[5,1139.99,true],[5,1140,false],[6,600,false],[7,600,false],[8,600,true]]) {
    for (const money of [0,3,19,20,50,10000]) {
      const state = { ...player,day:d,minute:m,law,money }
      const result = assessOffense(state,'sidewalk',{speedKmh:9,limitKmh:0},start+5)
      if (!enforce) {
        assert.equal(result.reminder,'sidewalk')
        assert.equal(result.law,undefined)
        assert.equal(result.fine,undefined)
        continue
      }
      const next = result.law, entry = next.history[0]
      assert.equal(result.fine,Math.min(money,20))
      assert.equal(entry.fine,result.fine)
      assert.equal(entry.limitKmh,undefined)
      assert.equal(entry.speedKmh,9)
      assert.equal(entry.lockMinutes,0)
      assert.equal(entry.deducted,money?1:0)
      assert.equal(next.license.points,money?11:12)
      assert.equal(next.license.recoverFrom,money?start+5:0)
      assert.equal(next.count,1)
      assert.equal(next.ordinaryCount,1)
      assert.equal(next.decayFrom,start)
      assert.equal(next.ordinaryDecayFrom,start+1)
      assert.equal(isRestricted({ law:next },start+5),false)
      assert.deepEqual(reload(next,start+6),next)
      assert.match(result.message,money?/罚款/:/未扣款/)
      assert.match(result.message,/避让行人/)
    }
  }
})

test('反复独立驶入步行区到零分不禁驾，旧档只恢复历史，后续闯灯或撞人仍从警告开始', () => {
  let law = reload(legacy(['sidewalk','sidewalk']),start+10)
  assert.equal(law.history[0].fine,50)
  assert.equal(law.license.points,12)
  for (let i=0;i<15;i++) {
    const next = assessOffense({...player,law},'sidewalk',{},start+(i+1)*minute)
    assert.equal(next.fine,20)
    law=reload(next.law,start+(i+1)*minute)
    assert.equal(law.count+law.ordinaryCount+law.lockedUntil,0)
    assert.equal(law.reason,null)
  }
  assert.equal(law.license.points,0)
  for (const kind of ['red','pedestrian']) {
    const first = assessOffense({...player,law},kind,{},start+20*minute)
    assert.match(first.message,/警告/)
    assert.equal(first.fine,0)
    assert.equal(first.law.lockedUntil,0)
  }
})

function legacy(kinds, reason = kinds.at(-1)) {
  const history = kinds.map((kind, i) => ({
    kind, count: i + 1, at: start + i, fine: i === 1 ? 50 : 0,
  })).reverse()
  return { count: kinds.length, decayFrom: history[0].at, history, reason, lockedUntil: start + 5 * minute }
}

test('旧档的步行区、设施、普通和未知原因立即解限，跨页重放不恢复旧限制', () => {
  const now = start + 100
  for (const reason of ['sidewalk', 'facility', 'red', 'tree', 'unknown', null]) {
    const law = legacy(['red', 'speeding', reason])
    assert.equal(isRestricted({ law }, now), false)
    const clean = reload(law, now)
    assert.deepEqual([clean.lockedUntil, clean.reason, clean.count], [0, null, 0])
    assert.equal(clean.history.find(e => e.kind === 'speeding').fine, 50)
    assert.ok(clean.history.every(e => !e.lockMinutes))
    assert.deepEqual(mergeLaw(law, null, now), clean)
    assert.equal(mergeLaw(clean, { law }, now), clean)
    const first = assessOffense({ ...player, law }, 'pedestrian', {}, now)
    assert.match(first.message, /警告/)
    assert.equal(isRestricted({ law: first.law }, now), false)
  }
  const unknown = { count: 20, decayFrom: now, reason: 'other', lockedUntil: now + minute }
  assert.equal(assessOffense({ ...player, law: unknown }, 'pedestrian', {}, now).law.count, 1)
})

test('旧档按两类历史重放，剔除混合计数误判，保留有效逃逸期限和罚金', () => {
  const now = start + 100
  const mixed = legacy(['sidewalk', 'red', 'pedestrian'])
  assert.equal(isRestricted({ law: mixed }, now), false)
  const clean = reload(mixed, now)
  assert.deepEqual([clean.count, clean.ordinaryCount, clean.lockedUntil], [1, 1, 0])
  assert.deepEqual([clean.decayFrom, clean.ordinaryDecayFrom], [start + 2, start + 1])
  assert.equal(clean.history[0].lockMinutes, 0)
  assert.equal(clean.history[1].fine, 50)
  assert.equal(assessOffense({ ...player, law: clean }, 'pedestrian', {}, now).fine, 50)
  const valid = legacy(['pedestrian', 'red', 'flee'])
  const law = reload(valid, now)
  assert.deepEqual([law.count, law.ordinaryCount, law.reason], [3, 1, 'flee'])
  assert.equal(law.lockedUntil, valid.lockedUntil)
  assert.deepEqual(mergeLaw(mixed, { law: valid }, now), law)
  assert.deepEqual(reload(law, now), law)
  assert.equal(isRestricted({ law }, valid.lockedUntil), false)
  assert.equal(reload(valid, start + day + 2).count, 2)
})

test('旧档重放也按两次撞人之间经过的真实天数降级，后续普通历史不会挤掉新档撞人次数', () => {
  const old = legacy(['pedestrian', 'red', 'pedestrian'])
  old.history[0].at += day
  old.history[1].at += day
  const now = start + day + 100
  let law = reload(old, now)
  assert.equal(law.count, 1)
  for (let i = 0; i < 41; i++) law = assessOffense({ ...player, law }, 'red', {}, now + i).law
  assert.ok(law.history.every(e => e.kind === 'red'))
  assert.equal(reload(law, now + 50).count, 1)
  assert.equal(assessOffense({ ...player, law }, 'pedestrian', {}, now + 50).fine, 50)
})
