import test from 'node:test'
import assert from 'node:assert/strict'
import { connectScreen, screenMode } from './screenMode.js'

function device(userAgent = 'Android') {
  const root = {}
  const doc = Object.assign(new EventTarget(), { documentElement: root })
  const media = Object.assign(new EventTarget(), { matches: false })
  const orientation = { type: 'landscape-primary' }
  const win = Object.assign(new EventTarget(), {
    document: doc, screen: { orientation },
    navigator: { userAgent, userActivation: { isActive: true } },
    matchMedia: query => query === '(display-mode: standalone)' ? media : null,
  })
  const messages = [], states = []
  return {
    win, doc, root, media, orientation, messages, states,
    connect: () => connectScreen(win, state => states.push(state), value => messages.push(value)),
    toggle: () => win.dispatchEvent(new Event('sz-fullscreen')),
  }
}

test('menu event enters synchronously, locks only after entry, exits and unlocks once', async () => {
  const { win, doc, root, orientation, states, connect, toggle } = device()
  const calls = []
  doc.fullscreenEnabled = true
  root.requestFullscreen = options => {
    calls.push(options)
    return Promise.resolve()
  }
  orientation.lock = value => calls.push(value)
  orientation.unlock = () => calls.push('unlock')
  doc.exitFullscreen = () => {
    calls.push('exit')
    doc.fullscreenElement = null
    doc.dispatchEvent(new Event('fullscreenchange'))
  }
  const stop = connect()
  assert.deepEqual(calls, [])
  toggle()
  toggle()
  assert.deepEqual(calls, [{ navigationUI: 'hide' }])
  win.navigator.userActivation.isActive = false
  doc.fullscreenElement = root
  doc.dispatchEvent(new Event('fullscreenchange'))
  await Promise.resolve()
  assert.equal(states.at(-1).active, true)
  win.navigator.userActivation.isActive = true
  toggle()
  assert.equal(states.at(-1).active, false)
  stop()
  toggle()
  assert.deepEqual(calls, [{ navigationUI: 'hide' }, 'landscape', 'exit', 'unlock'])
})

test('iPad WebKit handles delayed change, rejected orientation and system exit', async () => {
  const { win, doc, root, connect, toggle, orientation, states, messages } = device('Macintosh')
  Object.assign(win.navigator, { platform: 'MacIntel', maxTouchPoints: 5 })
  doc.webkitFullscreenEnabled = true
  let requests = 0, locks = 0
  root.webkitRequestFullscreen = () => { requests++ }
  doc.webkitExitFullscreen = () => { doc.webkitFullscreenElement = null }
  orientation.type = 'portrait-secondary'
  orientation.lock = direction => {
    if (direction === 'portrait') locks++
    return Promise.reject(new Error('Not supported'))
  }
  const stop = connect()
  toggle()
  assert.equal(requests, 1)
  assert.equal(locks, 0)
  doc.webkitFullscreenElement = root
  doc.dispatchEvent(new Event('webkitfullscreenchange'))
  await Promise.resolve()
  assert.equal(locks, 1)
  assert.equal(messages.at(-1), 'rotate')
  assert.equal(states.at(-1).active, true)
  doc.webkitFullscreenElement = null
  doc.dispatchEvent(new Event('webkitfullscreenchange'))
  assert.equal(states.at(-1).active, false)
  doc.webkitFullscreenElement = root
  toggle()
  assert.equal(doc.webkitFullscreenElement, null)
  stop()
})

test('no activation, synchronous exception and promise rejection all allow retry', async () => {
  const { win, doc, root, connect, toggle, messages } = device()
  doc.fullscreenEnabled = true
  let count = 0
  root.requestFullscreen = () => {
    count++
    if (count === 1) throw new Error('blocked')
    return Promise.reject(new Error('denied'))
  }
  const stop = connect()
  win.navigator.userActivation.isActive = false
  toggle()
  assert.equal(count, 0)
  assert.equal(messages.at(-1), 'gesture')
  delete win.navigator.userActivation
  toggle()
  assert.equal(messages.at(-1), 'denied')
  toggle()
  await Promise.resolve()
  assert.equal(messages.at(-1), 'denied')
  assert.equal(count, 2)
  stop()
})

test('iPhone offers nonmodal help, immediately hides it when standalone, ignores menu there', () => {
  const { win, doc, root, media, connect, toggle, states, messages } = device('iPhone')
  doc.fullscreenEnabled = false
  root.requestFullscreen = () => { throw new Error('disabled') }
  const stop = connect()
  assert.equal(messages.at(-1), 'install')
  toggle()
  assert.deepEqual(messages, ['install', 'install'])
  media.matches = true
  media.dispatchEvent(new Event('change'))
  assert.equal(states.at(-1).visible, false)
  assert.equal(messages.at(-1), '')
  toggle()
  assert.equal(messages.length, 3)
  stop()
  win.matchMedia = () => { throw new Error('unavailable') }
  win.navigator.standalone = true
  assert.equal(screenMode(win).guide, false)
  assert.equal(screenMode(win).visible, false)
})

test('missing native support does not trigger Apple instructions on Android', () => {
  const { doc, connect, toggle, states, messages } = device()
  doc.fullscreenEnabled = true
  const stop = connect()
  assert.equal(states.at(-1).visible, false)
  toggle()
  assert.equal(messages.at(-1), 'unsupported')
  stop()
})

test('iPhone uses the guide even with exposed WebKit methods, never prompts in standalone', () => {
  const { win, doc, root, connect, toggle, states, messages } = device('iPhone')
  doc.webkitFullscreenEnabled = true
  let requests = 0
  root.webkitRequestFullscreen = () => { requests++ }
  const stop = connect()
  toggle()
  assert.equal(messages.at(-1), 'install')
  win.navigator.standalone = true
  win.dispatchEvent(new Event('pageshow'))
  toggle()
  assert.equal(states.at(-1).visible, false)
  assert.equal(messages.at(-1), '')
  assert.equal(requests, 0)
  stop()
})

test('orientation is released only for our own successful lock', async () => {
  const { doc, root, connect, toggle, orientation } = device()
  doc.fullscreenEnabled = true
  root.requestFullscreen = () => { doc.fullscreenElement = root }
  let locks = 0, unlocks = 0
  orientation.lock = () => { locks++; return Promise.reject(new Error('denied')) }
  orientation.unlock = () => unlocks++
  const stop = connect()
  doc.fullscreenElement = {}
  doc.dispatchEvent(new Event('fullscreenchange'))
  doc.fullscreenElement = null
  doc.dispatchEvent(new Event('fullscreenchange'))
  assert.equal(locks, 0)
  toggle()
  await Promise.resolve()
  stop()
  assert.equal(locks, 1)
  assert.equal(unlocks, 0)
})

test('ignored lock exception and safe cleanup of a pending fullscreen promise', async () => {
  const { doc, root, connect, toggle, orientation, states } = device()
  doc.fullscreenEnabled = true
  root.requestFullscreen = () => {
    doc.fullscreenElement = root
    doc.dispatchEvent(new Event('fullscreenchange'))
    return Promise.resolve()
  }
  orientation.lock = () => { throw new Error('unavailable') }
  const stop = connect()
  toggle()
  assert.equal(states.at(-1).active, true)
  stop()
  const count = states.length
  doc.dispatchEvent(new Event('fullscreenchange'))
  await Promise.resolve()
  assert.equal(states.length, count)
})
