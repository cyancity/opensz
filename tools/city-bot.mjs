// 从仓库根目录运行 node tools/city-bot.mjs，需预先启动本地服务。
// PowerShell 单轮复现：$env:CITY_SEED='42'; $env:CITY_ROUNDS='1'; node tools/city-bot.mjs
// CI 默认 8 轮，其他环境默认常驻。stdout 每轮一行 JSON，失败证据仅本地循环保留。
// CITY_CPU 为 Chromium 主线程减速倍数。CITY_PAUSE_MS 控制轮间休息。无并发页面。
import { createRequire } from 'node:module'
import { createHash, randomInt } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { performance } from 'node:perf_hooks'

const { chromium } = createRequire(import.meta.url)('playwright')
function option(name, fallback, min, max) {
  const raw = process.env['CITY_' + name]
  if (raw === undefined) return fallback
  const value = Number(raw)
  if (!raw.trim() || !Number.isInteger(value) || value < min || value > max)
    throw Error(`CITY_${name} must be an integer in [${min}, ${max}]`)
  return value
}
const ci = !/^(0|false|no|off|)$/i.test(process.env.CI || '')
const rounds = option('ROUNDS', ci ? 8 : 0, 0, Number.MAX_SAFE_INTEGER)
const base = option('SEED', randomInt(2 ** 32), 0, 0xffffffff)
const cpu = option('CPU', 1, 1, 20)
const rotate = option('ROTATE', 24, 1, 1000)
const pause = option('PAUSE_MS', 1500, 0, 60000)
const timeout = option('TIMEOUT_MS', 60000, 1000, 600000)
const port = option('PORT', 5173, 1, 65535)
const url = `http://127.0.0.1:${port}/?map=sz&qa=1&perf=1&profile=qa-bot`
const viewport = { width: 960, height: 540 }
const channel = process.env.CITY_CHANNEL || undefined // 默认 Playwright Chromium，可选 chrome
if (channel && channel !== 'chrome') throw Error('CITY_CHANNEL must be chrome or unset')
const shots = new URL('../inbox/city-bot-shots/', import.meta.url)
const now = () => performance.now()
const stop = new AbortController()
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    process.exitCode = signal === 'SIGINT' ? 130 : 143
    stop.abort()
  })
}

// 每个 seed 独立决定放置和按键。连续八轮覆盖所有组合，即使期间浏览器重启。
function scenario(seed) {
  const kind = seed & 1 ? 'walk' : 'car'
  const spot = ['curb', 'median', 'junction', 'plaza'][(seed >>> 1) & 3]
  let state = Math.imul(seed ^ (seed >>> 16), 0x9e3779b1)
  function next(n) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor(state / 2 ** 32 * n)
  }
  const [a, b] = next(2) ? ['a', 'd'] : ['d', 'a']
  // 每段为 [同时按住的键, 毫秒]。回退后再向另一侧尝试脱困。
  const plan = [
    ['w', 1400 + next(701)], ['w' + a, 1000 + next(651)],
    [kind === 'car' ? 'Space' : '', 450], ['s' + a, 1900 + next(501)],
    ['w' + b, 1800 + next(601)]
  ]
  return { seed, kind, spot, plan }
}

// 在页面逐帧检查，保留首个坏帧，Node 只低频拉取摘要。上下文关闭即释放。
function observe(car) {
  let first, last, fault, maxM = 0, frames = 0, lastFrame = performance.now()
  function frame() {
    try {
      const { x, z, yaw, speed, driving, fps, hp, wear, penetration, ready } = window.__cityQA.read()
      const t = performance.now()
      const n = v => Number.isFinite(v) ? Math.round(v * 1000) / 1000 : String(v)
      last = { x:n(x), z:n(z), yaw:n(yaw), speed:n(speed), driving, fps:n(fps),
        hp:n(hp), wear:n(wear), penetration, ready }
      frames++
      lastFrame = t
      first ??= last
      if (![x, z, yaw].every(Number.isFinite)) fault = 'nonfinite-position'
      else if (penetration === true) fault = 'penetration'
      else if (typeof penetration !== 'boolean') fault = 'bad-qa-data'
      else if (driving !== car) fault = 'wrong-mode'
      else if (!Number.isFinite(speed)) fault = 'nonfinite-speed'
      else {
        maxM = Math.max(maxM, Math.hypot(x - first.x, z - first.z))
        if (anchor) escapeM = Math.max(escapeM, Math.hypot(x - anchor.x, z - anchor.z))
        const draws = window.__szMetrics?.draws
        if (ready && Number.isFinite(fps) && fps > 0 && (draws == null || draws > 0)) good = t
        if (t - good > 2000) fault = 'not-rendered'
      }
    } catch {
      fault = 'qa-read-error'
    }
    if (!fault) requestAnimationFrame(frame)
  }
  let good = lastFrame, anchor, escapeM = 0
  frame()
  return (recover = false) => {
    if (recover) anchor = last
    return {
      first, last, frames, maxM: Math.round(maxM * 1000) / 1000,
      escapeM: anchor ? Math.round(escapeM * 1000) / 1000 : undefined,
      fault: fault || (performance.now() - lastFrame > 2500 ? 'not-rendered' : undefined)
    }
  }
}

