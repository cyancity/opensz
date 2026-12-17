import test from 'node:test'
import assert from 'node:assert/strict'
import {audioBus,getAudioSettings,resetAudioSettings,setAudioSettings,subscribeAudioSettings} from './mixer.js'
import {synthVehicleTone} from './vehicleTones.js'
import {impactTone,playHorn,playImpact} from './vehicleFx.js'
import {combustionLevel,createDriveLayers} from './engine/driveLayers.js'
import {EngineSound} from './engine/EngineSound.js'
import {ENGINE_PROFILES} from './engine/profiles.js'

function context(){
  const nodes=[],events=[]
  const ctx={currentTime:0,nodes,events,state:'running',sampleRate:24000,destination:{}}
  const param=()=>{
    const scheduled=[]
    const schedule=(n,at)=>{
      assert.ok(Number.isFinite(n));assert.ok(Number.isFinite(at))
      scheduled.push({at,value:n})
      scheduled.sort((a,b)=>a.at-b.at)
    }
    return {
      _value:0,
      // Evaluate the automation timeline at the context clock, so scheduled
      // future events do not overwrite the value before their start time.
      get value(){
        const t=ctx.currentTime
        let v=this._value
        for(const e of scheduled){
          if(e.at>t)break
          v=e.value
        }
        return v
      },
      set value(n){assert.ok(Number.isFinite(n));this._value=n;scheduled.length=0},
      setTargetAtTime(n,at,tau){
        assert.ok(Number.isFinite(tau)&&tau>=0)
        schedule(n,at)
      },
      setValueAtTime(n,at){schedule(n,at)},
      exponentialRampToValueAtTime(n,at){schedule(n,at)},
      linearRampToValueAtTime(n,at){schedule(n,at)},
      cancelScheduledValues(at){
        if(!Number.isFinite(at)){scheduled.length=0;return}
        for(let i=scheduled.length-1;i>=0;i--)if(scheduled[i].at>=at)scheduled.splice(i,1)
      },
    }
  }
  const node=kind=>{
    const o={kind,gain:param(),frequency:param(),playbackRate:param(),Q:param(),
      connect(dest){this.dest=dest;return dest},disconnect(){this.dest=null},
      setPeriodicWave(){},start(){events.push(this)},stop(){this.stopped=true}}
    nodes.push(o)
    return o
  }
  Object.assign(ctx,{
    createGain:()=>node('gain'),createBiquadFilter:()=>node('filter'),
    createBufferSource:()=>node('source'),createOscillator:()=>node('oscillator'),
    createWaveShaper:()=>node('shape'),createPeriodicWave:()=>({}),
    createBuffer:(_,size,rate)=>{
      const pcm=new Float32Array(size)
      return {duration:size/rate,getChannelData:()=>pcm}
    }})
  return ctx
}

test('设置仅初始化数值，五路混音即时生效且静音不破坏原音量',t=>{
  const before=globalThis.window,saved=[]
  globalThis.window={localStorage:{setItem:(k,v)=>saved.push([k,JSON.parse(v)])}}
  t.after(()=>{resetAudioSettings();if(before)globalThis.window=before;else delete globalThis.window})
  const c=context()
  let changes=0
  const off=subscribeAudioSettings(()=>changes++)
  const a=getAudioSettings()
  assert.equal(setAudioSettings({engine:NaN,muted:7,unknown:4}),a)
  setAudioSettings({master:.6,engine:.45,ambient:1.5,voice:-1,music:.21})
  const engine=audioBus(c,'engine')
  assert.equal(engine,audioBus(c,'engine'))
  assert.equal(engine.gain.value,.45)
  assert.equal(engine.dest.gain.value,.6)
  assert.equal(engine.dest.dest,c.destination)
  assert.equal(audioBus(c,'voice').gain.value,0)
  assert.equal(audioBus(c,'music').gain.value,.21)
  assert.equal(audioBus(c,'ambient').gain.value,1)
  setAudioSettings({muted:true})
  assert.equal(engine.dest.gain.value,0)
  assert.equal(engine.gain.value,.45)
  assert.equal(changes,2)
  off()
  setAudioSettings({muted:false})
  assert.equal(changes,2)
  assert.equal(engine.dest.gain.value,.6)
  assert.deepEqual(saved.at(-1)[1],getAudioSettings())
  assert.equal(c.events.length,0)
})

test('碰撞三层为短单声道原创波形，峰值有限，首尾无直流跳变',()=>{
  assert.deepEqual([.35,.56,.93,-1,NaN].map(impactTone),['tap','crunch','tear',null,null])
  for(const kind of ['tap','crunch','tear','horn','bike','shift','blip','hiss']){
    const data=synthVehicleTone(kind)
    assert.ok(data.length<=24000&&data.every(x=>Math.abs(x)<1))
    assert.equal(Math.abs(data[0])+Math.abs(data.at(-1)),0)
    const energy=data.reduce((sum,x)=>sum+x*x,0)/data.length
    assert.ok(energy>.001&&energy<.4,kind)
  }
})

