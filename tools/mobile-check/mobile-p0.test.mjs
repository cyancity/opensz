import test from 'node:test'
import assert from 'node:assert/strict'
import { options } from './mobile-p0.mjs'
import { checkHud, checkPaddles, checkRepairClock, compareStable, inspectLayout, minimumGap, mobileTarget, phones, repairSeconds } from './mobile-contract.mjs'
import { impactVehicle, repairSeconds as vehicleSeconds, serviceVehicle, vehicleWarning } from '../../src/sz3/carCondition.js'
import { checkDraw, installDrawReader } from './smoke-draw.mjs'

test('serial phone targets keep the isolated QA query', () => {
  const config = options([])
  assert.deepEqual(config.modes, ['portrait','landscape'])
  assert.equal(config.url, 'http://127.0.0.1:51284/?map=sz&qa=1&profile=qa-mobile&touch=1&art=bc')
  assert.equal(mobileTarget(config.url), config.url)
  const custom = options(['landscape','http://localhost:5173/'], 'chrome')
  assert.equal(custom.url, config.url.replace('127.0.0.1:51284', 'localhost:5173'))
  assert.deepEqual(custom.modes, ['landscape'])
  assert.deepEqual(options([custom.url]).modes, config.modes)
  assert.equal(custom.channel, 'chrome')
  assert.throws(() => options(['toString']))
  assert.throws(() => options(['both', config.url, 'extra']))
})

test('reject remote, ambiguous and non-isolated URLs before launching', () => {
  for (const host of ['example.org','localhost.example','127.0.0.1@remote','x@localhost',
    '127.1','127.0.0.1:0','localhost:65536','localhost/path','localhost/#qa','localhost/?profile=main']) {
    assert.throws(() => mobileTarget('http://' + host))
  }
  assert.throws(() => mobileTarget(mobileTarget() + '&profile=qa-mobile'))
  assert.throws(() => mobileTarget(mobileTarget().replace('qa=1','qa=0')))
})

test('round key gaps include diagonals and pairs away from main key', () => {
  const circle = { x: 10, y: 20, w: 48 }
  const next = { x: 46, y: 68, w: 48 }
  assert.equal(minimumGap([circle, next]), 12)
  assert.throws(() => minimumGap([circle, next, { ...next, x: 105 }]), /gap/)
  assert.throws(() => minimumGap([circle]))
})

function portrait(mirror) {
  const box = (name, x, y, w, h = w) => ({
    name, x: mirror ? 375-x : x, y, w, h, visible: true, hit: true, enabled: true,
  })
  const buttons = ['交互','跳跃','动作','视角','锁定奔跑'].map((name,i) =>
    box(name, 320, 750-i*70, i ? 48 : 60))
  if (!mirror) buttons.push(box('对话', 320, 400, 48))
  return { ...phones.portrait, buttons, mirror: String(mirror),
    pad: box('pad', 135, 730, 112), zone: box('zone', 135, 630, 270, 364) }
}

test('context changes do not mask missing or shifted permanent keys and pad', () => {
  const inspect = m => inspectLayout(portrait(m), phones.portrait, false, m).stable
  const original = inspect(false)
  const reflected = inspect(true)
  compareStable(original, reflected, 375, true)
  compareStable(original, inspect(false), 375, false)
  reflected.find(b => b.name === 'pad').x -= 4
  assert.throws(() => compareStable(original, reflected, 375, true), /pad/)
  const layout = portrait(false)
  layout.buttons.splice(1, 1)
  assert.throws(() => inspectLayout(layout, phones.portrait, false, false), /跳跃/)
})

