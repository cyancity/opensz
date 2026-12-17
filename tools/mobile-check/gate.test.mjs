import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { gateOptions, runGate } from './gate.mjs'

const sound = { width: 60, hit: true, before: 100, after: 32, restored: 100 }
const hold = {
  speed: 0, travelM: 0, gear: 1, label: 'D1', throttle: 1, brake: 1, handbrake: false,
  launchHold: 1.25, launchReady: false, launchDrive: 0, badge: 'false', tach: 'hold',
  visible: true, progress: 1.2, max: 2, readout: '1.2 / 2 s', message: '弹射蓄力 · 油门 + 脚刹 2 秒',
}
const launch = {
  hold,
  ready: { ...hold, launchHold: 2, launchReady: true, badge: 'true', tach: 'ready', engineRpm: 4000,
    progress: 2, readout: '2.0 / 2 s', message: '弹射 READY · 保持油门，松脚刹' },
  released: { ...hold, throttle: 0, brake: 0, launchHold: 0, tach: '', visible: false,
    progress: 0, readout: '', message: '' },
}

function output(mode, voice = sound) {
  const lines = ['entry', 'fullscreen', 'sound-settings', 'walking-controls', 'trial', 'driving-controls',
    'lowest-quality', 'damage-50', 'damage-30', 'damage-0', 'parked-repair']
  const smoke = ['grey', 'black', 'dense', 'dense']
  const id = 'gpt-992-gt3'
  const boarded = { driving: true, id, condition: 100 }
  const evidence = {
    entry: { spawnNearestM: 2 },
    'sound-settings': voice,
    'driving-controls': { launch, paddles: ['D1','M1','M2','D1'].map(label => ({
      label, gear: Number(label[1]), mode: label === 'D1' ? '自动' : label,
      pressed: String(label !== 'D1'), speed: 0, travelM: 0, throttle: 0, brake: 0, handbrake: false,
    })) },
    trial: { id, arrivalMs: 350, icon: true, iterations: 3, durationMs: 1000, hit: true,
      boarded, exited: { ...boarded, driving: false, penetration: false }, reboarded: boarded, exitDistanceM: 2 },
  }
  const stdout = lines.map((step, i) =>
    JSON.stringify({ mode: smoke[i - 7] ?? mode, step, elapsedMs: i, ...evidence[step] })).join('\r\n')
  return { stdout: stdout + '\r\n', stderr: '', error: null }
}

function fixture() {
  const events = []
  const server = {
    environments: { client: { async warmupRequest() {}, async waitForRequestsIdle() {} } },
    httpServer: { address: () => ({ address: '127.0.0.1', port: 59231 }) },
    async listen() { events.push('listen') },
    async close() { events.push('close') },
  }
  const deps = {
    env: { CITY_CHANNEL: 'chrome', OPENSZ_SERVICES: '1' },
    async createServer(config) {
      events.push(config)
      return server
    },
    execute(exe, args, options, callback) {
      const mode = args[2]
      events.push(mode)
      callback(null, output(mode).stdout, '')
    },
  }
  return { deps, events, server }
}

test('CI removes Chrome selection, keeps Playwright browser path and cannot skip a phone', () => {
  const env = { CITY_CHANNEL: 'chrome', city_channel: 'chrome', PLAYWRIGHT_BROWSERS_PATH: 'cache' }
  assert.equal(gateOptions([], env).channel, 'chrome')
  const ci = gateOptions(['--ci'], env)
  assert.equal(ci.channel, 'chromium')
  assert.deepEqual(ci.childEnv, { PLAYWRIGHT_BROWSERS_PATH: 'cache', OPENSZ_SERVICES: '0' })
  assert.equal(env.CITY_CHANNEL, 'chrome')
  assert.throws(() => gateOptions([], { CITY_CHANNEL: 'other' }))
  for (const args of [['portrait'], ['--ci', '--ci'], ['--ci', 'http://localhost/']]) {
    assert.throws(() => gateOptions(args, env), /usage/)
  }
})

