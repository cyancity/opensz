import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createPlayer} from './player.js'
import {score,lengths} from './score.js'
import {radio} from '../../../audio/radio/index.js'
import {getAudioSettings,setAudioSettings} from '../../../audio/mixer.js'

const plan=score({stage:'finish',street:1,tree:0,cut:37,balance:52,ending:'rest'})
function make(overrides={}) {
  const log={sources:[],buses:[],loads:[],opened:0}
  const settings={master:1,engine:1,ambient:1,muted:false}
  const ctx={
    sampleRate:48000,currentTime:7,state:'running',
    decodeAudioData:async key=>({key,duration:lengths[key],length:lengths[key]*ctx.sampleRate,numberOfChannels:1}),
    createGain(){
      return {
        gain:{setValueAtTime(){},linearRampToValueAtTime(){}},
        connect(id){log.buses.push(id)},disconnect(){},
      }
    },
    createBufferSource(){
      const source={
        connect(){},disconnect(){this.off=true},
        start(when,offset,duration){this.when=when;this.offset=offset;this.duration=duration},
        stop(){this.stopped=true},
      }
      log.sources.push(source)
      return source
    },
  }
  const player=createPlayer({
    open(){log.opened++;return ctx},hidden:()=>false,settings:()=>settings,
    read(key){log.loads.push(key);return key},
    bus:(c,id)=>id,...overrides,
  })
  return {player,log,ctx,settings}
}

test('音乐只给已成功出声的预览让位，切换混音、暂停、最后一层结束或离开立即恢复',async t=>{
  const prior=getAudioSettings()
  const {player,log}=make({settings:getAudioSettings})
  t.after(()=>{player.dispose();setAudioSettings(prior)})
  const ducked=()=>radio.read().ducked
  assert.equal(ducked(),false)
  const task=player.play(plan)
  assert.equal(ducked(),false,'解码时继续听歌')
  assert.equal(await task,'playing')
  assert.equal(ducked(),true)
  setAudioSettings({engine:0})
  assert.equal(ducked(),true,'还有环境声')
  setAudioSettings({ambient:0})
  assert.equal(ducked(),false)
  setAudioSettings({ambient:1})
  assert.equal(ducked(),true)
  player.stop()
  assert.equal(ducked(),false)
  const count=log.sources.length
  assert.equal(await player.play(plan),'playing')
  const layers=log.sources.slice(count)
  for(const layer of layers.slice(0,-1))layer.onended()
  assert.equal(ducked(),true)
  layers.at(-1).onended()
  assert.equal(ducked(),false)
  setAudioSettings({master:0})
  assert.equal(await player.play(plan),'muted')
  setAudioSettings({master:1})
  assert.equal(ducked(),false,'纯视觉模式不会追补音量')
  assert.equal(await player.play(plan),'playing')
  const release=radio.focus('voice')
  player.dispose()
  assert.equal(ducked(),true,'继续保护对方说话')
  release()
  assert.equal(ducked(),false)
})

test('未操作、页面隐藏、静音及无效素材均不开音频设备',async()=>{
  const {player,log,settings}=make()
  assert.equal(log.opened,0)
  settings.master=0
  assert.equal(await player.play(plan),'muted')
  settings.master=1
  settings.muted=true
  assert.equal(await player.play(plan),'muted')
  settings.muted=false
  assert.equal(await player.play({layers:[{end:1,key:'../anything'}]}),'visual')
  assert.equal(log.opened,0)
  assert.deepEqual(log.loads,[])
  const quiet=make({hidden:()=>true})
  assert.equal(await quiet.player.play(plan),'stopped')
  assert.equal(quiet.log.opened,0)
})

