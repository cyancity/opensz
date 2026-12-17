import test from 'node:test'
import assert from 'node:assert/strict'
import { bindDriveInput, keys, wasPressed } from '../../drive/input.js'
import { createVehicleState, stepVehicle } from '../../drive/physics.js'
import { blockDriving, sampleDriverInput } from '../motoring/useDriver.js'
import { attachPortrait } from '../portrait.js'
import {
  hold, resetTouch, setHudDrawer, steering, subscribeHudDrawer,
  subscribeTouchMode, tap, turnButton, wantsTouch,
} from './input.js'

// Bind the same controls used in the game to this suite's own event target,
// including when a different suite already loaded the keyboard module.
const win = new EventTarget()
test.after(bindDriveInput(win))

const dt = 1 / 60
const road = { limitKmh: 60, redAhead: false }
class Key extends Event {
  constructor(name, { cancelable = true, ...fields }) { super(name, { cancelable }); Object.assign(this, fields) }
}
function mount(t) {
  const old = { window: globalThis.window, KeyboardEvent: globalThis.KeyboardEvent }
  Object.assign(globalThis, { window: win, KeyboardEvent: Key })
  Object.assign(win, {
    location: { search: '' }, navigator: { platform: 'Win32', maxTouchPoints: 5 },
    matchMedia: q => ({ matches: q !== '(pointer: coarse)' }),
  })
  t.after(() => {
    setHudDrawer(false)
    resetTouch()
    sampleDriverInput(null, dt, {}, null, false)
    win.dispatchEvent(new Event('blur'))
    for (const [k, value] of Object.entries(old)) {
      if (value === undefined) delete globalThis[k]
      else globalThis[k] = value
    }
  })
}
function key(code, extra, name = 'keydown') {
  const e = new Key(name, { code, ...extra })
  win.dispatchEvent(e)
  return e.defaultPrevented
}
function drive(t) {
  mount(t)
  const v = createVehicleState({ id: 'gpt-992-gt3' }, 'car', 0, 0, 0)
  steering.assist = true
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      sampleDriverInput(v, dt, {}, road, false)
      if (!v.paused) stepVehicle(v, dt, [])
    }
  }
  function start() {
    turnButton(1, true)
    turnButton(1, false)
    tick(15)
    assert.ok(v.throttle > 0 && v.speed > 0)
  }
  return { v, tick, start }
}

test('Ctrl/Command/Alt shortcuts and IME composition never consume F, move or queue actions', t => {
  mount(t)
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true },
    { isComposing: true }, { keyCode: 229 }]) {
    for (const code of ['KeyF', 'KeyW', 'KeyH', 'Space']) {
      assert.equal(key(code, extra), false)
      assert.equal(wasPressed(code), false)
    }
    assert.equal(keys.throttle || keys.handbrake, false)
  }
  assert.equal(key('KeyF'), true)
  assert.equal(wasPressed('KeyF'), true)
  assert.equal(wasPressed('KeyF'), false)
  tap('KeyF')
  assert.equal(wasPressed('KeyF'), true)
  key('KeyW')
  key('KeyW', { ctrlKey: true }, 'keyup')
  assert.equal(keys.throttle, false)
})

test('drawer suspends driving, cancels old cruise and rejects pending enter or exit edges', t => {
  const { v, tick, start } = drive(t)
  let changes = 0
  t.after(subscribeHudDrawer(() => changes++))
  start()
  tap('KeyF')
  const z = v.z
  setHudDrawer(true)
  setHudDrawer(true)
  tick(60)
  assert.equal(blockDriving({}), true)
  assert.equal(v.z, z)
  assert.equal(v.paused, true)
  assert.equal(v.throttle, 0)
  assert.equal(v.controls, null)
  assert.equal(wasPressed('KeyF'), false)
  tap('KeyF')
  setHudDrawer(false)
  steering.assist = true
  tick(60)
  assert.equal(wasPressed('KeyF'), false)
  assert.equal(blockDriving({}), false)
  assert.equal(v.throttle, 0)
  assert.equal(v.speed, 0)
  assert.equal(changes, 2)
  start()
})