test('runner gets the real script, isolated server URL, bounded runtime and Chromium in CI', async () => {
  const { deps } = fixture()
  const calls = []
  deps.execute = (exe, args, options, callback) => {
    calls.push({ exe, args, options })
    callback(null, output(args[2]).stdout, '')
  }
  const report = await runGate(['--ci'], deps)
  assert.equal(report.ok, true)
  assert.equal(calls.length, 2)
  for (const [i, { exe, args, options }] of calls.entries()) {
    assert.equal(exe, process.execPath)
    assert.deepEqual(args, ['--v8-pool-size=1', fileURLToPath(new URL('./mobile-p0.mjs', import.meta.url)),
      ['portrait', 'landscape'][i], 'http://127.0.0.1:59231/'])
    assert.deepEqual(options.env, { OPENSZ_SERVICES: '0' })
    assert.equal(options.timeout, 125_000)
    assert.equal(options.killSignal, 'SIGKILL')
    assert.ok(!options.shell)
  }
})

test('one private server, serial phones, separate orientation and smoke evidence', async () => {
  const { deps, events } = fixture()
  deps.execute = (exe, args, options, callback) => {
    const mode = args[2]
    events.push(mode)
    queueMicrotask(() => {
      events.push(mode + ' done')
      callback(null, output(mode).stdout, '')
    })
  }
  const report = await runGate(['--ci'], deps)
  assert.equal(report.ok, true, report.error)
  assert.deepEqual(events[0].server, {
    host: '127.0.0.1', port: 0, strictPort: true, open: false, cors: false,
    hmr: false, ws: false, watch: null,
  })
  assert.equal(events[0].envDir, false)
  assert.deepEqual(events[0].optimizeDeps.entries, ['index.html'])
  assert.deepEqual(events.slice(1), ['listen', 'portrait', 'portrait done',
    'landscape', 'landscape done', 'close'])
  assert.deepEqual(report.results.map(r => r.mode), ['portrait', 'landscape'])
  assert.deepEqual(report.results.map(r => r.viewport), [
    { width: 375, height: 812 }, { width: 844, height: 390 },
  ])
  assert.equal(report.results[1].steps[7].mode, 'grey')
  assert.equal(report.results[0].steps[0].spawnNearestM, 2)
  assert.equal(report.results[1].steps[4].reboarded.id, 'gpt-992-gt3')
  assert.equal(report.results[1].steps[2].step, 'sound-settings')
})

test('a successful child must prove a usable voice slider, real change and exact restoration', async () => {
  for (const patch of [{ width: 0 }, { width: 59.99 }, { width: '60' }, { hit: false },
    { before: undefined }, { after: undefined }, { after: 100 }, { after: 0 },
    { before: 40, after: 40, restored: 40 }, { restored: 99 }]) {
    const { deps } = fixture()
    deps.execute = (exe, args, options, callback) => {
      const mode = args[2]
      callback(null, output(mode, mode === 'landscape' ? { ...sound, ...patch } : sound).stdout, '')
    }
    const report = await runGate([], deps)
    assert.equal(report.ok, false)
    assert.deepEqual(report.results.map(r => r.ok), [true, false])
  }
})

test('a successful child cannot skip spawn, cue, reboarding or touch paddle evidence', async () => {
  for (const field of ['spawnNearestM', 'icon', 'exited', 'reboarded', 'paddles', 'launch', 'launchHold']) {
    const { deps } = fixture()
    deps.execute = (exe, args, options, callback) => {
      const { stdout } = output(args[2])
      callback(null, args[2] === 'portrait' ? stdout.replace('"' + field + '"', '"omitted"') : stdout, '')
    }
    const report = await runGate([], deps)
    assert.equal(report.ok, false, field)
    assert.deepEqual(report.results.map(r => r.ok), [false, true])
  }
})

