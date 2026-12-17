import assert from 'node:assert/strict'
import { checkArrival, checkArrivalText, checkHud, checkPaddles, checkRepairClock, checkRideState, checkTrial, repairSeconds } from './mobile-contract.mjs'
import { button, menuTap, lowQuality, controls } from './phone-controls.mjs'
import { captureSmoke } from './smoke-draw.mjs'
import { watchArrival } from './arrival.mjs'
import { touchLaunch } from './launch.mjs'

const keys = page => page.locator('.sz-touch-actions')

async function rideState(page, trial, stage) {
  const { x, z, ...sample } = await page.evaluate(() => {
    const { driving, x, z, penetration } = window.__cityQA.read()
    const { vehicle, guide, trialIcon } = window.__cityQA.p0.read()
    if (trialIcon !== false || guide.tip === 'arrival') throw new Error('arrival cue still active after boarding')
    return { driving, x, z, penetration, id: vehicle?.id, condition: vehicle?.condition }
  })
  assert.ok(Number.isFinite(x) && Number.isFinite(z), stage + ' position missing')
  checkRideState(trial.id, stage, sample)
  trial[stage] = sample
  return { x, z }
}

async function board(page, trial, stage) {
  assert.equal(await page.evaluate(() => window.__cityQA.read().driving), false)
  await button(keys(page), '上车').tap()
  await page.waitForFunction(() => window.__cityQA.read().driving)
  await button(keys(page), '油门').waitFor()
  await button(keys(page), '下车').waitFor()
  await page.waitForFunction(() => {
    const { guide, trialIcon } = window.__cityQA.p0.read()
    return guide.car === false && guide.tip !== 'arrival' && trialIcon === false
  })
  const position = await rideState(page, trial, stage)
  await hud(page, 100)
  return position
}

async function leave(page) {
  await button(keys(page), '下车').tap()
  await page.waitForFunction(() => window.__cityQA.read().driving === false)
  await page.locator('.sz-drive-hint').waitFor({ state: 'hidden' })
  await button(keys(page), '交互').waitFor()
}

async function boardTrial(page) {
  await page.waitForFunction(() => window.__cityQA.p0.read().trialIcon === false)
  await page.evaluate(watchArrival)
  await menuTap(page, '试驾跑车')
  await page.waitForFunction(() => window.__mobileArrival)
  const arrival = await page.evaluate(() => window.__mobileArrival)
  const { id, arrivalMs, icon, hit, iterations, durationMs } = arrival
  const trial = { id, arrivalMs, icon, hit, iterations, durationMs }
  checkArrival(trial)
  checkArrivalText(arrival)

  const car = await board(page, trial, 'boarded')
  await leave(page)
  await button(keys(page), '上车').waitFor()
  const foot = await rideState(page, trial, 'exited')
  trial.exitDistanceM = Math.hypot(foot.x - car.x, foot.z - car.z)
  await board(page, trial, 'reboarded')
  checkTrial(trial)
  return trial
}

async function paddles(page, id) {
  const bar = page.locator('.sz-paddles[data-touch][data-active="true"]')
  const mode = bar.locator('[data-paddle="mode"]')
  const samples = []
  let start
  // Read both instruments. Their independent refresh rates can straddle
  // a tap, so both must settle before the next physical touch.
  for (const [key, expected] of [[null, 'D1'], ['down', 'M1'], ['up', 'M2'], ['mode', 'D1']]) {
    if (key) await bar.locator('[data-paddle="' + key + '"]').tap()
    await page.locator('.sz-drive-gear').filter({ hasText: expected }).waitFor()
    await mode.filter({ hasText: expected === 'D1' ? '自动' : expected }).waitFor()
    const { x, z, ...sample } = await mode.evaluate((el, id) => {
      const { x, z, driving } = window.__cityQA.read()
      const v = window.__cityQA.p0.read().vehicle
      if (!driving || v?.id !== id || v.condition !== 100) throw new Error('trial interrupted during paddle check')
      return { x, z, speed: v.speed, gear: v.gear, throttle: v.throttle, brake: v.brake, handbrake: v.handbrake,
        label: document.querySelector('.sz-drive-gear').innerText.trim(), mode: el.innerText.trim(),
        pressed: el.getAttribute('aria-pressed') }
    }, id)
    start ??= { x, z }
    samples.push({ ...sample, travelM: Math.hypot(x - start.x, z - start.z) })
  }
  checkPaddles(samples)
  return samples
}

async function hud(page, level, firstAt) {
  const root = page.locator('.sz-drive-hint')
  await root.locator('.sz-drive-condition').filter({ hasText: new RegExp('^' + level + '%$') }).waitFor()
  const result = await root.evaluate(el => {
    const gauge = el.querySelector('.sz-drive-summary > span')
    const health = gauge.querySelector('.sz-drive-condition')
    const speed = gauge.querySelector('.sz-drive-kph')
    const clock = gauge.querySelector('.sz-drive-repair')
    const warning = el.querySelector('.sz-drive-warning')
    function fits(line) {
      const range = document.createRange()
      range.selectNodeContents(line)
      const r = range.getBoundingClientRect()
      return line.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= visualViewport.width &&
        r.top >= 0 && r.bottom <= visualViewport.height &&
        r.height <= parseFloat(getComputedStyle(line).lineHeight) + 1 &&
        line.scrollWidth <= line.clientWidth + 1
    }
    return { at: performance.now(), gauge: gauge.innerText, warning: warning.innerText, text: el.innerText,
      fits: fits(gauge) && fits(health) && fits(speed) &&
        (!clock.textContent || fits(clock)) && (!warning.textContent || fits(warning)) }
  })
  const seconds = checkHud(result, level)
  if (level < 100) checkRepairClock(seconds, firstAt, result.at)
  return seconds
}

async function repair(page, id, firstAt) {
  await leave(page)
  const key = keys(page).getByRole('button', { name: /^上车.*检修中/ })
  await key.waitFor()
  const remaining = async () => {
    const sample = await key.evaluate(el => ({
      at: performance.now(), disabled: el.disabled, accent: el.hasAttribute('data-accent'),
      filter: getComputedStyle(el).filter, text: el.innerText,
    }))
    const seconds = repairSeconds(sample)
    checkRepairClock(seconds, firstAt, sample.at)
    return seconds
  }
  const first = await remaining()
  await page.waitForFunction(n => {
    const label = document.querySelector('.sz-touch-actions button[data-slot="car"]')?.innerText
    return Number(label?.match(/检修中\s*(\d+)/)?.[1]) < n
  }, first, { polling: 120 })
  const next = await remaining()
  assert.ok(next < first, 'repair countdown stalled')
  return { ...await captureSmoke(page, id, 0, true), seconds: [first, next] }
}

export async function trialRoute(page, viewport, step) {
  const car = await step('trial', () => boardTrial(page))
  await step('driving-controls', async () => ({
    ...await controls(page, viewport, true), paddles: await paddles(page, car.id),
    launch: await touchLaunch(page, car.id),
  }))
  await step('lowest-quality', () => lowQuality(page))
  let firstAt
  for (const level of [50, 30, 0]) {
    await step('damage-' + level, async () => {
      const at = await page.evaluate(async value => {
        const started = performance.now()
        await window.__cityQA.p0.damage(value)
        return started
      }, level)
      firstAt ??= at
      const seconds = await hud(page, level, firstAt)
      return { ...await captureSmoke(page, car.id, level), seconds }
    })
  }
  await step('parked-repair', () => repair(page, car.id, firstAt))
}