test('touch remount between two physics frames and one-frame taps both preserve driver intent', t => {
  const { v, tick, start } = drive(t)
  turnButton(1, true)
  turnButton(-1, true)
  tick()
  turnButton(1, false)
  turnButton(-1, false)
  tick()
  assert.equal(v.speed, 0)
  start()
  resetTouch()
  steering.assist = true
  tick(60)
  assert.equal(v.throttle, 0)
  assert.equal(v.speed, 0)
  start()
  hold('KeyS', 'brake', true)
  hold('KeyS', 'brake', false)
  tick(60)
  assert.equal(v.speed, 0)
  start()
  hold('KeyS', 'brake', true)
  tick(120)
  assert.equal(v.speed, 0)
  assert.equal(v.hold, true)
  hold('KeyS', 'brake', false)
  tick(5)
  assert.equal(v.speed, 0)
  resetTouch()
  hold('KeyS', 'brake', true)
  tick(5)
  assert.ok(v.speed < 0, 'normal two-thumb reverse still works')
})

test('hybrid wheel over the floating pad works on its first notch but not over menus or during touch', t => {
  mount(t)
  let thumb = 0, quick = 0
  t.after(subscribeTouchMode(() => thumb++))
  t.after(subscribeTouchMode(() => quick++))
  const canvas = new EventTarget(), zoom = []
  let allowed = true
  const view = attachPortrait(canvas, { zoom: z => zoom.push(z), allowed: () => allowed })
  t.after(view.dispose)
  const pointer = (type, id, kind = 'touch', target = win, x = 0) => {
    target.dispatchEvent(Object.assign(new Event('pointer' + type),
      { pointerType: kind, pointerId: id, clientX: x, clientY: 0 }))
  }
  function wheel(target = win, extra = {}, overlay = true) {
    const e = Object.assign(new Event('wheel', { cancelable: true }),
      { deltaY: -100, deltaMode: 0, ...extra })
    if (target === win) Object.defineProperty(e, 'target', {
      value: { closest: selector => overlay && selector === '.sz-touch-zone' },
    })
    target.dispatchEvent(e)
    return e.defaultPrevented
  }
  assert.equal(wantsTouch(), false)
  pointer('down', 1)
  pointer('move', 9, 'mouse')
  assert.equal(wheel(), false)
  assert.equal(wantsTouch(), true)
  pointer('up', 1)
  assert.equal(wheel(win, {}, false), false)
  assert.equal(wheel(win, { ctrlKey: true }), false)
  setHudDrawer(true)
  assert.equal(wheel(), false)
  setHudDrawer(false)
  allowed = false
  assert.equal(wheel(), false)
  allowed = true
  assert.equal(wantsTouch(), true)
  assert.equal(wheel(), true)
  assert.equal(zoom.length, 1)
  assert.ok(zoom[0] > 0)
  assert.equal(wantsTouch(), false)
  assert.equal(quick, 2)
  assert.equal(thumb, 2)
  pointer('down', 2)
  pointer('cancel', 2)
  pointer('move', 9, 'mouse')
  assert.equal(wantsTouch(), false)
  pointer('down', 1, 'touch', canvas)
  pointer('down', 2, 'touch', canvas, 60)
  pointer('move', 2, 'touch', canvas, 90)
  assert.equal(view.pinching(), true)
  assert.equal(zoom.length, 2)
  assert.equal(wheel(canvas), false)
  pointer('up', 1, 'touch', canvas)
  pointer('up', 2, 'touch', canvas)
  assert.equal(view.pinching(), false)
  assert.equal(wheel(canvas), true)
  assert.equal(zoom.length, 3)
  view.dispose()
  assert.equal(wheel(), false)
})
