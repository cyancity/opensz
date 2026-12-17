import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeMod, layoutIssue } from '../../sz3/life/economy.js'
import { MODULES, SLOTS, STYLES } from './plotData.js'
import {
  approvedLayout, chosenLayout, compareProposal, describe, placeDraft,
  proposalFile, proposalLayout, readProposal, sameLayout, styleDraft,
} from './proposal.js'

const item = (type, style = 'cedar', rotation = 0) => ({ type, style, rotation })
const home = item('home'), parking = item('parking'), garden = item('garden', 'jade', 2)
const studio = item('studio', 'sand', 1), villa = item('villa', 'jade')
const owner = (layout = {}) => ({
  xp: 680, owned: Object.fromEntries(MODULES.map(m => [m.id, 1])), layout, money: 78,
})
const raw = layout => JSON.stringify({ format: 'sz3-roof', version: 1, layout })

test('existing v1 exports round-trip every module, palette, direction and empty slot', () => {
  for (const { id } of MODULES) for (const { id: style } of STYLES) for (let n = 0; n < 4; n++) {
    const A = item(id, style, n)
    const parsed = readProposal(encodeMod({ A, B: null }))
    assert.deepEqual(parsed, { A })
    assert.ok(describe(A).endsWith('朝' + '南东北西'[n]))
  }
  assert.deepEqual(readProposal(raw({ C: null, D: null })), {})
})

test('rejects wrong versions, extra properties, nested paths, conflicting keys and malformed input', () => {
  const encoded = raw({ A: home })
  const invalid = [
    'not a file', '', null, '{}', '[]', raw([]), raw({ E: garden }), raw({ A: false }),
    encoded.replace('"version":1', '"version":2'),
    encoded.replace('"layout"', '"unknown":"abc","layout"'),
    encoded.replace('"layout"', '"layout":{},"layout"'),
    encoded.replace('"A"', '"A":null,"\\u0041"'),
    encoded.replace('"type"', '"type":"bad","type"'),
    encoded.replace('"layout"', '"__proto__":{},"layout"'),
    raw({ A: { ...garden, owner: 'test' } }), raw({ B: { ...parking, url: './model.glb' } }),
    raw({ D: item('city-hatch') }), raw({ B: item('__proto__') }), raw({ B: item('garden', 'pink') }),
    ...[-1, 4, 1.5, '3', null, true].map(r => raw({ C: item('garden', 'sand', r) })),
  ]
  for (const text of invalid) assert.throws(() => readProposal(text))
  assert.throws(() => readProposal('{"message":"private sample"'), error => !error.message.includes('private sample'))
})

test('8 KiB is a byte limit for pasted and file content, not a UTF-16 limit', () => {
  const ok = raw({})
  assert.deepEqual(readProposal(ok.padEnd(8192)), {})
  assert.throws(() => readProposal(ok.padEnd(8193)), /8 KB/)
  const padded = raw({ A: item('花'.repeat(2800)) })
  assert.ok(padded.length < 8192)
  assert.throws(() => readProposal(padded), /8 KB/)
})

test('manual file input uses the same validator and refuses large files before allocating text', async () => {
  let reads = 0
  const file = { size: 8193, text() { reads++; return raw({ A: garden }) } }
  await assert.rejects(proposalFile(file), /8 KB/)
  assert.equal(reads, 0)
  await assert.rejects(proposalFile({ size: 16, text() { throw Error('untrusted details') } }), /读取失败/)
  await assert.rejects(proposalFile(new Blob([raw({ C: { ...parking, vehicle: 3 } })])), /C 区/)
  const value = await proposalFile(new Blob([encodeMod({ A: home, C: parking })]))
  assert.deepEqual(value, { A: home, C: parking })
})

test('structural rejection names both plots for duplicate buildings and simultaneous residences', () => {
  assert.throws(() => readProposal(raw({ A: home, C: villa })), /A、C 区.*住宅/)
  assert.throws(() => readProposal(raw({ B: garden, D: garden })), /B、D 区.*水景庭院/)
  assert.throws(() => readProposal(raw({ A: parking, B: { ...parking, rotation: 1 } })), /A、B 区/)
})

