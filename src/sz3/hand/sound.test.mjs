import test from 'node:test'
import assert from 'node:assert/strict'
import {pocket} from './state.js'
import {drive,emitDrive} from '../../drive/store.js'
import {audioBus,resetAudioSettings,setAudioSettings} from '../../audio/mixer.js'

function events(){
  const listeners=new Map()
  return {
    addEventListener(type,fn){
      if(!listeners.has(type))listeners.set(type,new Set())
      listeners.get(type).add(fn)
    },
    removeEventListener(type,fn){listeners.get(type)?.delete(fn)},
    fire(type,event={}){for(const fn of listeners.get(type)||[])fn(event)},
  }
}
const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}})
const node=()=>({connect(next){this.next=next},disconnect(){this.next=null}})
const starts=[]
function source(type){
  return {...node(),type,frequency:param(),
    start(time=0){this.at=time;starts.push(this)},
    stop(time=0){this.until=time},
  }
}
const coin={name:'purchase',length:5840,numberOfChannels:1,duration:.73}
const ctx={...events(),state:'running',sampleRate:8000,currentTime:0,destination:{},
  createGain:()=>({...node(),gain:param()}),
  createOscillator:()=>source('osc'),
  createBufferSource:()=>source('sample'),
  createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),
  createBuffer:(_,length)=>({getChannelData:()=>new Float32Array(length)}),
  decodeAudioData:async()=>coin,
  async suspend(){this.state='suspended'},
  async resume(){this.state='running'},
}
let opens=0
globalThis.window={...events(),AudioContext:class{constructor(){opens++;return ctx}}}
globalThis.document={...events(),hidden:false}
const {playHandSound}=await import('./sound.js')
const {updateField,stopField,playField}=await import('../../audio/field/index.js')
const flush=()=>new Promise(resolve=>setImmediate(resolve))
const ok={ok:true,arrayBuffer:async()=>new ArrayBuffer(24)}
function activate(){
  updateField({active:true,night:true})
  window.fire('pointerdown',{isTrusted:true})
}
let ms
test.beforeEach(t=>{
  ms=1000
  t.mock.method(performance,'now',()=>ms)
  t.mock.method(globalThis,'fetch',async()=>ok)
  t.mock.timers.enable({apis:['setTimeout']})
})
test.afterEach(async()=>{
  stopField()
  document.hidden=false
  document.fire('visibilitychange')
  window.fire('pageshow')
  resetAudioSettings()
  pocket.hide(false)
  pocket.stow()
  drive.mode='walk'
  ctx.state='running'
  ctx.currentTime=starts.length=0
  await flush()
})
function routed(count){
  assert.equal(starts.length,count)
  for(const src of starts){
    const gain=src.next.Q?src.next.next:src.next
    assert.equal(gain.next,audioBus(ctx,'ambient'))
  }
}
function silent(){
  assert.ok(starts.length>0)
  for(const src of starts){
    assert.equal(src.until,0)
    assert.equal(src.next,null)
    assert.equal(src.onended,null)
  }
}
function buy(){
  pocket.receive({id:'naicha',name:'茶'},{})
  return playHandSound('pay')
}

test('无可信手势或设备中断时不创建设备、不排节点、不取录音',()=>{
  updateField({active:true})
  window.fire('click',{isTrusted:false})
  playHandSound('phone')
  buy()
  assert.equal(opens,0)
  activate()
  ctx.state='interrupted'
  playHandSound('sip')
  buy()
  assert.equal(starts.length,0)
  assert.equal(fetch.mock.callCount(),0)
})

test('付款优先实录，加载中、播放中和冷却内的连买均不叠音，热缓存可复用',async()=>{
  activate()
  setAudioSettings({engine:0})
  const old=buy()
  buy()
  await flush()
  buy()
  routed(1)
  assert.equal(starts[0].buffer,coin)
  starts[0].onended()
  ms+=210
  buy()
  assert.equal(starts.length,1)
  ms+=50
  buy()
  old()
  assert.equal(starts.length,2)
  assert.equal(starts[1].buffer,coin)
  assert.ok(starts[1].next)
  assert.equal(fetch.mock.callCount(),1)
  assert.match(fetch.mock.calls[0].arguments[0],/purchase\.mp3$/)
  pocket.stow()
  assert.equal(starts[1].next,null)
})

