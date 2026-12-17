import test from 'node:test'
import assert from 'node:assert/strict'
import {createCoastFx} from '../../audio/engine/coastFx.js'
import {EngineSound} from '../../audio/engine/EngineSound.js'
import {getEngineProfile} from '../../audio/engine/profiles.js'
import {specFor} from '../../drive/powertrain.js'
import {createExhaust, sampleExhaust} from './exhaust.js'

function audioClock() {
  const starts = []
  const noop = () => {}
  const param = () => ({
    setTargetAtTime:noop, setValueAtTime:noop, cancelScheduledValues:noop,
    linearRampToValueAtTime:noop, exponentialRampToValueAtTime:noop,
  })
  const node = () => ({
    gain:param(), frequency:param(), Q:param(), playbackRate:param(),
    connect:noop, disconnect:noop, setPeriodicWave:noop, stop:noop,
    start(at) { starts.push({at, buffer:this.buffer}) },
  })
  return {
    currentTime:0, state:'running', sampleRate:8000, starts, destination:{},
    createBufferSource:node, createGain:node, createOscillator:node,
    createBiquadFilter:node, createPeriodicWave:noop,
    createBuffer(_,n,rate) {
      return {duration:n/rate, getChannelData:() => new Float32Array(n)}
    },
  }
}

const gt3 = getEngineProfile('gt3-arrow')
const red = gt3.rpm.redline
const pop = {duration:.22}

test('只在收油边沿抽一次，严格大于红线 70%，支持未平滑转速', t => {
  const ctx = audioClock(), fx = createCoastFx(ctx,gt3,ctx.destination,[pop])
  const event = fx.backfire
  let roll = 0
  t.mock.method(Math,'random',() => roll)
  const step = (throttle,raw) => fx.update(red*.9,throttle,.04,ctx.currentTime+=.04,raw)
  step(0)
  step(1)
  step(0,red*.7)
  assert.equal(event.serial,0)
  ctx.state = 'suspended'
  step(1)
  step(0)
  ctx.state = 'running'
  assert.equal(event.serial,0)
  step(1)
  roll = .99
  step(0)
  roll = 0
  for (let i=0; i<12; i++) step(0)
  assert.equal(ctx.starts.length,0)
  step(1)
  step(.19)
  step(.1,red*.7+1)
  assert.equal(event.serial,1)
  assert.equal(event.duration,.08)
  assert.equal(event.rpm,red*.7+1)
  assert.deepEqual(ctx.starts,[{at:event.at,buffer:pop}])
  fx.stop()
  assert.equal(event.duration,0)
  assert.equal(createCoastFx(ctx,getEngineProfile('evija-ev'),ctx.destination),null)
})

test('音源池已满时没有无声火焰', t => {
  const ctx = audioClock(), fx = createCoastFx(ctx,gt3,ctx.destination,[pop])
  t.mock.method(Math,'random',() => .1)
  for (let i=0; i<32; i++) fx.triggerGurgle(0)
  assert.equal(ctx.starts.length,28)
  fx.update(red,1,.04,.1)
  fx.update(red,0,.04,.2)
  assert.equal(fx.backfire.serial,0)
  assert.equal(ctx.starts.length,28)
  fx.stop()
})

for (const sampled of [true,false]) test((sampled?'采样':'合成')+' 回火从 EngineSound 到尾焰使用同一个音频事件', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const ctx = audioClock()
  const engine = new EngineSound(ctx,'gt3-arrow',{positional:false})
  engine.useSamples = true
  if (sampled) engine.popsBuffers = [pop]
  engine.start()
  const out = createExhaust()
  const v = {spec:specFor({id:'gpt-992-gt3'}), driving:true, condition:100,
    speed:40, throttle:1, engineRpm:.87*red, group:{visible:true}, _snd:engine}
  const step = () => {
    ctx.currentTime += .04
    engine.update({rpm:v.engineRpm,throttle:v.throttle,dt:.04})
    return sampleExhaust(out,v,false)
  }
  for (let i=0; i<12; i++) step()
  const before = ctx.starts.length
  t.mock.method(Math,'random',() => .45)
  v.throttle = 0
  assert.ok(step())
  const event = engine._coastFx.backfire
  assert.equal(ctx.starts.length,before+1)
  assert.equal(ctx.starts.at(-1).at,event.at)
  assert.equal(ctx.starts.at(-1).buffer===pop,sampled)
  assert.ok(event.duration>=.08 && event.duration<=.15)
  assert.equal(out.flash,1)
  assert.equal(out.phase,0)
  assert.equal(out.serial,event.serial)
  assert.equal(out.vapour,0)
  assert.equal(out.lightX,0)
  assert.ok(out.lightZ < out.tips[0].z)
  assert.equal(sampleExhaust(out,v,true),false)
  assert.equal(out.flash,0)
  assert.equal(sampleExhaust(out,{...v,_snd:null},false),false)
  ctx.currentTime += .05
  assert.ok(sampleExhaust(out,v,false))
  assert.ok(out.flash>0 && out.flash<1)
  assert.ok(Math.abs(out.elapsed-.05)<1e-12)
  assert.ok(Math.abs(out.phase-.05/event.duration)<1e-12)
  ctx.currentTime = event.at + event.duration
  assert.equal(sampleExhaust(out,v,false),false)
  assert.deepEqual([out.flash,out.elapsed,out.phase,out.serial],[0,0,0,0])
  ctx.currentTime += .2
  assert.equal(sampleExhaust(out,v,false),false)
  assert.equal(out.flash,0)
  assert.equal(event.serial,1)
  engine.stop()
  t.mock.timers.tick(1250)
})

test('长减速保留一次强回火，余音随时间变稀，低转不再连续放炮', t => {
  const ctx=audioClock(), fx=createCoastFx(ctx,gt3,ctx.destination,[pop])
  t.mock.method(Math,'random',()=>.4)
  fx.update(8950,1,.02,0)
  for(let frame=1;frame<=160;frame++){
    ctx.currentTime=frame*.02
    fx.update(8950-frame*35,0,.02,ctx.currentTime)
  }
  const impulses=ctx.starts.filter(s=>s.buffer===pop)
  assert.equal(fx.backfire.serial,1)
  assert.ok(impulses.length>1&&impulses.length<18)
  assert.ok(impulses[0].at<.05)
  assert.ok(impulses.at(-1).at<1.7)
  fx.stop()
})
