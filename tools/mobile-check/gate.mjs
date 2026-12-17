// node --v8-pool-size=1 tools/mobile-check/gate.mjs [--ci] > mobile-p0.json
// stdout is one JSON report, including on failure. No pre-existing dev server needed.
import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { qaGraph, prepareStreet } from '../qa-startup.mjs'
import { options } from './mobile-p0.mjs'
import { checkSound } from './sound-settings.mjs'
import { checkLaunch } from './launch.mjs'
import { checkPaddles, checkSpawn, checkTrial, phones } from './mobile-contract.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const runner = fileURLToPath(new URL('./mobile-p0.mjs', import.meta.url))
const host = '127.0.0.1'
const steps = ['entry', 'fullscreen', 'sound-settings', 'walking-controls', 'trial', 'driving-controls',
  'lowest-quality', 'damage-50', 'damage-30', 'damage-0', 'parked-repair']

export function gateOptions(args, env) {
  if (args.length && (args.length !== 1 || args[0] !== '--ci')) {
    throw new Error('usage: node tools/mobile-check/gate.mjs [--ci]')
  }
  const childEnv = { ...env, OPENSZ_SERVICES: '0' }
  if (args.includes('--ci')) {
    // Windows environment variable names are case insensitive.
    for (const key of Object.keys(childEnv)) {
      if (key.toUpperCase() === 'CITY_CHANNEL') delete childEnv[key]
    }
  }
  const { modes, channel } = options(['both'], childEnv.CITY_CHANNEL)
  return { modes, channel: channel ?? 'chromium', childEnv }
}

function runPhone(mode, url, env, signal, execute) {
  // Keep the runner's own 110/118 s deadlines and browser cleanup intact.
  return new Promise(resolve => {
    execute(process.execPath, ['--v8-pool-size=1', runner, mode, url], {
      cwd: root, env, signal, windowsHide: true, encoding: 'utf8',
      timeout: 125_000, killSignal: 'SIGKILL', maxBuffer: 256 * 1024,
    }, (error, stdout, stderr) => resolve({ error, stdout, stderr }))
  })
}

function evidence(mode, { error, stdout, stderr }) {
  const result = { mode, viewport: phones[mode], steps: [], ok: false }
  if (stderr.trim()) result.stderr = stderr.trim().slice(-2000)
  try {
    for (const line of stdout.split(/\r?\n/)) {
      if (!line.trim()) continue
      const item = JSON.parse(line)
      // Smoke records use mode for smoke colour. The parent owns orientation.
      const smoke = item.step?.startsWith('damage-') || item.step === 'parked-repair'
      if (result.steps.length >= steps.length || item.step !== steps[result.steps.length] ||
          (!smoke && item.mode !== mode)) {
        throw new Error('unexpected evidence at step ' + (result.steps.length + 1))
      }
      if (item.step === 'entry') checkSpawn(item.spawnNearestM)
      if (item.step === 'sound-settings') checkSound(item)
      if (item.step === 'trial') checkTrial(item)
      if (item.step === 'driving-controls') {
        checkPaddles(item.paddles)
        checkLaunch(item.launch)
      }
      result.steps.push(item)
    }
    if (result.steps.length !== steps.length) throw new Error('missing step ' + steps[result.steps.length])
    result.ok = !error
  } catch (problem) {
    result.error = problem.message
  }
  if (error) {
    result.exitCode = error.code ?? null
    result.signal = error.signal ?? null
    result.error = error.killed ? 'runner killed or timed out' : 'runner failed'
  }
  return result
}

async function bounded(task, ms, stage, signal) {
  let timer, cancel
  try {
    return await Promise.race([task, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(stage + ' timed out')), ms)
      cancel = () => reject(signal.reason)
      if (signal?.aborted) cancel()
      else signal?.addEventListener('abort', cancel, { once: true })
    })])
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

async function viteServer(config) {
  // Also fail closed when called outside the CLI with local services enabled.
  if (process.env.OPENSZ_SERVICES === '1') throw new Error('disable OPENSZ_SERVICES for the gate')
  const { createServer } = await import('vite')
  return createServer(config)
}

export async function runGate(args, {
  createServer = viteServer, execute = execFile, signal, env = process.env,
  startMs = 45_000, closeMs = 8000,
} = {}) {
  const report = { ok: false, results: [] }
  let server, closing = false
  try {
    const { channel, childEnv, modes } = gateOptions(args, env)
    report.channel = channel
    signal?.throwIfAborted()
    const start = async () => {
      const instance = await createServer({
        root, ...qaGraph(), envDir: false, logLevel: 'silent', clearScreen: false,
        server: { host, port: 0, strictPort: true, open: false, cors: false,
          hmr: false, ws: false, watch: null },
      })
      // If creation finishes after cancellation, never open a listener.
      if (closing) return instance.close()
      server = instance
      await server.listen()
      const address = server.httpServer?.address()
      if (address?.address !== host || !Number.isInteger(address.port) || address.port <= 0) {
        throw new Error('expected a private IPv4 loopback listener')
      }
      await prepareStreet(server)
      return 'http://' + host + ':' + address.port + '/'
    }
    const url = await bounded(start(), startMs, 'Vite startup', signal)
    for (const mode of modes) {
      signal?.throwIfAborted()
      const output = await runPhone(mode, url, childEnv, signal, execute)
      report.results.push(evidence(mode, output))
    }
    signal?.throwIfAborted()
    report.ok = report.results.every(result => result.ok)
  } catch (error) {
    report.error = error.message
  } finally {
    closing = true
    if (server) {
      try {
        await bounded(server.close(), closeMs, 'Vite shutdown')
      } catch (error) {
        report.closeError = error.message
        report.ok = false
      }
    }
  }
  return report
}

async function main() {
  // vite.config.js reads this at module evaluation, before resolving overrides.
  process.env.OPENSZ_SERVICES = '0'
  process.env.OPENSZ_DIALOGUE = '0'
  const controller = new AbortController()
  const { signal } = controller
  let reported = false
  function finish(report) {
    if (reported) return
    reported = true
    if (signal.aborted) {
      report.ok = false
      report.error = signal.reason.message
    }
    if (!report.ok) process.exitCode ||= 1
    writeFileSync(1, JSON.stringify(report) + '\n')
  }
  function stop(reason, code) {
    if (signal.aborted) return
    process.exitCode = code
    controller.abort(new Error(reason))
    setTimeout(() => process.exit(code), 10_000).unref()
  }
  process.once('SIGINT', () => stop('SIGINT', 130))
  process.once('SIGTERM', () => stop('SIGTERM', 143))
  // Vite can exit directly on SIGTERM. Still return a failing report.
  process.once('exit', () => {
    if (reported) return
    controller.abort(new Error('gate stopped before completion'))
    finish({ ok: false })
  })
  const deadline = setTimeout(() => stop('gate timed out', 1), 310_000)
  try {
    finish(await runGate(process.argv.slice(2), { signal }))
  } finally {
    clearTimeout(deadline)
    // A timed-out Vite operation may still own handles after close().
    setTimeout(() => process.exit(process.exitCode || 0), 1000).unref()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
