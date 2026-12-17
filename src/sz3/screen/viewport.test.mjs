import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { watchViewport } from './viewport.js'

function viewport() {
  const values = new Map()
  const style = {
    setProperty: (key, value) => values.set(key, value),
    getPropertyValue: key => values.get(key) || '',
    removeProperty: key => values.delete(key),
  }
  const doc = Object.assign(new EventTarget(), { documentElement: { style } })
  const frames = new Map()
  let next = 0
  const win = Object.assign(new EventTarget(), {
    document: doc, innerWidth: 375, innerHeight: 812,
    requestAnimationFrame(fn) { frames.set(next, fn); return next++ },
    cancelAnimationFrame(id) { frames.delete(id) },
  })
  return { win, values, frames, flush() {
    for (const callback of frames.values()) callback()
    frames.clear()
  } }
}

test('visualViewport takes precedence, resize coalesces and unmount restores the document', () => {
  const { win, values, frames, flush } = viewport()
  const view = Object.assign(new EventTarget(), { width: 375, height: 730.5 })
  win.visualViewport = view
  values.set('--sz-vw', '100vw')
  const changes = []
  const stop = watchViewport(win, value => changes.push(value))
  assert.equal(values.get('--sz-vh'), '730.5px')
  Object.assign(view, { width: 844, height: 390, offsetLeft: 4, offsetTop: 12 })
  win.dispatchEvent(new Event('orientationchange'))
  view.dispatchEvent(new Event('resize'))
  view.dispatchEvent(new Event('scroll'))
  assert.equal(frames.size, 1)
  flush()
  assert.equal(values.get('--sz-vw'), '844px')
  assert.equal(values.get('--sz-vh'), '390px')
  assert.equal(values.get('--sz-vv-left'), '4px')
  assert.equal(values.get('--sz-vv-top'), '12px')
  assert.deepEqual(changes, [true, false])
  win.document.dispatchEvent(new Event('webkitfullscreenchange'))
  assert.equal(frames.size, 1)
  stop()
  view.dispatchEvent(new Event('resize'))
  assert.equal(frames.size, 0)
  assert.deepEqual([...values], [['--sz-vw', '100vw']])
})

test('no visualViewport uses inner dimensions and ignores zero-sized transitions', () => {
  const { win, values, flush } = viewport()
  const stop = watchViewport(win)
  assert.equal(values.get('--sz-vw'), '375px')
  win.innerHeight = 0
  win.dispatchEvent(new Event('resize'))
  flush()
  assert.equal(values.get('--sz-vh'), '812px')
  win.innerHeight = 640
  win.document.dispatchEvent(new Event('fullscreenchange'))
  flush()
  assert.equal(values.get('--sz-vh'), '640px')
  stop()
})

test('standalone manifest, iOS metadata and PNG dimensions agree', () => {
  const page = new URL('../../../index.html', import.meta.url)
  const html = readFileSync(page, 'utf8')
  assert.match(html, /viewport-fit=cover/)
  assert.match(html, /apple-mobile-web-app-capable" content="yes"/)
  assert.match(html, /apple-mobile-web-app-status-bar-style" content="black-translucent"/)
  const manifestPath = html.match(/rel="manifest" href="([^"]+)"/)[1]
  const file = new URL(manifestPath, new URL('./public/', page))
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, './')
  assert.equal(manifest.theme_color, html.match(/name="theme-color" content="([^"]+)"/)[1])
  const apple = html.match(/rel="apple-touch-icon" sizes="180x180" href="([^"]+)"/)[1]
  for (const { src, sizes } of [...manifest.icons, { src: apple, sizes: '180x180' }]) {
    const png = readFileSync(new URL(src, file))
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), sizes)
  }
})