test('failed exit or timeout keeps evidence and still checks the second viewport', async () => {
  for (const error of [{ code: 1 }, { killed: true, signal: 'SIGKILL' }]) {
    const { deps, events } = fixture()
    deps.execute = (exe, args, options, callback) => {
      const mode = args[2]
      callback(mode === 'portrait' ? error : null, output(mode).stdout, 'browser failed')
    }
    const report = await runGate([], deps)
    assert.equal(report.ok, false)
    assert.deepEqual(report.results.map(r => r.ok), [false, true])
    assert.equal(report.results[0].steps.length, 11)
    assert.equal(report.results[0].stderr, 'browser failed')
    assert.equal(events.at(-1), 'close')
  }
})

test('an empty, truncated, reordered, wrong-orientation or corrupt success fails closed', async () => {
  const { stdout } = output('portrait')
  for (const bad of ['', stdout.split('parked-repair')[0], stdout.replace('entry', 'trial'),
    output('landscape').stdout, stdout + '{}', stdout.replace(/[^\n]+\r\n$/, '')]) {
    const { deps } = fixture()
    deps.execute = (exe, args, options, callback) => callback(null, bad, '')
    const report = await runGate([], deps)
    assert.equal(report.ok, false)
    assert.ok(report.results[0].error)
  }
})

test('listen failure, non-loopback binding and runner exception all close Vite', async () => {
  for (const fault of ['listen', 'address', 'run']) {
    const { deps, server, events } = fixture()
    const fail = () => { throw new Error(fault) }
    if (fault === 'listen') server.listen = fail
    if (fault === 'address') server.httpServer.address = () => ({ address: '0.0.0.0', port: 59231 })
    if (fault === 'run') deps.execute = fail
    const report = await runGate([], deps)
    assert.equal(report.ok, false)
    assert.ok(report.error)
    assert.deepEqual(report.results, [])
    assert.equal(events.at(-1), 'close')
  }
})

test('cancellation stops the sequence and closes the server', async () => {
  const { deps, events } = fixture()
  const controller = new AbortController()
  deps.execute = (exe, args, options, callback) => {
    assert.equal(options.signal, controller.signal)
    events.push(args[2])
    controller.abort(new Error('SIGTERM'))
    callback(null, output(args[2]).stdout, '')
  }
  const report = await runGate([], { ...deps, signal: controller.signal })
  assert.equal(report.ok, false)
  assert.equal(report.error, 'SIGTERM')
  assert.deepEqual(events.slice(1), ['listen', 'portrait', 'close'])
})

test('slow creation is bounded and a late instance closes without listening', async () => {
  const { deps, server, events } = fixture()
  const pending = Promise.withResolvers()
  const report = await runGate([], { ...deps, startMs: 5, createServer: () => pending.promise })
  assert.equal(report.ok, false)
  assert.match(report.error, /startup timed out/)
  pending.resolve(server)
  await pending.promise
  assert.deepEqual(events, ['close'])
})

test('a stuck or failed shutdown invalidates successful checks', async () => {
  for (const close of [() => new Promise(() => {}), async () => { throw new Error('failed') }]) {
    const { deps, server } = fixture()
    server.close = close
    const report = await runGate([], { ...deps, closeMs: 5 })
    assert.equal(report.ok, false)
    assert.match(report.closeError, /shutdown timed out|failed/)
    assert.deepEqual(report.results.map(r => r.ok), [true, true])
  }
})
test('the mobile gate warms the actual module graph before Chrome and checks both orientations',async()=>{
  const {deps,server,events}=fixture()
  server.environments.client={
    async warmupRequest(module){events.push(module)},
    async waitForRequestsIdle(){events.push('ready')},
  }
  const result=await runGate([],deps)
  assert.equal(result.ok,true)
  assert.deepEqual(events.slice(1,7),['listen','/src/main.jsx','/src/sz3/StreetGame.jsx',
    '/src/perf/DisplaySettings.jsx','ready','portrait'])
})

test('preparation failures fail the gate and close the loopback listener',async()=>{
  const {deps,server,events}=fixture()
  server.environments.client.waitForRequestsIdle=async()=>{throw Error('compile failed')}
  const result=await runGate([],deps)
  assert.equal(result.ok,false)
  assert.equal(result.error,'compile failed')
  assert.deepEqual(events.slice(1),['listen','close'])
})