test('draft editing is reversible without touching friend, wallet, car or original layout', () => {
  const source = Object.freeze({ A: Object.freeze(garden), B: Object.freeze(parking) })
  const moved = placeDraft(source, 'B', 'garden')
  assert.deepEqual(moved, { A: parking, B: garden })
  const rotated = styleDraft(moved, 'B', { rotation: 3, style: 'sand' })
  const next = placeDraft(placeDraft(rotated, 'D', 'parking'), 'C', 'home')
  assert.deepEqual(next, { B: item('garden', 'sand', 3), C: home, D: parking })
  assert.deepEqual(placeDraft(next, 'D', null), { B: item('garden', 'sand', 3), C: home })
  assert.throws(() => placeDraft(next, 'A', 'villa'), /A、C/)
  assert.throws(() => styleDraft(next, 'A', { rotation: 1 }), /选择/)
  assert.throws(() => placeDraft(next, 'A', 'city-hatch'))
  assert.throws(() => styleDraft(next, 'C', { rotation: 4 }))
  assert.deepEqual(source, { A: garden, B: parking })
  assert.deepEqual(moved, { A: parking, B: garden })
  assert.deepEqual(readProposal(encodeMod(next)), next)
})

test('linked move, swap, and cycles are atomic, independent edits remain separately selectable', () => {
  const s = owner({ A: garden, B: parking, C: studio, D: home })
  const draft = { A: parking, B: studio, C: garden, D: villa }
  const plan = compareProposal(s, draft)
  assert.deepEqual(plan.changes.map(g => g.key), ['ABC', 'D'])
  assert.deepEqual(approvedLayout(s, plan, ['ABC']), { ...draft, D: home })
  assert.deepEqual(approvedLayout(s, plan, ['D']), { ...s.layout, D: villa })
  assert.deepEqual(chosenLayout(plan, []), s.layout)
  assert.throws(() => approvedLayout(s, plan, ['A']), /重新比较/)
  assert.throws(() => approvedLayout(s, plan, []), /请选择/)
  assert.throws(() => approvedLayout(s, { ...plan, draft: { A: home, C: villa } }, ['A']), /住宅/)
  const swap = compareProposal(s, { ...s.layout, A: parking, B: garden })
  assert.deepEqual(swap.changes[0].ids, ['A', 'B'])
  const move = compareProposal(owner({ A: parking }), { C: parking })
  assert.deepEqual(move.changes[0].ids, ['A', 'C'])
})

test('same suggestion can be fully applied or partly blocked, without buying or losing a residence', () => {
  const a = owner({ A: home, B: garden })
  const b = { ...a, xp: 155, owned: { home: 1, garden: 1 } }
  const draft = { D: villa, B: item('garden', 'sand'), C: parking }
  const p = compareProposal(a, draft)
  assert.deepEqual(approvedLayout(a, p, ['AD', 'B', 'C']), draft)
  const q = compareProposal(b, draft)
  assert.deepEqual(q.changes.map(g => g.blocked), [['D'], [], ['C']])
  assert.match(q.changes[0].issue, /D 区.*露台叠墅/)
  assert.throws(() => approvedLayout(b, q, ['AD']), /露台叠墅/)
  assert.throws(() => approvedLayout(b, q, ['A']), /重新比较/)
  assert.deepEqual(approvedLayout(b, q, ['B']), { A: home, B: draft.B })
  assert.throws(() => approvedLayout(b, p, ['AD']), /重新比较/)
  assert.throws(() => approvedLayout(owner({}), p, ['D']), /重新比较/)
  assert.throws(() => approvedLayout({ ...b, xp: 0 }, q, ['B']), /重新比较/)
})

test('every subset of change groups for a representative layout matrix is legal and preserves unselected plots', () => {
  const layouts = [
    {}, { A: home }, { B: studio, C: parking }, { A: garden, D: home },
    { A: studio, B: villa, C: parking, D: garden }, { A: parking, B: studio, C: garden, D: home },
    { A: garden, B: home, C: studio, D: parking },
    { A: item('garden'), B: item('home','jade',3), C: item('studio'), D: item('parking','sand') },
  ]
  for (const layout of layouts) for (const draft of layouts) {
    const s = owner(layout)
    const plan = compareProposal(s, draft)
    for (let mask = 0; mask < (1 << plan.changes.length); mask++) {
      const selected = plan.changes.filter((_, i) => mask & (1 << i)).map(c => c.key)
      const result = chosenLayout(plan, selected)
      assert.equal(layoutIssue(s, result), '')
      for (const { id } of SLOTS) assert.deepEqual(result[id], selected.join('').includes(id) ? draft[id] : layout[id])
      if (selected.length) assert.deepEqual(approvedLayout(s, plan, selected), result)
      if (selected.length === plan.changes.length) assert.ok(sameLayout(result, proposalLayout(draft)))
    }
  }
})
