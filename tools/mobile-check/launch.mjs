import assert from 'node:assert/strict'

export function checkLaunch({ hold, ready, released } = {}) {
  for (const [stage, s] of Object.entries({ hold, ready, released })) {
    assert.equal(s?.gear, 1, stage + ' physical gear')
    assert.match(s.label, /^[MD]1$/)
    assert.equal(s.travelM, 0, stage + ' launch moved before release')
    assert.equal(s.speed, 0, stage + ' launch speed')
    assert.equal(s.launchDrive, 0, stage + ' unexpected launch impulse')
    assert.equal(s.handbrake, false, stage + ' handbrake applied')
    assert.equal(s.throttle, stage === 'released' ? 0 : 1, stage + ' throttle')
    assert.equal(s.brake, stage === 'released' ? 0 : 1, stage + ' foot brake')
    assert.equal(s.launchReady, stage === 'ready', stage + ' physical ready')
    assert.equal(s.badge, String(stage === 'ready'), stage + ' ready badge')
    assert.equal(s.tach, stage === 'released' ? '' : stage, stage + ' tachometer')
    assert.doesNotMatch(s.message, /Shift|[WS]\s*\+|按住\s*[WS]|松开?\s*[WS]/i)
    assert.equal(s.visible, stage !== 'released', stage + ' progress visibility')
    assert.equal(s.max, 2)
    assert.equal(s.readout, stage === 'released' ? '' : s.progress.toFixed(1) + ' / 2 s')
  }
  assert.ok(Number.isFinite(hold.launchHold) && hold.launchHold >= 1.2 && hold.launchHold < 2)
  assert.ok(hold.progress > 0 && hold.progress < 2 && hold.progress <= hold.launchHold + 1e-6)
  assert.match(hold.message, /蓄力.*油门.*刹.*2\s*秒/)
  assert.ok(Number.isFinite(ready.launchHold) && Math.abs(ready.launchHold - 2) < 1e-6)
  assert.equal(ready.progress, 2)
  assert.ok(Number.isFinite(ready.engineRpm) && Math.abs(ready.engineRpm - 4000) <= 100)
  assert.match(ready.message, /READY.*油门.*松.*刹/)
  assert.equal(released.launchHold, 0)
  assert.equal(released.progress, 0)
  assert.doesNotMatch(released.message, /弹射|蓄力|READY/)
}

function observe({ stage, id, start }) {
  const { driving, x, z } = window.__cityQA.read()
  const v = window.__cityQA.p0.read().vehicle
  if (!driving || v?.id !== id || v.condition !== 100) throw new Error('trial interrupted during launch')
  const bar = document.querySelector('.sz-paddles[data-touch]')
  const tach = document.querySelector('.sz-drive-tach')?.dataset.launch
  const status = bar?.querySelector('.sz-paddle-status')
  if (!status || bar.dataset.active !== 'true') return
  if (stage === 'hold') {
    if (v.launchReady) throw new Error('skipped the two-second launch hold')
    if (!(v.launchHold >= 1.2 && tach === 'hold')) return
  }
  if (stage === 'ready' && !(v.launchReady && bar.dataset.ready === 'true' && tach === 'ready')) return
  if (stage === 'released' && (v.throttle || v.brake || tach !== '' || bar.dataset.ready !== 'false')) return
  const { launchReady, launchHold, launchDrive, engineRpm, speed, gear, throttle, brake, handbrake } = v
  const progress = status.querySelector('progress')
  const clock = status.querySelector('output')
  const visible = [progress, clock].every(el => {
    const box = el.getBoundingClientRect()
    return el.checkVisibility({ opacityProperty:true, visibilityProperty:true }) &&
      box.width > 0 && box.height > 0 && box.left >= 0 && box.top >= 0 &&
      box.right <= visualViewport.width && box.bottom <= visualViewport.height
  })
  return { launchReady, launchHold, launchDrive, engineRpm, speed, gear, throttle, brake, handbrake,
    tach, badge: bar.dataset.ready, message: status.querySelector('[role=status]').innerText.trim(),
    visible, max:progress.max, progress:progress.value, readout:clock.textContent.trim(),
    label: document.querySelector('.sz-drive-gear').innerText.trim(),
    travelM: Math.hypot(x - start.x, z - start.z) }
}

export async function touchLaunch(page, id) {
  const { start, points } = await page.evaluate(() => {
    const { x, z } = window.__cityQA.read()
    const points = ['KeyW', 'KeyS'].map((code, i) => {
      const el = document.querySelector('.sz-touch-actions button[data-key="' + code + '"]')
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
      if (el.disabled || !el.contains(document.elementFromPoint(x, y))) throw new Error('pedal blocked: ' + code)
      return { x, y, id: i + 1 }
    })
    return { start: { x, z }, points }
  })
  const sample = async stage => {
    const result = await page.waitForFunction(observe, { stage, start, id }, { polling: 50 })
    try { return await result.jsonValue() } finally { await result.dispose() }
  }
  const cdp = await page.context().newCDPSession(page)
  let hold, ready
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
    hold = await sample('hold')
    ready = await sample('ready')
  } finally {
    // End both touches together so the smoke/repair trial stays in its bay.
    // The isolated physics test covers each pedal release order separately.
    try { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
    finally { await cdp.detach() }
  }
  const result = { hold, ready, released: await sample('released') }
  checkLaunch(result)
  return result
}