test('landscape driving includes all six accessible pedals and controls', () => {
  const box = (name, x, y, w = 56, h = w) => ({ name, x, y, w, h, visible: true, hit: true, enabled: true })
  const buttons = [box('油门', 782, 328, 76), box('刹车', 704, 328), box('手刹', 704, 260),
    box('喇叭', 782, 250), box('下车', 782, 182), box('视角', 636, 260)]
  const layout = { ...phones.landscape, buttons, mirror: 'false',
    pad: box('pad', 80, 310, 112), zone: box('zone', 190, 254, 380, 272) }
  const check = () => inspectLayout(layout, phones.landscape, true, false)
  assert.equal(check().gap, 12)
  buttons[4].hit = false
  assert.throws(check, /下车/)
  buttons[4].hit = true
  buttons[5].y = 380
  assert.throws(check, /视角/)
})

test('touch paddles must change the real gear and mode without moving or pressing pedals', () => {
  const rest = { speed:0, travelM:0, throttle:0, brake:0, handbrake:false }
  const auto = { ...rest, label:'D1', gear:1, mode:'自动', pressed:'false' }
  const manual = { ...rest, label:'M1', gear:1, mode:'M1', pressed:'true' }
  const up = { ...manual, label:'M2', gear:2, mode:'M2' }
  checkPaddles([auto, manual, up, auto])
  for (const bad of [{ label:'M1' }, { gear:1 }, { mode:'自动' }, { pressed:'false' }, { speed:.01 },
    { travelM:.001 }, { throttle:1 }, { brake:1 }, { handbrake:true }])
    assert.throws(() => checkPaddles([auto, manual, { ...up, ...bad }, auto]))
  assert.throws(() => checkPaddles([auto, manual, up]))
  assert.throws(() => checkPaddles([auto, manual, up, manual]))
})

test('touch HUD shows automatic repair, optional exit and a stationary vehicle', () => {
  const warning = vehicleWarning(0, true)
  const hud = { gauge: '车况 0% 24s · 0 km/h', warning, text: warning, fits: true }
  assert.equal(checkHud(hud, 0), 24)
  assert.equal(checkHud({ ...hud, gauge: '车况\n0% 24s0 km/h' }, 0), 24)
  for (const bad of [{ text: '按 F 下车' }, { warning: vehicleWarning(0, false) },
    { warning: '自动检修中' }, { warning: '可点下车' }, { warning: '车辆故障，点下车检修' },
    { gauge: '车况 0% 24s · 2 km/h' }, { gauge: '车况 0% 31s · 0 km/h' },
    { gauge: '车况 0% 0s · 0 km/h' }, { fits: false }])
    assert.throws(() => checkHud({ ...hud, ...bad }, 0))
  assert.throws(() => checkHud(hud, 30))
  for (const level of [50, 30]) {
    const part = { ...hud, gauge: '车况 ' + level + '% 28s · 40 km/h', warning: vehicleWarning(level, true) }
    assert.equal(checkHud(part, level), 28)
    assert.throws(() => checkHud({ ...part, warning: '' }, level))
    if (level === 30) assert.throws(() => checkHud({ ...part, gauge: '车况 30% 28s · 41 km/h' }, level))
  }
  assert.equal(checkHud({ ...hud, gauge: '车况 100% · 0 km/h', warning: '' }, 100), null)
  assert.throws(() => checkHud({ ...hud, gauge: '车况 100% 25s · 0 km/h' }, 100))
})

test('the 30-second repair check follows the first hit through more impacts and leaving the seat', () => {
  for (const stay of [false, true]) {
    const v = { condition:100, driving:true, vx:0, vz:0, speed:0 }
    const start = 1000
    for (const at of [start, 3000, 5000, 7000]) {
      assert.ok(impactVehicle(v, 40, at) > 0)
      checkRepairClock(vehicleSeconds(v, at), start, at)
    }
    assert.equal(v.condition, 0)
    v.driving = stay
    serviceVehicle(v, 7001)
    const remaining = vehicleSeconds(v, 7001)
    assert.equal(remaining, 24)
    checkRepairClock(remaining, start, 7001)
    checkRepairClock(remaining, start, 8001)
    for (const bad of [null, 0, 22, 26, 30, 31]) assert.throws(() => checkRepairClock(bad, start, 7001))
    assert.throws(() => checkRepairClock(30, start, start-1))
    serviceVehicle(v, 30999)
    assert.equal(v.condition, 0)
    checkRepairClock(vehicleSeconds(v, 30999), start, 30999)
    serviceVehicle(v, 31000)
    assert.equal(v.condition, 100)
    assert.equal(v.driving, stay)
    assert.equal(vehicleSeconds(v, 31000), 0)
    assert.throws(() => checkRepairClock(1, start, 31000))
  }
})

