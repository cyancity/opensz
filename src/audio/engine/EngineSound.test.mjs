import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EngineSound } from './EngineSound.js'
import { ENGINE_PROFILES } from './profiles.js'

const flush = () => new Promise(resolve => setImmediate(resolve))
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} ≠ ${expected}`)

function param() {
  return {
    value: 0, ramps: [],
    setTargetAtTime(value, at, tau) { this.value = value; this.tau = tau },
    setValueAtTime(value, at) { this.value = value; this.initial = [value, at] },
    linearRampToValueAtTime(value, at) { this.ramps.push([value, at]) },
    exponentialRampToValueAtTime() {}, cancelScheduledValues() {},
  }
}

function setup(t, id = 'gt3-arrow') {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    requests.push({ url, signal })
    return { ok: true, arrayBuffer: async () => url }
  })
  const node = kind => ({
    kind, gain: param(), frequency: param(), Q: param(), playbackRate: param(),
    connect(out) { this.out = out }, disconnect() { this.out = null },
    start() { this.started = true }, stop(at = 0) { this.stopAt = at },
    setPeriodicWave() {},
  })
  const ctx = {
    currentTime: 2, sampleRate: 8000, state: 'running', destination: {},
    createGain: () => node('gain'), createOscillator: () => node('osc'),
    createBiquadFilter: () => node('filter'), createWaveShaper: () => node('shape'),
    createBufferSource: () => node('src'), createPeriodicWave: () => ({}),
    createBuffer: (_, n, sr) => ({ duration: n / sr, getChannelData: () => new Float32Array(n) }),
    decodeAudioData: async url => ({ url, duration: 1 }),
  }
  const engine = new EngineSound(ctx, id, { positional: false })
  t.after(() => { engine.dispose(); t.mock.timers.tick(1500) })
  return { engine, ctx, requests }
}

test('慢回火不占用主循环，独立补齐到当前收油声部，不重建播放节点', async t => {
  const { engine, ctx, requests } = setup(t)
  const slow = Promise.withResolvers()
  const decode = ctx.decodeAudioData
  ctx.decodeAudioData = url => url.endsWith('pop3.ogg') ? slow.promise : decode(url)
  const loading = engine.load()
  engine.start()
  const fx = engine._coastFx
  const setPops = t.mock.method(fx, 'setPops')
  assert.equal(await Promise.race([loading, flush()]), engine)
  assert.equal(requests.length, 11)
  assert.ok(engine.useSamples)
  assert.equal(engine.slots.size, 8)
  assert.equal(engine.popsBuffers.length, 2)
  const first = engine.slots.get('0_on')
  const pop = { duration: 0.2 }
  slow.resolve(pop)
  await flush()
  assert.equal(engine.popsBuffers.length, 3)
  assert.ok(setPops.mock.calls.at(-1).arguments[0].includes(pop))
  assert.equal(engine.slots.get('0_on'), first)
  assert.equal(engine._coastFx, fx)
})

for (const id of ['evija-ev', 'modely-ev']) test(id + ' 只读三段，接续时保留电机变调和低速提示', async t => {
  const { engine, requests } = setup(t, id)
  const loading = engine.load()
  engine.start()
  engine.update({ rpm: 3000, speed: 12, throttle: 0.5, dt: 0.1 })
  await loading
  assert.deepEqual(requests.map(r => r.url.split('/').at(-1)).sort(), ['avas.ogg', 'run_0.ogg', 'run_1.ogg'])
  assert.equal(engine.popsBuffers.length, 0)
  assert.equal(engine._coastFx, null)
  assert.equal(engine.slots.size, 3)
  close(engine.slots.get('run_0').src.playbackRate.value, 3000 / engine.profile.revHz[0])
  close(engine.slots.get('run_0').gain.gain.value, 0.675)
  close(engine.slots.get('avas').gain.gain.value, engine.profile.avas.gain * 0.6)
  engine.update({ rpm: 8000, speed: 40 })
  assert.equal(engine.slots.get('avas').gain.gain.value, 0)
  const gain = key => engine.slots.get(key).gain.gain.value
  engine.update({rpm:0, speed:0, throttle:1})
  assert.equal(gain('run_0') + gain('run_1'), 0)
  assert.ok(gain('avas') > 0 && gain('avas') < .15)
  engine.update({rpm:2400, speed:-12, throttle:.4})
  const reverse = [gain('run_0'),gain('avas')]
  engine.update({rpm:2400, speed:12, throttle:.4})
  assert.deepEqual(reverse, [gain('run_0'),gain('avas')])
  const [lo,hi] = engine.profile.revHz
  for(const t of [0,.15,.5,.88,1]){
    engine.update({rpm:lo+(hi-lo)*t,speed:99,throttle:.8})
    close(Math.hypot(gain('run_0'),gain('run_1')),.35+.65*.8)
    assert.equal(gain('avas'),0)
  }
})

test('接续直接使用当前声部参数，等功率包络无需下一帧，结束后只释放旧振荡器', async t => {
  const { engine, ctx } = setup(t)
  const loading = engine.load()
  engine.start()
  const { nodes } = engine.fallback
  const osc = nodes.filter(n => n.kind === 'osc')
  const outgoing = nodes.find(n => n.out === engine._ignition)
  engine.update({ rpm: 1800, throttle: 1, dt: 0.1 })
  await loading
  assert.equal(engine.fallback, null)
  const slot = engine.slots.get('1_on')
  close(slot.src.playbackRate.value, 0.6)
  close(slot.gain.gain.value, engine.profile.volByBand[1])
  assert.equal(engine.slots.get('0_on').gain.gain.value, 0)
  const incoming = slot.gain.out
  assert.equal(incoming.out, engine._ignition)
  assert.deepEqual(outgoing.gain.initial, [1, ctx.currentTime])
  assert.deepEqual(incoming.gain.initial, [0, ctx.currentTime])
  const up = incoming.gain.ramps, down = outgoing.gain.ramps
  assert.ok(up.length > 2 && up.length === down.length)
  for (const [i, [gain, at]] of up.entries()) {
    assert.equal(at, down[i][1])
    assert.ok(at > (up[i - 1]?.[1] ?? ctx.currentTime))
    close(gain ** 2 + down[i][0] ** 2, 1)
  }
  assert.equal(up.at(-1)[0], 1)
  assert.equal(down.at(-1)[0], 0)
  assert.ok(osc.every(o => o.stopAt === up.at(-1)[1] && o.out))
  osc[0].onended()
  assert.ok(nodes.every(n => n.out === null))
  assert.equal(slot.src.out, slot.gain)
})

test('停机取消主音和回火，重启只补缺项，旧解码不得覆盖新声部', async t => {
  const { engine, requests, ctx } = setup(t)
  const late = Promise.withResolvers()
  const decode = ctx.decodeAudioData
  ctx.decodeAudioData = url => /\/(0_on|pop3)\.ogg$/.test(url) ? late.promise : decode(url)
  const loading = engine.load()
  engine.start()
  await flush()
  assert.equal(engine.buffers.size, 7)
  assert.ok(engine.fallback)
  engine.stop()
  assert.ok(requests.every(r => r.signal.aborted))
  assert.equal(await Promise.race([loading, flush()]), engine)
  ctx.decodeAudioData = decode
  engine.start()
  await flush()
  assert.equal(requests.length, 13)
  assert.equal(engine.slots.size, 8)
  const current = engine.slots.get('0_on')
  const setPops = t.mock.method(engine._coastFx, 'setPops')
  const stale = { duration: 2 }
  late.resolve(stale)
  await flush()
  t.mock.timers.tick(1250)
  assert.equal(engine.buffers.get('0_on'), current.src.buffer)
  assert.notEqual(current.src.buffer, stale)
  assert.equal(current.src.out, current.gain)
  assert.equal(engine.popsBuffers.length, 3)
  assert.ok(!engine.popsBuffers.includes(stale))
  assert.equal(setPops.mock.callCount(), 0)
})

test('主音已接续后停车，迟到回火不入缓存，音频时钟停滞也能回收交接中的两路', async t => {
  const { engine, ctx } = setup(t)
  const slow = Promise.withResolvers()
  const decode = ctx.decodeAudioData
  ctx.decodeAudioData = url => url.includes('/pops/') ? slow.promise : decode(url)
  const loading = engine.load()
  engine.start()
  const { nodes } = engine.fallback
  await loading
  const { src, gain } = engine.slots.get('1_on')
  const bus = gain.out
  engine.stop()
  slow.resolve({ duration: 0.2 })
  await flush()
  t.mock.timers.tick(1250)
  assert.equal(engine.popsBuffers.length, 0)
  assert.ok([...nodes, src, gain, bus].every(n => n.out === null))
  assert.equal(engine.slots.size, 0)
})

test('缺主档继续合成，并发加载去重，失败后仅重试缺档，慢回火仍可独立完成', async t => {
  const { engine, ctx, requests } = setup(t)
  const slow = Promise.withResolvers()
  const decode = ctx.decodeAudioData
  let fail = true
  ctx.decodeAudioData = async url => {
    if (url.endsWith('pop1.ogg')) return slow.promise
    if (fail && /\/(1_on|pop2)\.ogg$/.test(url)) throw Error('decode')
    return decode(url)
  }
  engine.start()
  const voice = engine.fallback
  await Promise.all([engine.load(), engine.load()])
  assert.equal(requests.length, 11)
  assert.equal(engine.fallback, voice)
  assert.equal(engine.slots.size, 0)
  assert.equal(engine.popsBuffers.length, 1)
  fail = false
  await engine.load()
  assert.equal(requests.length, 13)
  assert.equal(engine.slots.size, 8)
  assert.equal(engine.fallback, null)
  close(engine.slots.get('0_off').gain.gain.value, engine.profile.volByBand[0])
  slow.resolve({ duration: 0.2 })
  await flush()
  assert.equal(engine.popsBuffers.length, 3)
  engine.stop()
  engine.start()
  await flush()
  assert.equal(requests.length, 13)
  assert.equal(engine.slots.size, 8)
})

test('接续不会重复触发升挡或回火，GT3 红线按 9000 转驱动最高采样', async t => {
  const { engine } = setup(t)
  const loading = engine.load()
  engine.start()
  const drive = t.mock.method(engine._driveLayers, 'update')
  const coast = t.mock.method(engine._coastFx, 'update')
  const gate = ignitionTrace(engine)
  engine.update({ rpm: 8500, throttle: 1, gear: 1, dt: 0.05 })
  engine.update({ rpm: 9000, throttle: 1, gear: 2, dt: 0.05 })
  await loading
  assert.equal(drive.mock.callCount(), 2)
  assert.equal(coast.mock.callCount(), 2)
  assert.equal(coast.mock.calls.at(-1).arguments.at(-1), 9000)
  assert.equal(engine.rpm, 9000)
  const p = engine.profile
  close(engine.slots.get('3_on').gain.gain.value, p.volByBand[3])
  close(engine.slots.get('3_off').gain.gain.value, 0)
  assert.ok(gate.read(engine.ctx.currentTime+.03)<.14)
  close(gate.events.at(-1).at,engine.ctx.currentTime+p.shift.cutMs/1000)
  close(engine.slots.get('3_on').src.playbackRate.value, 9000 / 8600)
})

test('点火前销毁也会取消请求，迟到的响应体不再解码', async t => {
  const { engine, ctx, requests } = setup(t)
  const decode = t.mock.method(ctx, 'decodeAudioData')
  const loading = engine.load()
  engine.dispose()
  await loading
  await flush()
  assert.ok(requests.every(r => r.signal.aborted))
  assert.equal(decode.mock.callCount(), 0)
  assert.equal(engine.buffers.size, 0)
  assert.equal(engine.popsBuffers.length, 0)
  assert.equal(engine.useSamples, false)
})

test('所有燃油档低转慢扫，能跟转时每一可听层同调，区间空档只留最近音高', () => {
  for (const [id, p] of Object.entries(ENGINE_PROFILES)) {
    if (p.kind !== 'ice') continue
    const engine = new EngineSound({ createGain: () => ({ gain: {}, connect() {} }) }, id, { positional: false })
    for (const idx of p.revHz.keys()) for (const kind of ['on', 'off']) {
      engine.slots.set(idx + kind, { idx, kind, gain: { gain: param() }, src: { playbackRate: param() } })
    }
    const [low, high] = p.revHz
    for (let rpm = low; rpm <= high; rpm += 10) for (const throttle of [0, 1]) {
      engine._updateIce(0, rpm, throttle, 1, 0)
      const active = [...engine.slots.values()].filter(s => s.gain.gain.value > 0)
      const lowerMax = low * (1 + p.pitchBend), upperMin = high * (1 - p.pitchBend)
      const gap = rpm > lowerMax && rpm < upperMin
      const expected = gap ? (rpm < Math.sqrt(lowerMax * upperMin) ? lowerMax : upperMin) : rpm
      let weight = 0
      for (const slot of active) {
        assert.equal(slot.kind, throttle ? 'on' : 'off')
        const rate = slot.src.playbackRate.value
        assert.ok(Math.abs(rate - 1) <= p.pitchBend + 1e-8)
        close(rate * p.revHz[slot.idx], expected)
        weight += slot.gain.gain.value / p.volByBand[slot.idx]
      }
      close(weight, 1)
    }
    if (id === 'gt3-arrow') assert.equal(p.rpm.redline, 9000)
  }
})

// Reconstruct the Web Audio target envelope at a higher rate than paint.
// A render-frame-only switch aliases an 8 Hz cut on a 15 Hz phone.
function ignitionTrace(engine) {
  const events = []
  const gain = engine._ignition.gain
  gain.setTargetAtTime = (target, at, tau) => {
    assert.ok(tau > 0 && target > 0 && target <= 1)
    assert.ok(at >= (events.at(-1)?.at ?? 0))
    events.push({target, at, tau})
  }
  gain.cancelScheduledValues = t => {
    while(events.length && events.at(-1).at >= t) events.pop()
  }
  return {events, read(t) {
    let at=0, value=1, target=1, tau=1
    const level = end => target+(value-target)*Math.exp((at-end)/tau)
    for(const e of events){
      if(e.at>t)break
      value=level(e.at)
      at=e.at
      tau=e.tau
      target=e.target
    }
    return level(t)
  }}
}

const armed = {rpm:4000, speed:0, throttle:1, gear:1, launchHold:2, launchReady:true, launchPhase:0}

for(const hz of [15,30,60,120]) test('GT3 蓄转后每秒八次同期断火，松刹不残留 @'+hz,async t=>{
  const {engine,ctx,requests}=setup(t)
  await engine.load()
  engine.start()
  const trace=ignitionTrace(engine)
  const drive=t.mock.method(engine._driveLayers,'update')
  const coast=t.mock.method(engine._coastFx,'update')
  const bank=[...engine.slots.values()]
  const start=ctx.currentTime+.42
  for(let i=0;i<7;i++){
    ctx.currentTime=start-.42+i*.06
    engine.update({...armed,launchReady:false,launchHold:i*.06,rpm:4000-3150*(1-i/7)**2,dt:.06})
  }
  assert.ok(trace.events.every(e=>e.target===1&&e.at<start))
  close(trace.read(start),1)
  const calls=requests.length
  for(let frame=0;frame<2*hz;frame++){
    ctx.currentTime=start+frame/hz
    const launchPhase=(frame*8%hz)/hz
    const rpm=4000-94*Math.sin(launchPhase*2*Math.PI)
    const launchHold=Math.min(2,.42+frame/hz)
    engine.update({...armed,rpm,launchHold,launchReady:launchHold===2,launchPhase,dt:1/hz})
    close(engine.rpm,rpm)
    assert.ok(bank.every(s=>s.kind==='on'||s.gain.gain.value===0))
    assert.ok(bank.some(s=>s.kind==='on'&&s.gain.gain.value>.3))
  }
  assert.ok(drive.mock.calls.every(c=>!c.arguments[3]))
  assert.ok(coast.mock.calls.every(c=>c.arguments[1]===1))
  assert.equal(requests.length,calls)
  assert.ok([...engine.slots.values()].every((s,i)=>s===bank[i]))
  let cuts=0,prior=1
  for(let i=0;i<2000;i++){
    const value=trace.read(start+i/1000)
    if(value<.5&&prior>=.5)cuts++
    prior=value
  }
  assert.equal(cuts,16)
  for(let i=0;i<16;i++){
    const at=start+i/8
    assert.ok(trace.read(at+.030)<.15)
    assert.ok(trace.read(at+.080)>.99)
  }
  // Release twenty milliseconds into a real cut and cancel its queued tail.
  ctx.currentTime=start+2.02
  engine.update({...armed,launchPhase:.16,dt:1/hz})
  assert.ok(trace.read(ctx.currentTime)<.2)
  ctx.currentTime+=.001
  const on=engine.slots.get('1_on').gain.gain
  const held=on.value
  engine.update({...armed,launchReady:false,launchHold:0,launchDrive:1.1,speed:1,dt:.001})
  assert.ok(on.value>held*1.25&&on.tau<=.012)
  assert.ok(trace.events.every(e=>e.at<=ctx.currentTime))
  assert.ok(trace.read(ctx.currentTime+.04)>.99)
  close(trace.read(ctx.currentTime+1),1)
})

test('弹射中补齐采样保持开油，关闭和重启不继承旧队列',async t=>{
  const {engine,ctx}=setup(t)
  const loading=engine.load()
  engine.start()
  const trace=ignitionTrace(engine)
  engine.update({...armed,dt:.016})
  assert.ok(engine._voice.load>0&&engine._voice.load<1)
  assert.ok(trace.read(ctx.currentTime+.03)<.15)
  await loading
  assert.ok(engine.slots.get('1_on').gain.gain.value>0)
  assert.equal(engine.slots.get('1_off').gain.gain.value,0)
  assert.ok(trace.events.at(-1).at>ctx.currentTime)
  ctx.currentTime+=.01
  engine.stop()
  assert.ok(trace.events.every(e=>e.at<=ctx.currentTime))
  ctx.currentTime+=.01
  engine.start()
  engine.update({rpm:900,gear:1,dt:.016})
  assert.ok(trace.read(ctx.currentTime+.1)>.99)
})

test('弹射切火只作用于停稳的一挡燃油车，松油、移动、跛行和切挡取消预排',async t=>{
  const {engine,ctx}=setup(t)
  await engine.load()
  engine.start()
  const trace=ignitionTrace(engine)
  for(const edge of [{throttle:0},{launchHold:0},{speed:1},{speed:-2},{limp:true},{launchPhase:NaN},{gear:2}]){
    ctx.currentTime+=.05
    engine.update({...armed,dt:.05})
    assert.ok(trace.events.at(-1).at>ctx.currentTime)
    ctx.currentTime+=.015
    engine.update({...armed,...edge,dt:.015})
    const future=trace.events.filter(e=>e.at>ctx.currentTime)
    if(edge.gear){
      assert.deepEqual(future.map(e=>e.target),[1])
      close(trace.events.at(-2).target,.13)
    }else{
      assert.equal(future.length,0)
      if(!edge.limp)close(trace.events.at(-1).target,1)
    }
  }
})

test('纯电车即使收到弹射相位也不能出现发动机切火',async t=>{
  const {engine}=setup(t,'evija-ev')
  await engine.load()
  engine.start()
  const trace=ignitionTrace(engine)
  engine.update({...armed,dt:.016})
  engine.update({...armed,gear:2,launchDrive:1,shiftLeft:.08,limp:true,dt:.016})
  assert.equal(trace.events.length,2)
  assert.ok(trace.events.every(e=>e.target===1))
  assert.equal(engine._highRpmFx,null)
})

for(const id of ['gt3-arrow','fit-spoon','964-flat6','m4-f82','svj','revuelto','emira-v6']){
  test(id+' 点油即开声，蓄力未满先断火，提前松刹不触发弹射进气',async t=>{
    const {engine,ctx}=setup(t,id)
    await engine.load()
    const buffers=t.mock.method(ctx,'createBufferSource')
    engine.start()
    const count=buffers.mock.callCount()
    const gate=ignitionTrace(engine)
    const high=t.mock.method(engine._highRpmFx,'update')
    const p=engine.profile
    const low=engine.slots.get('1_on')
    engine.update({rpm:p.rpm.idle,dt:.016})
    ctx.currentTime+=.016
    engine.update({rpm:p.revHz[1],throttle:.2,dt:.016})
    assert.ok(low.gain.gain.value>p.volByBand[1]*.65)
    const limit=id==='gt3-arrow' ? .01 : .015
    assert.ok(low.gain.gain.tau>0&&low.gain.gain.tau<=limit)
    assert.ok(low.src.playbackRate.tau>0&&low.src.playbackRate.tau<=limit)
    assert.ok(high.mock.calls.at(-1).arguments[4]>0)
    ctx.currentTime+=.5
    engine.update({...armed,launchHold:.42,launchReady:false,dt:.5})
    assert.ok(gate.read(ctx.currentTime+.025)<.16)
    ctx.currentTime+=.25
    engine.update({...armed,launchHold:.67,launchReady:false,dt:.25})
    ctx.currentTime+=.02
    engine.update({rpm:2300,throttle:1,launchDrive:0,launchHold:0,dt:.02})
    assert.ok(high.mock.calls.at(-1).arguments[4]<.05)
    assert.ok(gate.events.every(e=>e.at<=ctx.currentTime))
    assert.equal(buffers.mock.callCount(),count)
  })
}

test('GT3 连升两挡按物理计时切断，切换到低转录音后恢复，降挡不误切',async t=>{
  const {engine,ctx}=setup(t)
  await engine.load()
  engine.start()
  const gate=ignitionTrace(engine)
  const coast=t.mock.method(engine._coastFx,'update')
  const step=(gear,rpm,shiftLeft,dt)=>{
    ctx.currentTime+=dt
    engine.update({gear,rpm,shiftLeft,dt,throttle:1,speed:100})
  }
  for(const gear of [1,2]){
    step(gear,8700,0,.2)
    assert.ok(engine.slots.get('3_on').gain.gain.value>1)
    step(gear+1,5700,.057,.023)
    const start=ctx.currentTime
    const mid=engine.slots.get('2_on')
    assert.ok(mid.gain.gain.value>.9&&mid.src.playbackRate.tau<.01)
    assert.ok(Math.abs(mid.src.playbackRate.value*5600-5700)<45)
    assert.ok([...engine.slots.values()].every(s=>s.kind==='on'||!s.gain.gain.value))
    step(gear+1,5700,.026,.031)
    close(gate.events.at(-1).at,start+.057)
    assert.ok(gate.read(start+.045)<.14&&gate.read(start+.1)>.97)
    step(gear+1,5900,0,.07)
    assert.equal(engine._shiftTimer,0)
    assert.ok(gate.events.every(e=>e.at<=ctx.currentTime))
  }
  step(2,7900,.06,.1)
  step(2,7900,.04,.02)
  assert.equal(gate.events.at(-1).target,1)
  assert.ok(gate.read(ctx.currentTime)>.999)
  step(3,6000,.08,.1)
  step(3,6000,0,.025)
  assert.ok(gate.events.every(e=>e.at<=ctx.currentTime))
  assert.ok(gate.read(ctx.currentTime+.05)>.98)
  step(4,5100,.08,.1)
  assert.ok(gate.events.at(-1).at>ctx.currentTime)
  ctx.currentTime+=.01
  engine.stop()
  assert.ok(gate.events.every(e=>e.at<=ctx.currentTime))
  assert.ok(coast.mock.calls.every(c=>c.arguments[1]===1))
})
