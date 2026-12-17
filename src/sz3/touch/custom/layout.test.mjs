import test from 'node:test'
import assert from 'node:assert/strict'
import {controlLayout} from '../bicycle.js'
import {cleanTouchSettings} from '../preferences.js'
import {layoutKey, readProfile, resetPage} from './profile.js'
import {safeBox, resolveLayout, editLayout} from './layout.js'

const device = 'test-device'
const empty = Object.freeze(readProfile(device))
Object.freeze(empty.pages)
const screen = (width = 844, height = 390, kind = 'walk', settings = {}) =>
  ({width, height, kind, device, settings: cleanTouchSettings(settings)})
const centre = r => ({x: r.left + r.width / 2, y: r.bottom + r.height / 2})
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b)
const wide = screen()
const tall = screen(375, 812)
const car = screen(844, 390, 'car')
const assist = screen(375, 812, 'car', {portrait: 'assist'})

test('default output is the live layout including all context keys and bike remaps', () => {
  for (const view of [wide, tall, car, assist, screen(375, 812, 'bicycle'), screen(375, 812, 'moto')]) {
    const {width, height, settings, kind} = view
    const result = resolveLayout(view, empty)
    assert.equal(result.status, 'default')
    assert.deepEqual(result.layout, controlLayout(width, height, settings, kind))
  }
})

test('safe area is deducted exactly once and resizing preserves offsets from the nearest corner', () => {
  const box = safeBox(844, 390, {left: 47, right: 39, top: 2, bottom: 21})
  assert.deepEqual(box, {left: 47, top: 2, width: 758, height: 367})
  const view = {...wide, ...box}
  const moved = editLayout(view, empty, 'car', {x: 450, y: 230, scale: 1.25})
  assert.ok(moved.ok, moved.reason)
  assert.deepEqual(moved.profile.pages['wide.walk'].car.anchor, {corner: 'tr', dx: 308, dy: 137})
  const result = resolveLayout(wide, moved.profile)
  assert.equal(result.status, 'custom')
  assert.deepEqual(centre(result.layout.buttons.car), {x: 536, y: 253})
  assert.equal(result.layout.buttons.car.width, 65)
  assert.equal(editLayout(view, empty, 'car', {x: 748, y: 90}).reason, 'bounds')
  assert.equal(editLayout(view, empty, 'car', {x: 450, y: 340}).reason, 'bounds')
})

test('a mirrored drag saves the logical corner and button slots keep their identities', () => {
  const mirrored = screen(844, 390, 'walk', {mirror: true})
  const a = editLayout(mirrored, empty, 'left', {x: 320, y: 140})
  assert.ok(a.ok, a.reason)
  const b = resolveLayout(wide, a.profile)
  assert.equal(b.status, 'custom')
  for (const [slot, r] of Object.entries(a.layout.buttons)) {
    const other = b.layout.buttons[slot]
    close(r.left + other.left + r.width, 844)
    close(r.bottom, other.bottom)
  }
  const resized = editLayout(wide, a.profile, 'left', {scale: 1.3})
  assert.ok(resized.ok, resized.reason)
  assert.equal(resized.layout.buttons.left.width, 94)
  assert.deepEqual(centre(resized.layout.buttons.left), {x: 524, y: 140})
  assert.equal(a.layout.buttons.left.width, 72)
})

test('12px is inclusive, rejected edits retain the previous profile and full layout', () => {
  const first = editLayout(car, empty, 'car', {x: 500, y: 220})
  assert.ok(first.ok, first.reason)
  const exact = editLayout(car, first.profile, 'horn', {x: 568, y: 220})
  assert.ok(exact.ok, exact.reason)
  const bad = editLayout(car, exact.profile, 'horn', {x: 567.99, y: 220})
  assert.equal(bad.ok, false)
  assert.equal(bad.reason, 'buttons')
  assert.equal(bad.profile, exact.profile)
  assert.deepEqual(bad.layout, exact.layout)
  assert.equal(editLayout(car, exact.profile, 'horn', {scale: 1.1}).ok, false)
  const small = editLayout(car, first.profile, 'car', {scale: .6})
  assert.equal(small.layout.buttons.car.width, 44)
})

