import assert from 'node:assert/strict'

export const phones = {
  portrait: { width: 375, height: 812 },
  landscape: { width: 844, height: 390 },
}

export function checkSpawn(nearestM) {
  assert.ok(Number.isFinite(nearestM) && nearestM >= 2, 'expected nearest spawn NPC >= 2m, got ' + nearestM)
}

export function checkArrivalCue({ icon, iterations, durationMs, hit }) {
  assert.equal(icon, true, 'missing trial minimap icon')
  assert.equal(hit, true, 'boarding key disabled or obstructed')
  assert.equal(iterations, 3, 'boarding pulse count')
  assert.equal(durationMs, 1000, 'boarding pulse duration (ms)')
}

export function checkArrivalText({ tip, marker, edge }) {
  const metres = tip.match(/已到.*?(\d+)\s*m.*点.*上车/s)
  assert.ok(metres && Number(metres[1]) > 0, 'missing touch arrival instructions or distance')
  assert.doesNotMatch(tip, /按\s*F/i)
  assert.match(marker, /上车/)
  if (edge) assert.equal(marker.match(/(\d+)\s*m/)?.[1], metres[1], 'edge marker distance')
}

export function checkArrival(trial) {
  const { id, arrivalMs } = trial
  assert.equal(id, 'gpt-992-gt3', 'unexpected trial car')
  assert.ok(Number.isFinite(arrivalMs) && arrivalMs >= 0 && arrivalMs <= 1000,
    'arrival marker and tip took ' + arrivalMs + 'ms')
  checkArrivalCue(trial)
}

export function checkRideState(id, stage, sample) {
  // The probe keeps tracking the last driven vehicle even while on foot.
  assert.equal(sample?.driving, stage !== 'exited', stage + ' driving state')
  assert.equal(sample.id, id, stage + ' vehicle')
  assert.equal(sample.condition, 100, stage + ' condition')
  if (stage === 'exited') assert.equal(sample.penetration, false, 'exit inside an obstacle')
}

export function checkTrial(trial) {
  checkArrival(trial)
  const { id, exitDistanceM } = trial
  for (const stage of ['boarded', 'exited', 'reboarded']) checkRideState(id, stage, trial[stage])
  // The door interaction radius is four street units (20 m).
  assert.ok(Number.isFinite(exitDistanceM) && exitDistanceM > 0 && exitDistanceM < 20,
    'invalid exit distance (m): ' + exitDistanceM)
}

export function checkPaddles(samples) {
  const labels = ['D1', 'M1', 'M2', 'D1']
  assert.ok(Array.isArray(samples) && samples.length === labels.length, 'missing touch paddle samples')
  for (const [i, expected] of labels.entries()) {
    const item = samples[i]
    assert.equal(item?.label, expected, 'gear display after tap ' + i)
    assert.equal(item.mode, expected[0] === 'M' ? expected : '自动', 'mode button after tap ' + i)
    assert.equal(item.pressed, String(expected[0] === 'M'), 'mode toggle after tap ' + i)
    assert.equal(item.gear, Number(expected[1]), 'physical gear after tap ' + i)
    assert.equal(item.speed, 0, 'paddle changed speed')
    assert.equal(item.travelM, 0, 'paddle moved the car')
    assert.equal(item.throttle, 0, 'paddle triggered throttle')
    assert.equal(item.brake, 0, 'paddle triggered brake')
    assert.equal(item.handbrake, false, 'paddle triggered handbrake')
  }
}

const query = 'map=sz&qa=1&profile=qa-mobile&touch=1&art=bc'

