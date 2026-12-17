import assert from 'node:assert/strict'
import { compareStable, inspectLayout } from './mobile-contract.mjs'

export const button = (root, name) => root.getByRole('button', { name, exact: true })

export async function menuTap(page, name) {
  await button(page, '游戏菜单').tap()
  await button(page.locator('.city-drawer'), name).tap()
}

export async function fullscreen(page) {
  const toggle = page.locator('.sz-fullscreen-toggle')
  await toggle.waitFor()
  assert.equal(await toggle.getAttribute('aria-label'), '全屏')
  const box = await toggle.boundingBox()
  assert.ok(box && Math.abs(box.width - 32) <= 1 && Math.abs(box.height - 32) <= 1)
  await menuTap(page, '全屏')
  await page.waitForFunction(() => !!document.fullscreenElement)
  await page.locator('.sz-fullscreen-toggle[aria-label="退出全屏"]').tap()
  await page.waitForFunction(() => !document.fullscreenElement)
  await page.locator('.sz-fullscreen-toggle[aria-label="全屏"]').waitFor()
}

async function settings(page, tab, edit) {
  await menuTap(page, '设置')
  const panel = page.locator('.ds-panel')
  await button(panel, tab).tap()
  await edit(panel)
  await button(panel, '关闭').tap()
  await panel.waitFor({ state: 'hidden' })
}

export async function lowQuality(page) {
  await settings(page, '画面质量', async panel => {
    const low = button(panel, '极低')
    await low.tap()
    assert.equal(await low.getAttribute('aria-pressed'), 'true')
  })
  await page.waitForFunction(() => window.__cityQA.p0.read().effects === 0)
  // useDriver updates the vehicle's paused flag in the render loop after
  // closing settings. Wait for a complete frame before calling p0.damage.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}

async function setMirror(page, on) {
  await settings(page, '操作', async panel => {
    const toggle = panel.getByRole('switch', { name: /左手镜像/ })
    assert.equal(await toggle.isChecked(), !on)
    await toggle.tap()
    assert.equal(await toggle.isChecked(), on)
  })
  await page.waitForFunction(value => window.__cityQA.p0.read().touch.mirror === value, on)
}

function sampleControls() {
  const root = document.querySelector('.sz-touch')
  function box(el, name) {
    const { left, top, width: w, height: h } = el.getBoundingClientRect()
    const x = left + w/2, y = top + h/2
    return { name, x, y, w, h, enabled: !el.disabled,
      hit: el.contains(document.elementFromPoint(x, y)),
      visible: el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) }
  }
  const stick = root.querySelector('.sz-touch-stick')
  return {
    width: visualViewport.width, height: visualViewport.height, mirror: root.dataset.mirror,
    zone: box(root.querySelector('.sz-touch-zone'), 'zone'),
    pad: box(stick, 'pad'), knob: box(stick.querySelector('i'), 'knob'),
    active: stick.hasAttribute('data-ptr'), touch: window.__cityQA.p0.read().touch,
    buttons: Array.from(root.querySelectorAll('.sz-touch-actions button'),
      el => box(el, el.getAttribute('aria-label'))),
  }
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

async function joystick(page, initial, driving) {
  const { zone, pad, touch } = initial
  assert.ok(!initial.active && touch.enabled && touch.stick === 'floating')
  const point = { x: Math.round(zone.x), y: Math.round(zone.y) }
  assert.ok(distance(pad, point) > 20, 'test point too close to resting pad')
  const cdp = await page.context().newCDPSession(page)
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  try {
    await send('touchStart', point)
    const down = await page.evaluate(sampleControls)
    assert.ok(down.active && distance(down.pad, point) <= 2 && distance(down.knob, point) <= 2,
      'pad did not float to finger')
    assert.ok(down.touch.x === 0 && down.touch.y === 0 && down.touch.axis === 0, 'non-neutral stick on press')
    await send('touchMove', { x: point.x + 42, y: point.y + (driving ? 20 : 0) })
    await page.waitForFunction(drive => {
      const { x, run, steering, axis } = window.__cityQA.p0.read().touch
      return drive ? steering && axis > .5 : x > .8 && run
    }, driving, { timeout: 2500 })
    const drag = await page.evaluate(sampleControls)
    assert.ok(drag.active && drag.knob.x > drag.pad.x + 12 && Math.abs(drag.knob.y - drag.pad.y) < 2)
  } finally {
    try { await send('touchEnd') } finally { await cdp.detach() }
  }
  await page.waitForFunction(() => {
    const pad = document.querySelector('.sz-touch-stick')
    const a = pad.getBoundingClientRect(), b = pad.querySelector('i').getBoundingClientRect()
    return !pad.hasAttribute('data-ptr') && Math.abs(a.x + a.width/2 - b.x - b.width/2) < 1
  })
  const end = await page.evaluate(sampleControls)
  const t = end.touch
  assert.ok(!end.active && distance(end.pad, pad) < 2 && distance(end.knob, end.pad) < 2,
    'stick not centred on release')
  assert.ok(t.x === 0 && t.y === 0 && t.axis === 0 && !t.run && !t.steering, 'input stuck on release')
}

export async function controls(page, viewport, driving) {
  const gaps = []
  let baseline
  for (const phase of ['default', 'mirror', 'restored']) {
    const mirror = phase === 'mirror'
    if (baseline) await setMirror(page, mirror)
    await page.locator('.sz-touch-stick').waitFor()
    const layout = await page.evaluate(sampleControls)
    const { stable, gap } = inspectLayout(layout, viewport, driving, mirror)
    gaps.push(gap)
    if (baseline) compareStable(baseline, stable, viewport.width, mirror)
    else baseline = stable
    if (phase !== 'restored') await joystick(page, layout, driving)
  }
  return { minGapPx: +Math.min(...gaps).toFixed(2) }
}