function bounded(work, ms, signal) {
  let timer, cancel
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error('timeout')), ms)
    cancel = () => reject(Error('interrupted'))
    if (signal?.aborted) cancel()
    else signal?.addEventListener('abort', cancel, { once: true })
  })
  return Promise.race([work, limit]).finally(() => {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  })
}

let browser, uses = 0
async function retire() {
  const old = browser
  browser = undefined
  uses = 0
  if (!old) return
  try {
    await bounded(old.close(), 6000)
  } catch {
    // 关闭失去响应时让进程管理器重启，避免在旧进程旁不断拉新浏览器。
    if (old.isConnected()) {
      process.stderr.write('Chromium close timed out\n')
      process.exit(2)
    }
  }
}

// 限制内存、磁盘和日志长度。同类错误一小时内只截一次，重复轮次保留签名。
const seen = new Map()
let slot = 0
function summarize(row) {
  const key = [row.fault, row.fault === 'timeout' ? row.stage : '',
    row.errors?.[0]?.replace(/\b\d{4,}\b/g, '#'),
    ['stuck', 'penetration', 'wrong-mode', 'nonfinite-position'].includes(row.fault)
      ? row.kind + '/' + row.spot : '']
  row.id = createHash('sha256').update(JSON.stringify(key)).digest('hex').slice(0, 16)
  const prior = seen.get(row.id)
  if (prior && now() - prior.at < 3600000) {
    row.repeat = ++prior.count
    delete row.errors
    return false
  }
  if (seen.size >= 256) seen.delete(seen.keys().next().value)
  seen.set(row.id, { at: now(), count: 1 })
  return true
}

async function capture(page, row) {
  if (!page || page.isClosed()) {
    row.captureFailed = true
    return
  }
  try {
    const jpeg = await page.screenshot({ type: 'jpeg', quality: 75, timeout: 3000 })
    await mkdir(shots, { recursive: true })
    const name = 'failure-' + (slot++ % 64)
    await writeFile(new URL(name + '.jpg', shots), jpeg)
    row.shot = 'city-bot-shots/' + name + '.jpg'
    await writeFile(new URL(name + '.json', shots), JSON.stringify(row) + '\n')
  } catch {
    row.captureFailed = true
    seen.delete(row.id)
  }
}