export function mobileTarget(input = 'http://127.0.0.1:51284') {
  assert.match(input, /^http:\/\/(?:127\.0\.0\.1|localhost)(?::[1-9]\d{0,4})?\/?(?:\?[^#\s]*)?$/)
  const url = new URL(input)
  if (url.search) {
    const expected = new URLSearchParams(query)
    assert.equal(url.searchParams.size, expected.size)
    for (const [key, value] of expected) assert.equal(url.searchParams.get(key), value, key)
  }
  url.search = query
  return url.href
}

function near(actual, expected, name) {
  assert.ok(Math.abs(actual - expected) <= 1, `${name} expected ${expected}, got ${actual}`)
}

// Coordinates are visual centres in CSS pixels. Round buttons can sit diagonally.
export function minimumGap(buttons) {
  assert.ok(buttons.length >= 2)
  let min = Infinity
  for (const [i, a] of buttons.entries()) {
    for (const b of buttons.slice(i + 1)) {
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - (a.w + b.w) / 2
      // Allow layout rounding to 1/64 CSS px on each axis.
      assert.ok(gap >= 11.96, `${a.name}/${b.name} gap ${gap.toFixed(3)}px < 12px`)
      min = Math.min(min, gap)
    }
  }
  return min
}

export function inspectLayout(layout, viewport, driving, mirror) {
  const { buttons, pad, zone, width, height } = layout
  near(width, viewport.width, 'viewport width')
  near(height, viewport.height, 'viewport height')
  const portrait = width < height
  assert.equal(layout.mirror, String(mirror))
  const names = driving ? ['油门','刹车','手刹','喇叭','下车','视角'] : ['交互','跳跃','动作','视角','锁定奔跑']
  const main = driving ? (portrait ? 64 : 76) : (portrait ? 60 : 72)
  const sub = driving ? (portrait ? 52 : 56) : (portrait ? 48 : 52)
  assert.equal(new Set(buttons.map(b => b.name)).size, buttons.length, 'duplicate key')
  for (const box of [pad, zone, ...buttons]) {
    const { x, y, w, h, name } = box
    assert.ok(box.visible && w > 0 && h > 0 && x >= w/2 && y >= h/2 &&
      x + w/2 <= width + .02 && y + h/2 <= height + .02, `${name} hidden or clipped`)
  }
  for (const b of buttons) {
    assert.ok(b.hit, `${b.name} centre obstructed`)
    near(b.w, b.h, b.name)
  }
  const stable = names.map((name, i) => {
    const b = buttons.find(item => item.name === name)
    assert.ok(b?.enabled, `${name} missing or disabled`)
    near(b.w, i ? sub : main, name)
    if (!driving && portrait) near(b.x, buttons.find(k => k.name === names[0]).x, name)
    return b
  })
  assert.equal(stable[0].x < width/2, mirror, 'main action side')
  assert.equal(zone.x > width/2, mirror, 'joystick side')
  return { stable: [...stable, pad, zone], gap: minimumGap(buttons) }
}

export function compareStable(before, after, width, reflected) {
  assert.equal(before.length, after.length)
  for (const a of before) {
    const b = after.find(item => item.name === a.name)
    assert.ok(b, a.name)
    near(b.x, reflected ? width - a.x : a.x, a.name + ' x')
    for (const k of ['y','w','h']) near(b[k], a[k], a.name + ' ' + k)
  }
}

export function checkHud({ gauge, warning, text, fits }, condition) {
  // The narrow portrait cluster hides only the separator after the timer.
  const value = gauge.match(/^\s*车况\s*(\d+)%\s*(?:(\d+)\s*s\s*(?:·\s*)?|·\s*)(\d+)\s*km\/h\s*$/i)
  assert.ok(value && Number(value[1]) === condition, gauge)
  assert.ok(fits, 'HUD hidden, clipped or wrapped')
  assert.doesNotMatch(text + '\n' + warning, /空格|按\s*F\b|[FCVH]\s*(下车|视角|手刹|喇叭)/i)
  if (condition === 50) assert.match(warning, /冒烟/)
  if (condition === 30) {
    assert.match(warning, /限速\s*40\s*km\/h/i)
    assert.ok(Number(value[3]) <= 40, 'limp speed exceeds 40 km/h')
  }
  if (condition === 0) {
    assert.equal(Number(value[3]), 0, 'broken-down vehicle still moving')
    assert.match(warning, /自动检修中/)
    assert.match(warning, /可点下车/)
  }
  if (condition === 100) assert.equal(value[2], undefined, 'healthy car has repair countdown')
  if (value[2] === undefined) return null
  const seconds = Number(value[2])
  assert.ok(seconds > 0 && seconds <= 30, gauge)
  return seconds
}

// All timestamps come from the same page clock. The instruments and touch
// keys refresh independently and can still show the second just ending.
export function checkRepairClock(seconds, firstAt, at) {
  assert.ok(Number.isFinite(firstAt) && Number.isFinite(at) && at >= firstAt, 'invalid repair timestamps')
  const expected = Math.ceil((firstAt + 30_000 - at) / 1000)
  assert.ok(expected > 0 && Number.isInteger(seconds) && seconds > 0 && seconds <= 30 &&
    (seconds === expected || seconds === expected + 1),
    'expected '+expected+'s from first damage, got '+seconds)
}

export function repairSeconds(key) {
  assert.ok(key.disabled && !key.accent && /grayscale\(1\)/.test(key.filter), 'repair key still active')
  const seconds = Number(key.text.match(/检修中\s*(\d+)\s*(?:秒|s)/)?.[1])
  assert.ok(seconds > 0 && seconds <= 30, key.text)
  return seconds
}
