import assert from 'node:assert/strict'
import { mobileTarget } from './mobile-contract.mjs'
import { button, menuTap } from './phone-controls.mjs'

const selector = '.ds-panel[open] input[type="range"][aria-label="人声音量"]'

function checkTarget({ width, hit, before }) {
  assert.ok(Number.isFinite(width) && width >= 60, 'voice slider width < 60 CSS px: ' + width)
  assert.equal(hit, true, 'voice slider tap obstructed')
  assert.ok(Number.isInteger(before) && before >= 0 && before <= 100, 'invalid initial voice volume')
}

export function checkSound(sample) {
  checkTarget(sample)
  const { before, after, restored } = sample
  assert.ok(Number.isInteger(after) && after > 0 && after < 100 &&
    (before >= 50 ? after < before : after > before), 'voice volume did not follow tap')
  assert.equal(restored, before, 'voice volume not restored')
}

function measure(el) {
  const { left, top, width, height } = el.getBoundingClientRect()
  const before = el.valueAsNumber
  const x = Math.round(width * (before >= 50 ? .35 : .65))
  const y = Math.round(height / 2)
  const hit = el.ownerDocument.elementFromPoint(left + x, top + y) === el
  return { before, width, hit, position: { x, y } }
}

async function readVolume(range) {
  const { value, label } = await range.evaluate(el => ({
    value: el.valueAsNumber, label: el.getAttribute('aria-valuetext'),
  }))
  assert.equal(label, value + '%', 'voice setting and slider disagree')
  return value
}

async function restore(range, before) {
  // Use native range events for exact percentages even on narrow tracks.
  const fromEnd = before >= 50
  await range.press(fromEnd ? 'End' : 'Home')
  const steps = fromEnd ? 100 - before : before
  for (let i = 0; i < steps; i++) await range.press(fromEnd ? 'ArrowLeft' : 'ArrowRight')
  return readVolume(range)
}

export async function soundSettings(page) {
  assert.equal(page.url(), mobileTarget(page.url()), 'expected isolated mobile QA page')
  await menuTap(page, '设置')
  const panel = page.locator('.ds-panel[open]')
  try {
    await button(panel.locator('nav'), '声音').tap()
    const range = page.locator(selector)
    await range.scrollIntoViewIfNeeded()
    const { position, ...sample } = await range.evaluate(measure)
    checkTarget(sample)
    assert.equal(await readVolume(range), sample.before)
    try {
      await range.tap({ position })
      await page.waitForFunction(({ selector, before }) => {
        const el = document.querySelector(selector)
        return el && el.valueAsNumber !== before && el.getAttribute('aria-valuetext') === el.value + '%'
      }, { selector, before: sample.before }, { timeout: 2500 })
      sample.after = await readVolume(range)
    } finally {
      sample.restored = await restore(range, sample.before)
    }
    checkSound(sample)
    return sample
  } finally {
    await button(panel, '关闭').tap()
    await panel.waitFor({ state: 'hidden' })
  }
}
