import test from 'node:test'
import assert from 'node:assert/strict'
import { assessOffense, DECAY_MS, isRestricted, mergeLaw, nextDecayAt, restoreLaw } from './law.js'

const start = 1_800_000_000_000
const player = { day: 1, minute: 600, money: 200 }
const record = (law, kind, now = start, patch = {}, details = {}) =>
  assessOffense({ ...player, ...patch, law }, kind, details, now).law
const reload = (law, now = start) => restoreLaw(JSON.parse(JSON.stringify({ law })), now)

test('撞人警告、罚款、停驾按实扣分，刷新不重复，分数见底也不续停', () => {
  let law
  let now = start
  for (const [duration, deducted, points] of [
    [0, 0, 12], [0, 1, 11], [5, 3, 8], [15, 3, 5], [30, 3, 2], [60, 2, 0], [60, 0, 0],
  ]) {
    law = record(law, 'pedestrian', now)
    assert.equal(law.license.points, points)
    assert.equal(law.history[0].deducted, deducted)
    assert.equal(law.history[0].lockMinutes, duration)
    assert.deepEqual(reload(law, now), law)
    now += duration * 60_000
    assert.equal(isRestricted({ law }, now), false)
    now++
  }
  const after = record(law, 'red', now)
  assert.equal(after.license.points, 0)
  assert.equal(after.lockedUntil, 0)
  assert.equal(after.history[0].deducted, 0)
})

test('周末逃逸沿用加重阶梯，每次只记一笔，普通提醒不进档', () => {
  const weekend = { day: 6 }
  const first = record(null, 'flee', start, weekend)
  assert.equal(first.history[0].fine, 50)
  assert.equal(first.license.points, 11)
  const second = record(first, 'flee', start + 1, weekend)
  assert.equal(second.history.length, 2)
  assert.equal(second.history[0].lockMinutes, 15)
  assert.equal(second.license.points, 8)
  assert.equal(record(second, 'red', start + 2, weekend), undefined)
  assert.equal(record(second,'sidewalk',start+2,weekend),undefined)
  const ticket = record(second,'sidewalk',start+2)
  assert.equal(ticket.count,second.count)
  assert.equal(ticket.reason,'flee')
  assert.equal(ticket.lockedUntil,second.lockedUntil)
  assert.equal(ticket.history[0].lockMinutes,0)
  for (const kind of ['tree', 'facility']) {
    assert.equal(record(second, kind, start + 2, {}, { kind: 'tree' }), undefined)
  }
})

test('零余额、警告不重置恢复，普通罚款到零分也不禁驾，截断历史不返分', () => {
  let law = record(null, 'red')
  law = record(law, 'speeding', start, { money: 1 })
  assert.equal(law.history[0].fine, 1)
  assert.equal(law.license.points, 11)
  law = record(law, 'red', start + 10, { money: 0 })
  law = record(law, 'pedestrian', start + 20)
  assert.deepEqual(law.history.slice(0, 2).map(e => e.deducted), [0, 0])
  assert.equal(nextDecayAt(law), start + DECAY_MS)
  assert.equal(reload(law, start + DECAY_MS).license.points, 12)
  for (let i = 1; i <= 50; i++) law = record(law, 'wrongWay', start + 20 + i)
  assert.equal(law.history.length, 40)
  assert.equal(law.license.points, 0)
  assert.equal(law.lockedUntil, 0)
  assert.deepEqual(reload(law, start + 70), law)
})

test('在线合并和离线读档都按真实 24 小时恢复，保留不足一天的时间', () => {
  const law = record(record(null, 'pedestrian'), 'flee', start + 5)
  const from = start + 5
  assert.equal(law.license.points, 9)
  assert.equal(reload(law, from + DECAY_MS - 1).license.points, 9)
  const later = reload(law, from + DECAY_MS + 100)
  assert.deepEqual(later.license, { points: 10, recoverFrom: from + DECAY_MS })
  const merged = mergeLaw(later, { law }, from + 2 * DECAY_MS)
  assert.equal(merged.license.points, 11)
  const full = mergeLaw(merged, null, from + 3 * DECAY_MS)
  assert.deepEqual(full.license, { points: 12, recoverFrom: 0 })
  assert.equal(nextDecayAt(full), Infinity)
  assert.deepEqual(full.history, law.history)
})

test('旧档保留罚金不追扣，损坏的分数安全恢复，明细剔除非白名单数据', () => {
  const details = { speedKmh: 81.5, limitKmh: 60, name: 'private', position: [1, 2], deducted: 99 }
  details.vehicle = details
  const law = record(record(null, 'red'), 'speeding', start, {}, details)
  assert.equal(law.history[0].deducted, 1)
  assert.equal(law.history[0].speedKmh, 82)
  assert.doesNotMatch(JSON.stringify(law), /private|position|vehicle/)
  const legacy = { ...law, license: undefined, history: law.history.map(({ deducted, ...rest }) => rest) }
  const clean = reload(legacy)
  assert.equal(clean.license.points, 12)
  assert.equal(clean.history[0].fine, 50)
  assert.equal(clean.history[0].deducted, undefined)
  for (const points of [-1, 13, 1.5, '5']) {
    const bad = { ...legacy, license: { points, recoverFrom: start, name: 'private' } }
    bad.history[0].name = 'private'
    assert.deepEqual(reload(bad), clean)
  }
})

test('当前 profile 独立落盘，次数归零后定时器仍能恢复最后一分', async t => {
  const data = new Map()
  const accessed = new Set()
  function replace(key, value) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    })
  }
  replace('location', { search: '?profile=test-slot' })
  replace('localStorage', {
    getItem(key) { accessed.add(key); return data.get(key) ?? null },
    setItem(key, value) { accessed.add(key); data.set(key, value) },
  })
  const { saveKey } = await import('../life/profiles.js')
  const { getState, set, saveNow } = await import('../store.js')
  const { recordOffense, scheduleDecay } = await import('./authority.js')
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start })
  set({ ...player, law: restoreLaw(null) })
  for (let i = 0; i < 3; i++) recordOffense('pedestrian')
  const read = () => JSON.parse(data.get(saveKey))
  assert.equal(read().money, 150)
  assert.equal(read().law.license.points, 8)
  assert.deepEqual(read().law.history.map(e => e.deducted), [3, 1, 0])
  const reopened = await import('../store.js?license')
  assert.deepEqual(reopened.getState().law, getState().law)
  for (let day = 1; day <= 4; day++) {
    scheduleDecay(getState().law)
    t.mock.timers.tick(DECAY_MS)
    assert.equal(getState().law.license.points, 8 + day)
    assert.equal(getState().law.count, Math.max(0, 3 - day))
  }
  saveNow()
  assert.equal(read().law.license.points, 12)
  assert.equal(read().money, 150)
  assert.equal(scheduleDecay(getState().law), undefined)
  assert.match(saveKey, /:test-slot$/)
  assert.doesNotMatch(JSON.stringify(read().law), /test-slot/)
  assert.deepEqual([...accessed].filter(k => k.startsWith('opensz-save-')), [saveKey])
})