test('all actions stay present and cannot cover main, hand actions, nearby slots or stick field', () => {
  for (const view of [wide, tall, car, assist, screen(375, 812, 'bicycle')]) {
    const {buttons} = resolveLayout(view, empty).layout
    for (const slot of Object.keys(buttons)) {
      const denied = editLayout(view, empty, slot, {hidden: true})
      assert.equal(denied.ok, false)
      assert.deepEqual(denied.layout.buttons[slot], buttons[slot])
    }
    for (const slot of Object.keys(buttons).filter(s => s !== 'car')) {
      assert.equal(editLayout(view, empty, 'car', centre(buttons[slot])).ok, false)
    }
    assert.deepEqual(editLayout(view, empty, 'car', null).layout.buttons.car, buttons.car)
  }
  for (const stick of ['floating', 'fixed']) {
    const view = screen(844, 390, 'walk', {stick})
    const {zone, handX, handBottom} = resolveLayout(view, empty).layout
    assert.equal(editLayout(view, empty, 'left', {x: zone.width + 47, y: 210}).reason, 'zone')
    assert.equal(editLayout(view, empty, 'left', {x: handX + 36, y: handBottom + 30}).reason, 'hand')
  }
  assert.equal(editLayout(assist, empty, 'car', {x: 200, y: 210}).reason, 'turns')
  assert.ok(editLayout(assist, empty, 'car', {x: 320, y: 440}).ok)
})

test('rotation, driving, bicycle and assist use separate pages, moto shares drive', () => {
  let p = empty
  const views = [wide, tall, car, screen(375, 812, 'car'), assist,
    screen(844, 390, 'bicycle'), screen(375, 812, 'bicycle')]
  for (const view of views) {
    assert.equal(resolveLayout(view, p).status, 'default')
    const result = editLayout(view, p, 'car', {scale: .8})
    assert.ok(result.ok, result.reason)
    p = result.profile
  }
  assert.equal(Object.keys(p.pages).length, 7)
  assert.equal(resolveLayout({...car, kind: 'moto'}, p).status, 'custom')
  const cleared = resetPage(p, 'wide.drive')
  assert.equal(resolveLayout(car, cleared).status, 'default')
  assert.equal(resolveLayout(assist, cleared).status, 'custom')
  assert.equal(resolveLayout(car, p).status, 'custom')
})

test('temporary conflicts never overwrite anchors, even through zero-size transitions', () => {
  const original = editLayout(car, empty, 'car', {x: 457, y: 211})
  assert.ok(original.ok, original.reason)
  const saved = JSON.stringify(original.profile)
  const narrow = screen(568, 320, 'car')
  const fallback = resolveLayout(narrow, original.profile)
  assert.equal(fallback.status, 'fallback')
  assert.deepEqual(fallback.layout, resolveLayout(narrow, empty).layout)
  assert.ok(fallback.layout.buttons.car)
  for (const w of [NaN, 0, 100, Infinity]) assert.equal(resolveLayout(screen(w), original.profile).layout, null)
  assert.equal(JSON.stringify(original.profile), saved)
  assert.deepEqual(resolveLayout(car, readProfile(device, saved)).layout, original.layout)
})

test('scale changes suspend conflicting edits, resetting one slot preserves its neighbours and other pages', () => {
  const other = editLayout(wide, empty, 'right', {scale: .8})
  const moved = editLayout(car, other.profile, 'car', {x: 423, y: 208})
  assert.ok(moved.ok, moved.reason)
  const enlarged = screen(844, 390, 'car', {buttonSize: 1.3})
  const result = resolveLayout(enlarged, moved.profile)
  assert.equal(result.status, 'fallback')
  assert.equal(result.reason, 'zone')
  assert.deepEqual(resolveLayout(car, moved.profile).layout, moved.layout)
  const second = editLayout(car, moved.profile, 'horn', {scale: .8})
  assert.ok(second.ok)
  const reset = editLayout(car, second.profile, 'car', null)
  assert.ok(reset.ok)
  assert.deepEqual(reset.layout.buttons.car, resolveLayout(car, empty).layout.buttons.car)
  assert.deepEqual(reset.layout.buttons.horn, second.layout.buttons.horn)
  assert.deepEqual(resolveLayout(wide, reset.profile).layout, other.layout)
})