test('repair key is disabled, grey and counts down within the free repair period', () => {
  const key = { disabled: true, accent: false, filter: 'grayscale(1)', text: '检修中 25s' }
  assert.equal(repairSeconds(key), 25)
  for (const patch of [{ accent: true }, { disabled: false }, { text: '检修中 0s' },
    { text: '检修中 31秒' }, { filter: 'none' }])
    assert.throws(() => repairSeconds({ ...key, ...patch }))
})

test('GPU reader forwards calls, skips unrelated programs and clears previous samples', () => {
  class GL {
    POINTS = 0
    canvas = { isConnected: true }
    drawingBufferHeight = 390
    calls = 0
    drawArrays(...args) { this.calls++; return args }
    getParameter() { return this }
    getAttribLocation() { return this.attr }
    getVertexAttrib() { return this.components }
    getUniformLocation(program, name) { assert.equal(name, 'screen'); return this.location }
    getUniform(program, location) { assert.equal(location, 7); return this.value }
  }
  const win = { WebGL2RenderingContext: GL }
  installDrawReader(win)
  const reader = win.__mobileDraw, gl = new GL()
  const draw = (mode = 0) => gl.drawArrays(mode, 0, 30)
  assert.deepEqual(draw(), [0,0,30])
  reader.begin()
  gl.attr = -1
  draw()
  gl.attr = 0
  gl.components = 2
  gl.location = null
  draw()
  gl.location = 7
  draw(4)
  gl.components = 3
  draw()
  gl.components = 2
  assert.deepEqual(reader.read(), [])
  gl.value = 0
  draw()
  gl.value = 390
  draw()
  draw()
  assert.equal(gl.calls, 8)
  assert.deepEqual(reader.read().map(d => d.screen), [0,390])
  reader.begin()
  assert.deepEqual(reader.read(), [])
})

test('particle stats cannot pass with absent, stale-sized or zero GPU uniform', () => {
  const vehicle = { id: 'trial', condition: 0, particles: 30, opacity: .78, smoke: 'dense', ring: .2 }
  const sample = { screen: 320, bufferHeight: 320, count: 31 }
  const evidence = { state: { driving: false }, probe: { tier: 0, effects: 0, vehicle },
    draws: [sample, sample] }
  const verify = patch => checkDraw({ ...evidence, ...patch }, 'trial', 0, true)
  assert.equal(verify({}).screen, 320)
  for (const bad of [{ screen: 0 }, { screen: 390 }, { count: 3 }, { screen: 0, bufferHeight: 0 }])
    assert.throws(() => verify({ draws: [sample, { ...sample, ...bad }] }))
  assert.throws(() => verify({ draws: [] }))
  assert.throws(() => verify({ state: { driving: true } }))
  assert.throws(() => checkDraw(evidence, 'other', 0, true))
  for (const [level, smoke, particles] of [[50,'grey',10],[30,'black',20],[0,'dense',30]]) {
    const state = { driving: true, wear: 100-level }
    const probe = { tier: 0, effects: 0, vehicle: { ...vehicle, condition: level, smoke, particles } }
    checkDraw({ ...evidence, state, probe }, 'trial', level)
    probe.vehicle.particles--
    assert.throws(() => checkDraw({ ...evidence, state, probe }, 'trial', level))
  }
})
