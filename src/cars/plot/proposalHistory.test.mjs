import test from 'node:test'
import assert from 'node:assert/strict'
import { initialLife, transact, encodeMod } from '../../sz3/life/economy.js'
import { compareProposal, readProposal } from './proposal.js'
import { createProposalDesk } from './proposalHistory.js'

const parking = { type: 'parking', style: 'sand', rotation: 1 }
const garden = { type: 'garden', style: 'jade', rotation: 3 }
const first = { A: parking, B: garden }, second = { A: garden, B: parking }
const stock = () => ({ ...initialLife(), xp: 660, owned: { garden: 1, parking: 1 }, money: 85000, layout: first, day: 1 })

function fixture({ disk = new Map(), profile = 'local', initial = stock(), denied = false } = {}) {
  const saveKey = 'save:' + profile, undoKey = 'undo:' + profile
  if (!disk.has(saveKey)) disk.set(saveKey, JSON.stringify(initial))
  let s = JSON.parse(disk.get(saveKey))
  const options = { denied, noSpace: false, historyOnly: false, reject: false }
  const storage = () => {
    if (options.denied) throw Error('blocked')
    return {
      getItem: key => disk.get(key) ?? null,
      setItem: (key, value) => {
        if (options.noSpace || (options.historyOnly && key === undoKey)) throw Error('quota')
        disk.set(key, value)
      },
      removeItem: key => disk.delete(key),
    }
  }
  const actions = []
  function act(action) {
    actions.push(action)
    if (options.reject) return false
    const result = transact(s, action, 1234, [0,0])
    if (!result.ok) return false
    s = { ...s, ...result.patch }
    try { storage().setItem(saveKey, JSON.stringify(s)) } catch { s.saveError = true }
    return true
  }
  const getState = () => s
  const desk = createProposalDesk({ getState, act, saveKey, undoKey, storage })
  return { disk, getState, desk, options, actions, saveKey, undoKey, act }
}

test('preview and cancellation do not transact, alter the stored file or leave a draft', () => {
  const { desk, disk, getState, actions } = fixture()
  const before = Array.from(disk)
  const plan = compareProposal(getState(), readProposal(encodeMod(second)))
  assert.deepEqual(plan.changes[0].ids, ['A', 'B'])
  assert.equal(desk.previous(), null)
  assert.deepEqual(Array.from(disk), before)
  assert.deepEqual(actions, [])
})

test('accept writes only one build and a minimal per-profile undo, then real purchase survives undo and reload', () => {
  const { disk, desk, getState, actions, undoKey } = fixture()
  const plan = compareProposal(getState(), second)
  assert.deepEqual(desk.apply(plan, ['AB']), { memoryOnly: false })
  assert.deepEqual(actions, [{ type: 'build', layout: second }])
  assert.deepEqual(JSON.parse(disk.get(undoKey)), { v: 1, before: first, after: second })
  const other = fixture({ disk, profile: 'other' })
  assert.equal(other.desk.previous(), null)
  assert.deepEqual(other.getState().layout, first)
  const resumed = fixture({ disk }), last = resumed.desk.previous()
  assert.equal(resumed.act({ type: 'purchase', id: 'city-hatch' }), true)
  const { layout, ...nonLayout } = resumed.getState()
  assert.deepEqual(layout, second)
  assert.equal(nonLayout.owned['city-hatch'], 1)
  assert.ok(nonLayout.money < stock().money)
  assert.deepEqual(resumed.desk.undo(last), { memoryOnly: false })
  assert.deepEqual(resumed.getState(), { ...nonLayout, layout: first })
  assert.equal(disk.has(undoKey), false)
  assert.equal(fixture({ disk }).desk.previous(), null)
  assert.throws(() => resumed.desk.undo(last), /覆盖/)
})

test('selection is rechecked with fresh ownership and cannot be forced by forging UI state', () => {
  const { desk, actions, getState } = fixture()
  const plan = compareProposal(getState(), { ...second, D: { type: 'studio', style: 'jade', rotation: 2 } })
  plan.changes.find(g => g.key === 'D').issue = ''
  assert.throws(() => desk.apply(plan, ['D']), /摄影工作室/)
  getState().owned.studio = 1
  assert.throws(() => desk.apply(plan, ['AB']), /重新比较/)
  assert.deepEqual(actions, [])
  assert.equal(desk.previous(), null)
})

test('foreign layout, ownership, money, reset or invalid save cannot be overwritten even before storage event', () => {
  for (const other of [ { layout: second }, { owned: { ...stock().owned, studio: 1 } }, { money: 7 }, false, null ]) {
    const { desk, saveKey, actions, disk, getState } = fixture()
    const plan = compareProposal(getState(), second)
    if (other === false) disk.set(saveKey, '{')
    else if (other === null) disk.delete(saveKey)
    else disk.set(saveKey, JSON.stringify({ ...getState(), ...other }))
    const snapshot = Array.from(disk)
    assert.throws(() => desk.apply(plan, ['AB']), /刷新/)
    assert.deepEqual(actions, [])
    assert.deepEqual(Array.from(disk), snapshot)
  }
})

test('changed base and stale undo cannot replay even when latest layout is identical again', () => {
  const { desk, getState, act } = fixture()
  const plan = compareProposal(getState(), second)
  desk.apply(plan, ['AB'])
  assert.throws(() => desk.apply(plan, ['AB']), /重新比较/)
  const last = desk.previous()
  desk.edited(second)
  assert.deepEqual(desk.previous(), last)
  assert.ok(act({ type: 'build', layout: {} }))
  assert.throws(() => desk.undo(last), /覆盖/)
  desk.edited(second)
  assert.ok(act({ type: 'build', layout: second }))
  assert.throws(() => desk.undo(last), /覆盖/)
  assert.equal(desk.previous(), null)
})

test('only the most recent accepted layout can be undone; stale records do not grant any owned assets', () => {
  const { desk, getState, undoKey, disk } = fixture()
  desk.apply(compareProposal(getState(), second), ['AB'])
  const old = desk.previous()
  desk.apply(compareProposal(getState(), {}), ['A', 'B'])
  assert.throws(() => desk.undo(old), /覆盖/)
  const last = desk.previous()
  assert.deepEqual(last.before, second)
  disk.set(undoKey, JSON.stringify({ ...last, before: { C: { ...garden, type: 'villa' } } }))
  assert.throws(() => desk.undo(last), /覆盖/)
  assert.throws(() => desk.undo(desk.previous()), /露台叠墅/)
  assert.deepEqual(getState().layout, {})
  assert.equal(getState().owned.villa, undefined)
  disk.set(undoKey, JSON.stringify({ ...last, before: { E: parking } }))
  assert.equal(desk.previous(), null)
})

test('failed build keeps prior undo, and failure to persist is explicitly session-only', () => {
  for (const key of ['noSpace', 'historyOnly', 'denied']) {
    const { desk, options, getState, undoKey, disk } = fixture()
    options[key] = true
    const applied = desk.apply(compareProposal(getState(), second), ['AB'])
    assert.ok(applied.memoryOnly && desk.memoryOnly)
    assert.deepEqual(getState().layout, second)
    assert.equal(disk.has(undoKey), false)
    const last = desk.previous()
    options.reject = true
    assert.throws(() => desk.undo(last), /未能应用/)
    assert.deepEqual(desk.previous(), last)
    options.reject = false
    desk.undo(last)
    assert.deepEqual(getState().layout, first)
    assert.equal(desk.previous(), null)
  }
})