for(const failure of ['fetch','http','decode']){
  test('首次付款失败只合成一组，退避期间仍限频并可恢复实录 '+failure,async t=>{
    activate()
    const fail=async()=>{throw Error('unavailable')}
    if(failure==='decode')t.mock.method(ctx,'decodeAudioData',fail,{times:1})
    else fetch.mock.mockImplementationOnce(failure==='http'?async()=>({ok:false}):fail)
    buy()
    await flush()
    buy()
    t.mock.timers.tick(7000)
    routed(4)
    assert.equal(starts.filter(s=>s.type==='sine').length,3)
    for(const s of starts)s.onended()
    ms+=210
    buy()
    assert.equal(starts.length,4)
    ms+=300
    const cancel=buy()
    assert.equal(starts.length,8)
    assert.equal(fetch.mock.callCount(),1)
    cancel()
    ms+=30000
    buy()
    await flush()
    assert.equal(starts.length,9)
    assert.equal(starts.at(-1).buffer,coin)
  })
}

test('付款解码超时降级一次，晚到结果和快速重复不补响',async t=>{
  activate()
  const late=Promise.withResolvers()
  t.mock.method(ctx,'decodeAudioData',()=>late.promise)
  buy()
  await flush()
  ms+=180
  t.mock.timers.tick(180)
  routed(4)
  assert.ok(fetch.mock.calls[0].arguments[1].signal.aborted)
  ms+=300
  buy()
  assert.equal(playField('purchase'),false)
  late.resolve(coin)
  await flush()
  t.mock.timers.tick(7000)
  routed(4)
  stopField()
  silent()
})

test('付款加载中收起、静音或卸载均中止，迟到失败不会触发降级',async t=>{
  activate()
  for(const interrupt of [()=>pocket.stow(),()=>setAudioSettings({muted:true}),stopField]){
    const late=Promise.withResolvers()
    fetch.mock.mockImplementationOnce(()=>late.promise)
    buy()
    interrupt()
    resetAudioSettings()
    assert.ok(fetch.mock.calls.at(-1).arguments[1].signal.aborted)
    late.reject(Error('aborted'))
    await flush()
    t.mock.timers.tick(7000)
    assert.equal(starts.length,0)
  }
})

test('喝茶时收起、换物或开手机，立即停止并断开未来的节点',()=>{
  activate()
  for(const interrupt of [()=>pocket.stow(),()=>pocket.receive({id:'coffee'},{}),()=>pocket.use('phone')]){
    pocket.receive({id:'naicha'}, {},0)
    assert.ok(pocket.use('sip',1000))
    const stop=playHandSound('sip')
    routed(4)
    const paths=starts.map(s=>s.next)
    ctx.currentTime+=.1
    interrupt()
    silent()
    assert.ok(paths.every(n=>!n.next))
    stop()
    starts.length=0
  }
})

test('静音、总量或环境归零时取消已有节点并拒绝新声音，解除后不补播',()=>{
  activate()
  for(const patch of [{muted:true},{master:0},{ambient:0}]){
    playHandSound('eat')
    routed(4)
    setAudioSettings(patch)
    playHandSound('phone')
    buy()
    resetAudioSettings()
    silent()
    assert.equal(starts.length,4)
    starts.length=0
  }
  assert.equal(fetch.mock.callCount(),0)
})

test('取景器只隐藏手模，快门走环境总线，旧停止句柄不影响新动作',()=>{
  activate()
  pocket.use('phone')
  const previous=playHandSound('phone')
  routed(1)
  pocket.use('photo')
  pocket.hide(true)
  silent()
  starts.length=0
  playHandSound('photo')
  playHandSound('photo')
  previous()
  routed(3)
  pocket.hide(false)
  pocket.closePhone()
  silent()
})

test('自然结束只释放自身节点，收据过期不打断正在进行的动作',()=>{
  activate()
  pocket.receive({id:'bag'}, {},0)
  pocket.use('lift',1000)
  const stop=playHandSound('lift')
  starts[0].onended()
  pocket.expire(pocket.receipt)
  assert.ok(starts[1].next)
  starts[1].onended()
  assert.ok(starts.every(s=>s.next===null&&s.onended===null))
  starts.length=0
  playHandSound('lift')
  stop()
  routed(2)
})

test('合成中途失败时释放已排节点，下一动作仍可用',t=>{
  activate()
  t.mock.method(ctx,'createBiquadFilter',()=>{throw Error('unsupported')},{times:1})
  assert.doesNotThrow(()=>playHandSound('eat'))
  assert.equal(starts.length,2)
  silent()
  starts.length=0
  playHandSound('eat')
  routed(4)
})

for(const [label,interrupt] of Object.entries({
  drive(){drive.mode='drive';emitDrive()},
  ride(){updateField({active:true,inCar:true})},
  pagehide(){window.fire('pagehide')},
  hidden(){document.hidden=true;document.fire('visibilitychange')},
  interrupted(){ctx.state='interrupted';ctx.fire('statechange')},
  dispose(){stopField();stopField()},
})){
  test('手持动作中断不留尾音 '+label,()=>{
    activate()
    playHandSound('shake')
    routed(10)
    interrupt()
    silent()
    assert.notEqual(ctx.state,'closed')
  })
}
