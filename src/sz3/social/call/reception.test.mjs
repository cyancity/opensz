import test from 'node:test'
import assert from 'node:assert/strict'
import {getAudioSettings,setAudioSettings} from '../../../audio/mixer.js'
import {createReception} from './reception.js'
import {mockBrowser,deferred,flush} from './fixtures.mjs'

function clock(){
  let time=500,interval
  const events=[]
  const listen=createReception(v=>events.push(v),{
    now:()=>time,
    every(fn,ms){assert.equal(interval,undefined);assert.ok(ms>=80);return interval=fn},
    cancel(fn){assert.equal(fn,interval);interval=undefined},
  })
  return {listen,events,tick(ms=100){time+=ms;return interval?.()}}
}

test('静默同行保持原音量，短暂音节不会反复切换，旧 RTP 帧不会使背景音乐一直压低',async()=>{
  const c=clock()
  let data=[],stats=0
  const receiver={getSynchronizationSources:()=>data,getStats:()=>{stats++;return new Map()}}
  c.listen(receiver)
  c.listen(receiver)
  await c.tick()
  data=[{timestamp:380,audioLevel:.6}]
  await c.tick()
  data=[{timestamp:750,audioLevel:.00001}]
  await c.tick()
  assert.deepEqual(c.events,[])
  data=[{timestamp:875,audioLevel:.05}]
  await c.tick()
  await c.tick(320)
  assert.deepEqual(c.events,[true])
  data=[{timestamp:1270,audioLevel:.04}]
  await c.tick()
  await c.tick(330)
  assert.deepEqual(c.events,[true])
  await c.tick(100)
  assert.deepEqual(c.events,[true,false])
  data=[{timestamp:1800,audioLevel:.08}]
  await c.tick()
  c.listen(null)
  c.listen(null)
  c.listen(receiver)
  await c.tick()
  assert.deepEqual(c.events,[true,false,true,false])
  c.listen(null)
  assert.equal(stats,0,'能读到接收电平的浏览器无需额外收集统计')
})

test('不提供源电平时仅采纳新接收的音频统计增量，断开后的统计回调作废',async()=>{
  const c=clock(),wait=deferred()
  const values=[
    {packetsReceived:1,totalAudioEnergy:1,totalSamplesDuration:10},
    {packetsReceived:3,totalAudioEnergy:1,totalSamplesDuration:11},
    {packetsReceived:6,totalAudioEnergy:1.001,totalSamplesDuration:12},
    {packetsReceived:6,audioLevel:.2},
  ]
  let reads=0
  const receiver={
    getSynchronizationSources:()=>[{timestamp:9}],
    getStats:async()=>{
      reads++
      const item=values.shift()??await wait.promise
      return new Map([[1,{kind:'audio',type:'outbound-rtp',audioLevel:1}],
        [2,{kind:'video',type:'inbound-rtp',audioLevel:1}],
        [3,{kind:'audio',type:'inbound-rtp',...item}]])
    },
  }
  c.listen(receiver)
  await c.tick()
  await c.tick()
  assert.deepEqual(c.events,[])
  await c.tick()
  await c.tick(450)
  assert.deepEqual(c.events,[true,false])
  const pending=c.tick()
  await c.tick()
  assert.equal(reads,5,'不堆积统计请求')
  c.listen(null)
  c.listen({})
  wait.resolve({packetsReceived:9,audioLevel:.4})
  await pending
  assert.deepEqual(c.events,[true,false])
  c.listen(null)
})

test('读数失败或浏览器不提供电平时继续听歌，不额外请求设备',async()=>{
  const c=clock()
  c.listen({getSynchronizationSources(){throw Error()},getStats:async()=>{throw Error()}})
  await c.tick()
  c.listen({getStats:async()=>new Map([[0,{type:'inbound-rtp',audioLevel:.4}]])})
  await c.tick()
  await c.tick()
  c.listen({})
  await c.tick()
  assert.deepEqual(c.events,[])
})

test('真实来声才切换，静音、失联、系统隐藏和离开同步释放，未按说话不申请麦克风',async t=>{
  const e=mockBrowser(t)
  const prior=getAudioSettings()
  t.after(()=>setAudioSettings(prior))
  let tick=null,level=.05,time=performance.now()+1000
  t.mock.method(globalThis,'setInterval',fn=>{assert.equal(tick,null);return tick=fn})
  t.mock.method(globalThis,'clearInterval',id=>{assert.equal(tick,id);tick=null})
  const {call,events,pc}=await e.connect()
  const {receiver}=pc.transceivers[0]
  receiver.getSynchronizationSources=()=>[{audioLevel:level,timestamp:++time}]
  pc.onconnectionstatechange()
  await flush()
  const activity=()=>events.filter(x=>x.op==='receiving').map(x=>x.active)
  function sounding(){
    assert.equal(typeof tick,'function')
    tick()
    assert.equal(activity().at(-1),true)
  }
  function quiet(){
    assert.equal(tick,null)
    assert.equal(activity().at(-1),false)
  }
  sounding()
  call.setMuted(true)
  quiet()
  call.setMuted(false)
  await flush()
  sounding()
  setAudioSettings({voice:0})
  quiet()
  setAudioSettings({voice:1})
  sounding()
  setAudioSettings({muted:true})
  quiet()
  setAudioSettings({muted:false})
  sounding()
  document.hidden=true
  document.dispatchEvent(new Event('visibilitychange'))
  quiet()
  document.hidden=false
  document.dispatchEvent(new Event('visibilitychange'))
  sounding()
  receiver.track.muted=true
  receiver.track.dispatchEvent(new Event('mute'))
  quiet()
  receiver.track.muted=false
  receiver.track.dispatchEvent(new Event('unmute'))
  await flush()
  sounding()
  pc.connectionState='disconnected'
  pc.onconnectionstatechange()
  quiet()
  pc.connectionState='connected'
  pc.onconnectionstatechange()
  sounding()
  e.play=async()=>{throw Error('blocked')}
  assert.equal(await call.resumeAudio(),false)
  quiet()
  e.play=async()=>{}
  assert.equal(await call.resumeAudio(),true)
  sounding()
  call.close()
  quiet()
  assert.deepEqual(e.requests,[])
  assert.equal(pc.channel.sent.length,0)
  assert.ok(activity().every((flag,i)=>flag===(i%2===0)))
})
