import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cards, markChoice, suggestion } from './cards.js'
import { cardId } from './choice.js'
import { nearestLocation } from '../../locations.js'
import { nearestDock } from '../../cycling/docks.js'
import { pedestrianGround } from '../../avenue/walkSafety.js'
import { routeClear } from '../../collision/world.js'
import { safeSpot } from '../../collision/move.js'
import { dropAt, pickupPassage } from '../../roadRules/pickup.js'
import { inSceneBounds } from '../../geo/scale.js'

const result = (mine, theirs, host = true) => ({ mode: 'reveal', until: 950, host, mine, theirs })

test('all four approaches are open for pinning, off the traffic and lay-bys, within reach of the actual interaction', () => {
  assert.equal(cards.length, 4)
  for (const card of cards) {
    const { id, pos } = card
    assert.ok(cardId(id))
    assert.ok(inSceneBounds(...pos, 2))
    assert.ok(pedestrianGround(...pos))
    assert.ok(pickupPassage(...pos, .12))
    assert.ok(!dropAt(...pos, .12))
    assert.ok(routeClear(...pos, ...pos, .092))
    assert.deepEqual(safeSpot(...pos), [...pos])
    if (id === 2) assert.ok(nearestDock(...pos)?.id.startsWith('bike-futian-'))
    else assert.equal(nearestLocation(...pos, .1), [null,'cafe',null,'shop_wongtee','job_expo'][id])
  }
})

test('sixteen card pairs produce one mutual suggestion or a shared order of two independent stops', () => {
  const lines = new Set()
  for (const a of cards) for (const b of cards) {
    const host = suggestion(result(a.id, b.id))
    const guest = suggestion(result(b.id, a.id, false))
    assert.deepEqual(host, guest)
    assert.equal(host.match, a === b)
    assert.deepEqual(host.stops, a === b ? [a] : [a,b])
    assert.ok(host.line)
    lines.add(host.line)
  }
  assert.equal(lines.size, 10)
})

test('only an explicit, current suggestion can mark one stop, using the installed position not remote fields', () => {
  const touches = []
  const mark = (pos, name) => { touches.push([pos, name]); return {} }
  const view = result(2, 3)
  for (const altered of [null, { ...view, mode: 'waiting' }, { ...view, host: 'yes' }, result(5, 3), result('2', 3)])
    assert.equal(markChoice(altered, 2, mark, 800), false)
  assert.equal(markChoice(view, 1, mark, 800), false)
  assert.equal(markChoice(view, 2, mark, 950), false)
  assert.equal(markChoice(view, 2, () => null, 800), false)
  assert.deepEqual(touches, [])
  assert.ok(markChoice({ ...view, pos: [0,0], name: 'other' }, 3, mark, 810))
  assert.deepEqual(touches, [[cards[2].pos, cards[2].where]])
  assert.notEqual(touches[0][0], cards[2].pos)
})