test('short portrait spends bottom margin to clear the notice without losing the contextual row', () => {
  const result = resolveLayout(screen(375, 517), empty)
  assert.equal(result.status, 'compact')
  for (const slot of ['car', 'near2', 'near3']) {
    const key = result.layout.buttons[slot]
    assert.ok(key.bottom + key.height <= 517 - 184)
  }
  assert.ok(result.layout.buttons.left.bottom >= 0)
})

test('profiles reject foreign devices, unsupported versions, corrupt anchors and unknown properties', () => {
  const {profile} = editLayout(car, empty, 'car', {x: 500, y: 220})
  assert.notEqual(layoutKey(device), layoutKey('another'))
  assert.deepEqual(readProfile('another', JSON.stringify(profile)), readProfile('another'))
  assert.equal(resolveLayout({...car, device: 'another'}, profile).reason, 'profile')
  assert.throws(() => layoutKey(''))
  for (const raw of ['{', '[]', 'null', ' '.repeat(16385), JSON.stringify({...profile, version: 2}),
    JSON.stringify({...profile, pages: {'wide.drive': {car: {scale: 1, hidden: true}}}}),
    JSON.stringify({...profile, pages: {'wide.drive': {car: {scale: 1, anchor: {corner: 'bl', dx: -1, dy: 20}}}}}),
    JSON.stringify(profile).replace('"car"', '"__proto__"')]) assert.deepEqual(readProfile(device, raw), empty)
  for (const change of [{}, {scale: .59}, {scale: 1.31}, {x: 120}, {x: Infinity, y: 2}, {scale: NaN}])
    assert.equal(editLayout(car, empty, 'car', change).ok, false)
  assert.equal(editLayout(car, empty, '__proto__', {scale: .7}).ok, false)
})

test('phone sizes retain all buttons, stick field and physical turn order with independent sizing', () => {
  const sizes = [[320, 535], [375, 517], [375, 734], [375, 812], [844, 390], [750, 369], [568, 320]]
  for (const [w, h] of sizes) for (const [kind, steer, portrait] of [
    ['walk'], ['bicycle'], ['car', 'stick'], ['car', 'tilt'], ['moto', 'buttons'], ['car', 'buttons', 'assist']
  ]) for (const [buttonSize, stickSize] of [[.6, 1.3], [1.3, .6], [1.3, 1.3]]) {
    for (const mirror of [false, true]) {
      const view = screen(w, h, kind, {mirror, steer, portrait, buttonSize, stickSize})
      const tag = JSON.stringify(view)
      const result = editLayout(view, empty, 'car', {scale: .7})
      assert.ok(result.ok, tag + ' ' + result.reason)
      const {buttons, zone, turns, assist} = result.layout
      assert.ok(buttons.left && buttons.car && (assist || buttons.right), tag)
      if (turns && !assist) assert.ok(turns.right.left - turns.left.left - turns.left.width >= 11.999, tag)
      for (const a of Object.values(buttons)) {
        assert.ok(a.left >= 0 && a.bottom >= 0 && a.left + a.width <= w && a.bottom + a.height <= h, tag)
        assert.ok(a.width >= 44, tag)
        if (!assist) assert.ok(Math.max(a.left - zone.left - zone.width, zone.left - a.left - a.width,
          a.bottom - zone.height) >= 11.999, tag)
        for (const b of Object.values(buttons)) if (a !== b) {
          const dx = centre(a).x - centre(b).x, dy = centre(a).y - centre(b).y
          assert.ok(Math.hypot(dx, dy) - (a.width + b.width) / 2 >= 11.999, tag)
        }
      }
    }
  }
})
