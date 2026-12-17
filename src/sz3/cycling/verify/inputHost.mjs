import assert from 'node:assert/strict'
import { bindDriveInput } from '../../../drive/input.js'
import { attachFootInput } from '../../movement/useFootInput.js'
import { bindQuickInput, isQuickOpen } from '../../quick/input.js'
import { allowed, menu, mode, perform, release } from '../../quick/street.js'

// Node 只替代事件宿主。中键、键盘导航和菜单项都走正式输入模块。
class Key extends Event {
  constructor(type, { code, key }) {
    super(type, { cancelable: true })
    Object.assign(this, { code, key, repeat: false })
  }
}

function wheel(win, canvas, tap) {
  let kind, items, aimed
  const controls = bindQuickInput(win, {
    canvas: () => canvas, mode, allowed: () => allowed({}, kind), release, wheel: () => null,
    changed(open) { if (open) items = menu() },
    radial: {
      items: () => items,
      aim(id) { aimed = id },
      choose(id) {
        const item = menu().find(entry => entry.id === id)
        if (!controls.ready() || !item || item.reason) return
        controls.close()
        perform(item)
      },
    },
  })
  function open() {
    kind = mode()
    for (const type of ['mousedown', 'mouseup']) {
      const event = Object.assign(new Event(type, { cancelable: true }), {
        button: 1, clientX: 0, clientY: 0,
      })
      Object.defineProperty(event, 'target', { value: canvas })
      win.dispatchEvent(event)
    }
    assert.ok(isQuickOpen() && controls.ready(), '中键未打开轮盘')
  }
  function choose(id) {
    for (let i = 0; i < items.length && aimed !== id; i++) tap('ArrowRight')
    assert.equal(aimed, id, '没有可用轮盘项 ' + id)
    tap('Enter')
    assert.ok(!isQuickOpen(), '确认后轮盘未关闭')
  }
  return { open, choose, dispose: controls.dispose }
}

export function withInput(moves, camYawRef, pitchRef, run) {
  const doc = Object.assign(new EventTarget(), {
    body: { classList: { contains: () => false } }, querySelector: () => null,
  })
  const win = Object.assign(new EventTarget(), { document: doc, location: { search: '?touch=0' } })
  const canvas = Object.assign(new EventTarget(), { style: {}, isConnected: true })
  const cleanup = []
  let interactions = 0
  function key(code, down = true) {
    const key = code === 'Space' ? ' ' : code.startsWith('Key') ? code.slice(3).toLowerCase() : code
    win.dispatchEvent(new Key(down ? 'keydown' : 'keyup', { code, key }))
  }
  function tap(code) {
    key(code)
    key(code, false)
  }
  try {
    for (const [name, value] of Object.entries({ window: win, document: doc, KeyboardEvent: Key })) {
      const before = Object.getOwnPropertyDescriptor(globalThis, name)
      Object.defineProperty(globalThis, name, { configurable: true, value })
      cleanup.push(() => {
        if (before) Object.defineProperty(globalThis, name, before)
        else delete globalThis[name]
      })
    }
    cleanup.push(bindDriveInput(win))
    const radial = wheel(win, canvas, tap)
    cleanup.push(radial.dispose)
    cleanup.push(attachFootInput({
      gl: { domElement: canvas }, spring: { reset() {}, push() {} }, moves, camYawRef, pitchRef,
      onInteractRef: { current: () => interactions++ },
    }))
    return run({ key, tap, wheel: radial, interactions: () => interactions })
  } finally {
    for (const off of cleanup.reverse()) off()
  }
}