test('喇叭需有效车辆，快速重复触发有限制，环境静音也关闭新碰撞声',t=>{
  const before=globalThis.window,c=context()
  globalThis.window={AudioContext:class{constructor(){return c}}}
  t.after(()=>{resetAudioSettings();if(before)globalThis.window=before;else delete globalThis.window})
  assert.equal(playHorn(null),false)
  assert.equal(playHorn({condition:0}),false)
  assert.equal(playHorn({condition:80}),true)
  assert.equal(playHorn({condition:80}),false)
  assert.equal(playImpact(.6),true)
  assert.equal(playImpact(.6),false)
  assert.equal(playImpact(.95),true)
  assert.equal(c.events.length,3)
  c.currentTime=1
  setAudioSettings({ambient:0})
  assert.equal(playImpact(.8),false)
  setAudioSettings({ambient:1,muted:true})
  assert.equal(playHorn({kind:'moto'}),false)
})

test('风噪和胎噪按不同速度曲线独立进入环境总线，静止和停车时归零',()=>{
  const c=context(),ambient=audioBus(c,'ambient')
  const fx=createDriveLayers(c,ENGINE_PROFILES['gt3-arrow'],audioBus(c,'engine'),ambient)
  const channels=c.nodes.filter(n=>n.kind==='gain'&&n.dest===ambient)
  assert.equal(channels.length,2)
  function values(speed){
    c.currentTime+=.1
    fx.update(3000,speed,.25,0,c.currentTime,.1)
    return channels.map(n=>n.gain.value)
  }
  assert.deepEqual(values(0),[0,0])
  const [tyre,wind]=values(45)
  assert.ok(tyre>wind&&wind>0)
  const [fastTyre,fastWind]=values(220)
  assert.ok(fastTyre>tyre&&fastWind>fastTyre)
  assert.deepEqual(values(0),[0,0])
  values(130)
  fx.stop()
  assert.ok(channels.every(n=>n.gain.value===0))
  const src=c.events.find(n=>n.loop)
  assert.ok(src.stopped)
  src.onended()
  assert.ok(channels.every(n=>n.dest===null))
})

test('首次点火无需等待，素材到齐后自动切换，部分解码失败时保留合成',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  let fail=false
  t.mock.method(globalThis,'fetch',async url=>({
    ok:!(fail&&url.endsWith('/0_on.ogg')),arrayBuffer:async()=>new ArrayBuffer(0),
  }))
  for(fail of [false,true]){
    const c=context()
    c.decodeAudioData=async()=>({duration:1})
    const e=new EngineSound(c,'gt3-arrow',{positional:false})
    const loading=e.load()
    e.start()
    assert.ok(e.fallback)
    await loading
    assert.equal(!!e.fallback,fail)
    assert.equal(e.slots.size,fail?0:e.profile.revHz.length*2)
    assert.equal(e.popsBuffers.length,3)
    e.update({rpm:4800,speed:92,throttle:.6,gear:2,dt:.05})
    e.stop()
    t.mock.timers.tick(1250)
  }
})

test('12 档声浪模拟红线、断火、换挡、卸压和风胎声，不依赖浏览器播放设备',t=>{
  // No wall-clock waiting and no network access. Only the Web Audio node graph is stubbed.
  t.mock.timers.enable({apis:['setTimeout']})
  for(const [id,p] of Object.entries(ENGINE_PROFILES)){
    const c=context(),e=new EngineSound(c,id,{positional:false,ambient:c.destination})
    e.start()
    const update=(rpm,gear,throttle,limp=false)=>{
      c.currentTime+=.04
      e.update({rpm,speed:125,gear,throttle,limp,dt:.04})
    }
    for(let i=0;i<16;i++)update(p.rpm.redline*.86,1,1)
    const old=c.events.length
    update(p.rpm.redline*.65,2,1)
    if(p.kind==='ice'){
      assert.ok(e._ignition.gain.value<=.15,id)
      assert.ok(c.events.length>old,id)
      if(p.synth.turboHiss)assert.ok(c.events.some(node=>node.buffer?.duration===.47))
      update(p.rpm.redline*.82,1,0)
      assert.ok(c.events.some(node=>node.buffer?.duration===.18))
    }else assert.equal(e._ignition.gain.value,1)
    assert.ok(c.events.some(n=>n.loop&&n.buffer?.duration===1))
    e.stop()
    t.mock.timers.tick(1250)
    assert.equal(e.started,false)
  }
  const sweep=limp=>new Set(Array.from({length:60},(_,i)=>combustionLevel(limp?.45:1,1,limp,i/60)))
  assert.deepEqual(sweep(true),new Set([.19,1]))
  assert.deepEqual(sweep(false),new Set([.075,1]))
})
