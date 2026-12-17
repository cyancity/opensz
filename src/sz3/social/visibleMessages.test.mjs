import { test } from 'node:test'
import assert from 'node:assert/strict'
import { observeMessages, visibleMessages } from './visibleMessages.js'

const rect = (left, top, width, height) => ({
  left, top, width, height, right: left + width, bottom: top + height,
})
function scene() {
  const frames = new Map(), timers = new Map()
  let id = 0
  const take = (map, fn) => { map.set(++id, fn); return id }
  const run = map => { const work = [...map.values()]; map.clear(); work.forEach(fn => fn()) }
  const viewport = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, width: 375, height: 812 })
  const win = Object.assign(new EventTarget(), {
    innerWidth: 375, innerHeight: 812, visualViewport: viewport,
    requestAnimationFrame: fn => take(frames, fn),
    cancelAnimationFrame: token => frames.delete(token),
    setTimeout: (fn, ms) => { assert.ok(ms >= 300); return take(timers, fn) },
    clearTimeout: token => timers.delete(token),
  })
  const sheet = Object.assign(new EventTarget(), {
    open: true, rect: rect(17, 14, 341, 784), getBoundingClientRect() { return this.rect },
  })
  const row = (id, y, height) => ({
    dataset: { unread: String(id) }, rect: rect(39, y, 219, height),
    getBoundingClientRect() { return this.rect },
    contains(child) { return child?.bubble === this },
  })
  const lines = [row(1, 230, 45), row(2, 281, 45), row(3, 330, 45)]
  const doc = Object.assign(new EventTarget(), {
    defaultView: win, hidden: false, focus: true, covered: false,
    hasFocus() { return this.focus },
    elementFromPoint(x, y) {
      if (this.covered) return {}
      return { bubble: lines.find(({ rect: r }) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) }
    },
  })
  const log = Object.assign(new EventTarget(), {
    ownerDocument: doc, isConnected: true, rect: rect(34, 225, 307, 155),
    getBoundingClientRect() { return this.rect },
    closest: target => target === '.meet-sheet' ? sheet : null,
    querySelectorAll: target => target === '.meet-line[data-unread]' ? lines : [],
  })
  const f = {
    doc, log, sheet, lines, win, viewport, frames, timers,
    read: () => visibleMessages(log),
    frame: () => run(frames), timer: () => run(timers),
    settle() { f.frame(); f.timer() },
  }
  return f
}

test('聊天框、外层面板和手机可视范围三重相交，遮住的行不计已读', () => {
  const f = scene()
  assert.deepEqual(f.read(), [1, 2, 3])
  f.log.rect = rect(34, 267, 307, 155)
  assert.deepEqual(f.read(), [2, 3])
  f.sheet.rect = rect(16, 20, 342, 323)
  assert.deepEqual(f.read(), [2])
  f.viewport.height = 290
  assert.deepEqual(f.read(), [])
  f.viewport.offsetTop = 48
  assert.deepEqual(f.read(), [2])
  f.viewport.offsetLeft = 160
  assert.deepEqual(f.read(), [])
  delete f.win.visualViewport
  assert.deepEqual(f.read(), [2])
})

test('横屏键盘在面板下方、长消息开头滑出和整行被遮盖时不读', () => {
  const { viewport, lines, log, read, doc } = scene()
  Object.assign(viewport, { width: 844, height: 390 })
  viewport.height = 292
  assert.deepEqual(read(), [1])
  viewport.height = 390
  lines.length = 1
  lines[0].rect = rect(39, 160, 240, 220)
  assert.deepEqual(read(), [])
  lines[0].rect = rect(39, log.rect.top, 240, 220)
  assert.deepEqual(read(), [1])
  doc.covered = true
  assert.deepEqual(read(), [])
})

test('窗口切换、关闭或断开立即停止计时，且不会误标另一位朋友', () => {
  for (const change of [
    f => { f.doc.hidden = true }, f => { f.doc.focus = false },
    f => { f.sheet.open = false }, f => { f.log.isConnected = false },
    f => { f.lines.forEach((r, i) => { r.dataset.unread = String(100+i) }) },
  ]) {
    const f = scene(), observed = []
    const stop = observeMessages(f.log, ids => observed.push(ids))
    f.frame()
    change(f)
    f.timer()
    assert.deepEqual(observed, [])
    stop()
  }
})

test('滚动和键盘过渡重置停留检测，焦点恢复后只记录实际可见的行，卸载取消回调', () => {
  const f = scene(), observed = []
  const stop = observeMessages(f.log, ids => observed.push(ids))
  f.frame()
  f.sheet.dispatchEvent(new Event('scroll'))
  f.timer()
  assert.deepEqual(observed, [])
  f.frame()
  f.viewport.height = 318
  f.viewport.dispatchEvent(new Event('resize'))
  f.timer()
  assert.deepEqual(observed, [])
  f.settle()
  assert.deepEqual(observed, [[1]])
  f.log.dispatchEvent(new Event('scroll'))
  f.frame()
  f.doc.focus = false
  f.win.dispatchEvent(new Event('blur'))
  f.settle()
  assert.deepEqual(observed, [[1]])
  f.doc.focus = true
  f.viewport.height = 350
  f.win.dispatchEvent(new Event('focus'))
  f.settle()
  assert.deepEqual(observed, [[1],[1,2]])
  f.viewport.dispatchEvent(new Event('scroll'))
  f.frame()
  stop()
  f.win.dispatchEvent(new Event('orientationchange'))
  f.settle()
  assert.equal(f.frames.size + f.timers.size, 0)
  assert.equal(observed.length, 2)
})

test('输入期间暂停已读计时，光标离开后只确认重新可见且连续停留的行', () => {
  const f = scene(), seen = []
  const stop = observeMessages(f.log, ids => seen.push(ids))
  f.frame()
  f.doc.activeElement = { matches: query => query.includes('input') }
  f.sheet.dispatchEvent(new Event('focusin'))
  f.timer()
  f.settle()
  assert.deepEqual(seen, [])
  f.viewport.height = 322
  f.viewport.dispatchEvent(new Event('resize'))
  f.settle()
  assert.deepEqual(seen, [])
  f.doc.activeElement = null
  f.sheet.dispatchEvent(new Event('focusout'))
  f.frame()
  assert.deepEqual(seen, [])
  f.timer()
  assert.deepEqual(seen, [[1, 2]])
  stop()
})