test('共享混音分类，预览暂停、跳过留白、续播及解绑不会叠音',async()=>{
  const {player,log,settings}=make()
  assert.equal(await player.play(plan),'playing')
  assert.deepEqual(log.loads,['road','car-pass','birds'])
  assert.deepEqual(log.buses,['ambient','engine','ambient','ambient'])
  assert.deepEqual(log.sources.map(v=>v.when),plan.layers.map(l=>7+l.start))
  const first=log.sources.slice()
  first[0].onended()
  assert.equal(first[0].off,true)
  assert.equal(await player.play(plan,6),'playing')
  assert.ok(first.every(v=>v.off))
  assert.ok(first.slice(1).every(v=>v.stopped))
  assert.equal(log.loads.length,3)
  assert.equal(log.sources.length,6)
  assert.equal(log.sources[4].when,7+6.65-6)
  settings.ambient=0
  assert.equal(await player.play(plan,6),'muted')
  assert.ok(log.sources.every(v=>v.off))
  assert.equal(await player.play(plan,2),'playing')
  assert.equal(log.sources.at(-1).buffer.key,'car-pass')
  assert.equal(log.sources.at(-1).when,7)
  assert.equal(log.sources.at(-1).offset,2-.36)
  player.dispose()
  assert.ok(log.sources.every(v=>v.off))
})

test('切换草稿会取消载入，迟到的解码和旧回调均不能接管新预览',async()=>{
  const pending=[]
  const {player,ctx,log}=make()
  const decode=ctx.decodeAudioData
  ctx.decodeAudioData=key=>new Promise(resolve=>pending.push(()=>resolve(decode(key))))
  const stale=player.play(plan)
  await Promise.resolve()
  assert.equal(pending.length,3)
  ctx.decodeAudioData=decode
  const next=player.play(score({stage:'street',street:0}))
  assert.equal(await next,'playing')
  assert.equal(await stale,'stopped')
  for(const release of pending)release()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(log.sources.length,2)
  assert.ok(log.sources.every(v=>!v.off))
  player.dispose()
  const loads=[]
  const b=make({read:(key,signal)=>new Promise(resolve=>loads.push({signal,resolve,key}))})
  const wait=b.player.play(plan)
  b.player.dispose()
  assert.equal(await wait,'stopped')
  for(const p of loads){assert.ok(p.signal.aborted);p.resolve(p.key)}
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(b.log.sources.length,0)
})

test('仅请求启用的通道，丢失资源、异常时长、拒绝播放均可走纯视觉',async()=>{
  const {player,log,ctx,settings}=make()
  ctx.sampleRate=96000
  settings.engine=0
  assert.equal(await player.play(plan),'playing')
  assert.deepEqual(log.loads,['road','birds'])
  player.dispose()
  ctx.state='suspended'
  assert.equal(await player.play(plan),'visual')
  player.dispose()
  ctx.state='running'
  ctx.decodeAudioData=async()=>({duration:20,numberOfChannels:1,length:80})
  assert.equal(await player.play(plan),'visual')
  player.dispose()
  const fail=make({read(){throw Error()}})
  assert.equal(await fail.player.play(plan),'visual')
  assert.equal(fail.log.sources.length,0)
  assert.equal(radio.read().ducked,false)
})

test('真实读取入口只接受无身份信息的同源固定文件，禁用重定向，不回传本机页面参数',async t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'location')
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,'location',old)
    else delete globalThis.location
  })
  Object.defineProperty(globalThis,'location',{
    value:new URL('https://localhost:12345/game/?profile=private#local-secret'),configurable:true,
  })
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url:String(url),options})
    const key=url.pathname.split('/').pop().slice(0,-4)
    return {ok:true,headers:{get:()=>null},arrayBuffer:async()=>({key,byteLength:32})}
  })
  const {player,ctx}=make({read:undefined})
  const decode=ctx.decodeAudioData
  ctx.decodeAudioData=({key})=>decode(key)
  assert.equal(await player.play(plan),'playing')
  player.dispose()
  assert.deepEqual(calls.map(r=>r.url),['road','car-pass','birds'].map(k=>'https://localhost:12345/audio/field/'+k+'.mp3'))
  for(const {options} of calls){
    assert.equal(options.mode,'same-origin')
    assert.equal(options.redirect,'error')
    assert.equal(options.referrerPolicy,'no-referrer')
    assert.equal(options.credentials,'omit')
    assert.equal(options.body,undefined)
  }
})