async function run(index) {
  const start = now()
  const { seed, kind, spot, plan } = scenario((base + index) >>> 0)
  const row = { round: index + 1, seed, kind, spot, plan, port, cpu, timeout, channel }
  let context, page, done = false
  const errors = new Set()
  function note(type, message) {
    if (done || errors.size >= 4) return
    const text = String(message).split('\n')[0].replace(/[?#]\S*/g, '').slice(0, 180)
    errors.add(type + ' ' + text)
  }
  function stage(name) {
    if (done || stop.signal.aborted) throw Error('interrupted')
    row.stage = name
  }

  async function play() {
    stage('context')
    context = await browser.newContext({ viewport, deviceScaleFactor: 1,
      serviceWorkers: 'block', acceptDownloads: false })
    stage('page')
    const local = u => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(u).hostname)
    await context.route('**/*', route => local(route.request().url()) ? route.continue() : route.abort())
    if (context.routeWebSocket) await context.routeWebSocket('**/*', socket => {
      if (local(socket.url())) socket.connectToServer()
      else socket.close()
    })
    page = await context.newPage()
    stage('setup')
    page.on('pageerror', e => note('js', e.message))
    page.on('console', m => { if (m.type() === 'error') note('console', m.text()) })
    page.on('response', r => { if (r.status() >= 400) note('http', r.status() + ' ' + r.url()) })
    page.on('requestfailed', r => {
      const reason = r.failure()?.errorText
      if (reason !== 'net::ERR_ABORTED') note('request', reason + ' ' + r.url())
    })
    page.on('crash', () => { if (!done) row.fault = 'page-crash' })
    if (cpu > 1) {
      const cdp = await context.newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
    }
    stage('navigate')
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: Math.min(timeout, 35000) })
    stage('qa')
    await page.waitForFunction(() => typeof window.__cityQA?.place === 'function' &&
      typeof window.__cityQA?.read === 'function', null, { polling: 200, timeout: 20000 })
    stage('place')
    if (await page.evaluate(p => window.__cityQA.place(p), { seed, kind, spot }) !== true)
      throw Error('place rejected')
    stage('render')
    await page.waitForFunction(() => {
      const s = window.__cityQA.read()
      const c = document.querySelector('canvas[data-engine]') || document.querySelector('canvas')
      const draws = window.__szMetrics?.draws
      return s?.ready && s.fps > 0 && (draws == null || draws > 0) &&
        c?.width > 0 && c.height > 0 && c.clientWidth > 0 && c.clientHeight > 0
    }, null, { polling: 200, timeout: 15000 })
    stage('input')
    const monitor = await page.evaluateHandle(observe, kind === 'car')
    const held = new Set()
    async function keys(text) {
      const want = new Set(text === 'Space' ? ['Space'] : [...text])
      for (const k of held) if (!want.has(k)) {
        await page.keyboard.up(k)
        held.delete(k)
      }
      for (const k of want) if (!held.has(k)) {
        await page.keyboard.down(k)
        held.add(k)
      }
    }
    const inputStart = now()
    for (const [i, [chord, ms]] of plan.entries()) {
      if (done) return
      row.step = i
      if (chord.startsWith('s')) await monitor.evaluate(read => read(true))
      await keys(chord)
      const until = now() + ms
      do {
        await sleep(Math.min(200, Math.max(0, until - now())))
        if (done) return
        const sample = await monitor.evaluate(read => read())
        if (done) return
        Object.assign(row, sample, { inputMs: Math.round(now() - inputStart) })
        if (row.fault) return
      } while (now() < until)
    }
    await keys('')
    // 全程最大位移而非首尾距离，避免将绕回原地判为卡住。
    if (row.maxM < 0.35 || (kind === 'car' && row.escapeM < 0.35)) row.fault = 'stuck'
  }

  try {
    stage('launch')
    if (!browser?.isConnected()) {
      browser = await chromium.launch({ headless: true, channel, timeout: Math.min(20000, timeout),
        handleSIGINT: false, handleSIGTERM: false, args: ['--disable-background-networking',...(channel ? ['--enable-gpu'] : ['--enable-unsafe-swiftshader'])] })
      uses = 0
    }
    row.browser = browser.version()
    uses++
    const left = timeout - (now() - start)
    if (left <= 0) throw Error('timeout')
    await bounded(play(), left, stop.signal)
  } catch (e) {
    const timed = e.name === 'TimeoutError' || e.message === 'timeout'
    row.fault ||= stop.signal.aborted ? 'interrupted'
      : timed && row.stage === 'render' ? 'not-rendered'
      : timed && row.stage === 'qa' ? 'qa-missing'
      : timed ? 'timeout' : 'error'
    if (!timed) note(row.stage, e.message)
  } finally {
    done = true
    row.ms = Math.round(now() - start)
    if (errors.size) {
      row.errors = [...errors]
      row.fault ||= 'page-error'
    }
    row.ok = !row.fault
    if (!row.ok && !stop.signal.aborted && summarize(row)) await capture(page, row)
    let recycle = uses >= rotate || (!row.ok && !['stuck', 'penetration', 'page-error'].includes(row.fault))
    if (context) {
      try { await bounded(context.close(), 4000) }
      catch { recycle = true }
    }
    if (recycle) await retire()
  }
  return row
}

let streak = 0
try {
  for (let i = 0; !stop.signal.aborted && (!rounds || i < rounds); i++) {
    const row = await run(i)
    if (!process.stdout.write(JSON.stringify(row) + '\n')) await once(process.stdout, 'drain')
    if (!row.ok) process.exitCode ||= 1
    if (rounds && i + 1 >= rounds) break
    streak = row.ok ? 0 : Math.min(streak + 1, 6)
    const delay = streak ? Math.max(pause, Math.min(30000, 500 * 2 ** streak)) : pause
    await sleep(delay, undefined, { signal: stop.signal }).catch(() => {})
  }
} finally {
  await retire()
}
