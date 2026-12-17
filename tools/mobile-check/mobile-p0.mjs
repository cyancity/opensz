// node --v8-pool-size=1 tools/mobile-check/mobile-p0.mjs [both|portrait|landscape] [http://localhost:5173/]
// Use CITY_CHANNEL=chrome for a local Chrome installation. The dev server must already be running.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { checkSpawn, mobileTarget, phones } from './mobile-contract.mjs'
import { controls, fullscreen } from './phone-controls.mjs'
import { soundSettings } from './sound-settings.mjs'
import { installDrawReader } from './smoke-draw.mjs'
import { trialRoute } from './trial-route.mjs'

export function options(args, channel) {
  const [mode = 'both', base] = args.length === 1 && args[0].startsWith('http://') ? ['both', args[0]] : args
  assert.ok(args.length <= 2 && (mode === 'both' || Object.hasOwn(phones, mode)),
    'usage: mobile-p0.mjs [both|portrait|landscape] [http://127.0.0.1:PORT/]')
  assert.ok(!channel || channel === 'chrome', 'CITY_CHANNEL must be chrome or unset')
  return { modes: mode === 'both' ? Object.keys(phones) : [mode],
    url: mobileTarget(base), channel: channel || undefined }
}

async function localPage(browser, viewport, url) {
  const context = await browser.newContext({
    viewport, screen: viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1,
    serviceWorkers: 'block', acceptDownloads: false, reducedMotion: 'no-preference',
  })
  const origin = new URL(url).origin
  await context.route('**/*', route => {
    const request = route.request()
    const target = new URL(request.url())
    if (target.origin !== origin || !['GET','HEAD'].includes(request.method()) ||
        (request.isNavigationRequest() && target.href !== url)) return route.abort()
    return route.continue()
  })
  // Keep the Vite client idle throughout the run.
  await context.routeWebSocket('**/*', ws => {
    const target = new URL(ws.url())
    if (target.origin === origin.replace('http:', 'ws:') && target.pathname === '/') {
      ws.send('{"type":"connected"}')
    } else return ws.close()
  })
  await context.addInitScript(installDrawReader)
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  return page
}

async function enter(page, url) {
  const response = await page.goto(url, { waitUntil: 'commit', timeout: 15000 })
  assert.ok(response?.ok() && page.url() === url, 'expected local QA page')
  await page.waitForFunction(() => window.__cityQA?.read()?.ready, null,
    { timeout: 40000, polling: 200 })
  assert.equal(page.url(), url)
  await page.locator('.sz-touch-stick').waitFor()
  const status = await page.evaluate(() => {
    const qa = window.__cityQA
    return { driving: qa.read().driving, art: qa.p0?.read()?.art?.preset,
      damage: typeof qa.p0?.damage, webgl: !!window.__mobileDraw }
  })
  assert.deepEqual(status, { driving: false, art: 'bc', damage: 'function', webgl: true })
  assert.equal(await page.locator('dialog[open]:visible,[aria-modal="true"]:visible').count(), 0)
  // People may publish the first spawn sample after the QA ready flag.
  await page.waitForFunction(() => window.__cityQA.p0.read().spawnNearestM !== undefined)
  const spawnNearestM = await page.evaluate(() => window.__cityQA.p0.read().spawnNearestM)
  checkSpawn(spawnNearestM)
  return { spawnNearestM }
}

async function run(mode, { url, channel }) {
  const viewport = phones[mode]
  const start = performance.now()
  let browser, active = 'launch', expired = false
  let pageErrors = 0
  async function step(name, fn) {
    active = name
    const result = await fn()
    assert.equal(pageErrors, 0, 'uncaught page error')
    console.log(JSON.stringify({ mode, step: name, elapsedMs: Math.round(performance.now()-start), ...result }))
    return result
  }
  // Include startup and teardown in the per-orientation budget. Interrupt even
  // an unresolved page.evaluate fixture; reserve time for browser cleanup.
  const deadline = setTimeout(() => {
    expired = true
    browser?.close().catch(() => {})
  }, 110000)
  const stop = setTimeout(() => {
    console.error(mode, active, 'exceeded mobile check budget')
    process.exit(1)
  }, 118000)
  try {
    const { chromium } = await import('playwright')
    browser = await chromium.launch({ channel, headless: true, timeout: 15000,
      args: ['--enable-gpu','--disable-background-networking','--num-raster-threads=1',
        '--renderer-process-limit=2','--js-flags=--single-threaded-gc'] })
    const page = await localPage(browser, viewport, url)
    page.on('pageerror', () => { pageErrors++ })
    await step('entry', () => enter(page, url))
    await step('fullscreen', () => fullscreen(page))
    await step('sound-settings', () => soundSettings(page))
    await step('walking-controls', () => controls(page, viewport, false))
    await trialRoute(page, viewport, step)
    assert.equal(page.url(), url)
  } catch (error) {
    const reason = expired ? 'time budget exceeded' : error.message.split('\n').slice(0, 5).join(' ')
    throw new Error(mode + ' / ' + active + ' / ' + reason.slice(0, 400))
  } finally {
    try { await browser?.close() } finally {
      clearTimeout(deadline)
      clearTimeout(stop)
    }
  }
  assert.ok(!expired, mode + ' exceeded mobile check budget')
}

async function main() {
  const config = options(process.argv.slice(2), process.env.CITY_CHANNEL)
  for (const mode of config.modes) {
    try { await run(mode, config) } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
