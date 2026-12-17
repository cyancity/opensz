import test from 'node:test'
import assert from 'node:assert/strict'
import {createRadio} from './index.js'
import {audioBus,resetAudioSettings,setAudioSettings} from '../mixer.js'

const tracks=['a','b','c'].map(id=>({id,title:id,artist:'fixture',src:'audio/test/'+id+'.mp3'}))
const flush=async()=>{await Promise.resolve();await Promise.resolve()}

class Events{
  listeners=new Map()
  addEventListener(name,fn){
    if(!this.listeners.has(name))this.listeners.set(name,new Set())
    this.listeners.get(name).add(fn)
  }
  removeEventListener(name,fn){this.listeners.get(name)?.delete(fn)}
  emit(name,payload={}){
    for(const fn of this.listeners.get(name)??[])fn(payload)
  }
  count(){return Array.from(this.listeners.values()).reduce((n,set)=>n+set.size,0)}
}

function setup(t,{saved,saveData=false,web=true,library=tracks,storage=true}={}){
  resetAudioSettings()
  const h={media:[],inputs:0,plays:[],opens:0,writes:[],fail:null,delays:[],sources:0}
  const host=h.host=new Events(),tab=h.tab=new Events(),ctx=h.ctx=new Events()
  host.document=tab
  host.location=new URL('https://city.invalid/demo?profile=private#local')
  host.navigator={connection:{saveData}}
  host.localStorage={
    getItem(){if(!storage)throw Error();return JSON.stringify(saved)},
    setItem(k,v){if(!storage)throw Error();h.writes.push([k,JSON.parse(v)])},
  }
  class Media{
    paused=true
    ended=false
    src=''
    volume=1
    currentTime=0
    setAttribute(){}
    play(){
      h.plays.push(this.src)
      this.paused=false
      this.ended=false
      if(h.fail){
        this.paused=true
        return Promise.reject(Object.assign(Error(),{name:h.fail}))
      }
      return h.delays.shift()?.promise??Promise.resolve()
    }
    pause(){this.paused=true}
    load(){this.error=null;this.currentTime=0;this.ended=false}
    removeAttribute(k){if(k==='src')this.src=''}
    finish(){this.ended=this.paused=true;this.onended?.()}
  }
  tab.createElement=tag=>{
    assert.equal(tag,'audio')
    const element=new Media()
    if(h.fixedVolume)Object.defineProperty(element,'volume',{get:()=>1,set:()=>{}})
    h.media.push(element)
    return element
  }
  function node(){
    return {connect(next){this.dest=next;return next},disconnect(){this.dest=null}}
  }
  Object.assign(ctx,{
    destination:{},state:'running',currentTime:2,
    createGain(){
      const set=function(value){this.value=value}
      return {...node(),gain:{value:1,setTargetAtTime:set,setValueAtTime:set,cancelScheduledValues(){}}}
    },
    createMediaElementSource(media){
      assert.equal(media,h.media.at(-1))
      h.sources++
      return h.source=node()
    },
  })
  const c=h.c=createRadio({host,library,open:()=>{h.opens++;return web?ctx:null}})
  const clean=[]
  h.mount=scene=>{
    const off=c.mount(scene)
    clean.push(off)
    return off
  }
  t.after(async()=>{
    for(const off of clean)off()
    await flush()
    ctx.state='closed'
    ctx.emit('statechange')
    resetAudioSettings()
  })
  return h
}

test('空曲库、无效路径、默认关闭和只切换曲目都不打开设备或发请求，存储受限可用',async t=>{
  const source=[null,...['../test.mp3','https://other.invalid/a.mp3','audio/../a.mp3',
    'audio/a.mp3?token=x','audio/a.mp3#x','data:audio/ogg,abc','audio/test.txt'].map(src=>({...tracks[0],src}))]
  const empty=setup(t,{library:source})
  empty.mount('drive')
  assert.equal(empty.c.read().status,'empty')
  assert.equal(empty.c.toggle(),false)
  assert.equal(empty.c.next(),false)
  assert.equal(empty.host.count(),0)
  assert.equal(empty.opens,0)
  const h=setup(t,{storage:false})
  h.mount('roof')
  h.host.emit('click',{isTrusted:true})
  h.c.previous()
  assert.equal(h.c.read().status,'off')
  assert.equal(h.c.read().song.id,'c')
  assert.equal(h.opens,0)
  assert.equal(h.media.length,0)
  h.c.toggle()
  await flush()
  assert.equal(h.c.read().status,'playing')
  assert.deepEqual(h.plays,['https://city.invalid/audio/test/c.mp3'])
  h.c.setEnabled(false)
  assert.ok(h.media[0].paused)
  assert.equal(h.media[0].src,'')
  assert.equal(h.c.read().status,'off')
})

test('记住偏好但不自动启动，首次有效前台手势同步播放，省流量模式仍需明确点播',async t=>{
  const saved={enabled:true,id:'b'}
  const h=setup(t,{saved}),c=h.c
  h.mount('street')
  assert.equal(c.read().status,'waiting')
  for(const e of [{isTrusted:false},{isTrusted:true,repeat:true},{isTrusted:true,isComposing:true},
    {isTrusted:true,target:{closest:()=>true}},{isTrusted:true,button:2}])h.host.emit('pointerdown',e)
  assert.equal(h.media.length,0)
  h.host.emit('touchend',{isTrusted:true})
  h.host.emit('click',{isTrusted:true})
  assert.equal(h.plays.length,1)
  assert.equal(h.media[0].preload,'none')
  assert.equal(c.read().song.id,'b')
  h.media[0].finish()
  await flush()
  assert.equal(c.read().song.id,'c')
  assert.equal(h.plays.length,2)
  assert.deepEqual(h.writes.at(-1),['opensz.radio.v1',{id:'c',enabled:true}])
  const limited=setup(t,{saved,saveData:true})
  limited.mount()
  limited.host.emit('keydown',{isTrusted:true})
  assert.equal(limited.opens,0)
  limited.c.toggle()
  assert.equal(limited.plays.length,1)
  limited.media[0].finish()
  await flush()
  assert.equal(limited.c.read().status,'waiting')
  assert.equal(limited.plays.length,1)
})

test('共用音乐总线与唯一音源，驾驶、天台、街道切换及重复挂载不叠播或重载',async t=>{
  const h=setup(t),c=h.c
  const off=h.mount('street')
  let changes=0
  const unsub=c.subscribe(()=>changes++)
  c.toggle()
  await flush()
  const volume=h.source.dest,bus=audioBus(h.ctx,'music')
  assert.equal(volume.dest,bus)
  assert.equal(bus.dest.dest,h.ctx.destination)
  c.setScene('drive')
  assert.equal(c.read().scene,'drive')
  const leave=h.mount('roof')
  assert.equal(c.read().scene,'roof')
  assert.equal(h.plays.length,1)
  leave()
  assert.equal(c.read().scene,'drive')
  assert.equal(h.plays.length,1)
  setAudioSettings({master:.5,music:.36,engine:.12})
  assert.equal(bus.gain.value,.36)
  assert.equal(bus.dest.gain.value,.5)
  assert.equal(volume.gain.value,.2)
  assert.equal(h.sources,1)
  assert.equal(h.opens,1)
  const before=changes
  unsub()
  off()
  const remount=h.mount('street')
  await flush()
  assert.equal(h.media.length,1)
  assert.equal(h.sources,1)
  assert.equal(changes,before)
  assert.equal(h.plays.length,1)
  remount()
  await flush()
  assert.equal(h.host.count()+h.tab.count(),0)
  assert.equal(h.source.dest,null)
  assert.ok(h.media[0].paused)
  assert.equal(h.media[0].src,'')
  assert.equal(h.ctx.state,'running')
})

test('好友、旁白和预览按最强衰减叠加，录制、过场和音乐静音阻止恢复直到所有暂停原因消失',async t=>{
  const h=setup(t),c=h.c
  h.mount()
  setAudioSettings({muted:true})
  c.toggle()
  assert.equal(c.read().status,'muted')
  assert.equal(h.opens,0)
  setAudioSettings({muted:false})
  await flush()
  const element=h.media[0],level=h.source.dest.gain,full=level.value
  element.currentTime=32
  const old=c.focus('voice',true)
  const voice=c.focus('voice',true)
  const talking=level.value
  assert.ok(talking>0&&talking<full/4)
  old()
  assert.equal(level.value,talking)
  const speech=c.focus('speech')
  const preview=c.focus('preview')
  assert.ok(level.value<talking)
  voice()
  preview()
  assert.ok(level.value>talking&&level.value<full)
  speech()
  assert.equal(level.value,full)
  assert.equal(h.plays.length,1)
  const finish=c.focus('recording')
  const transit=c.focus('transition')
  assert.equal(c.read().status,'paused')
  assert.ok(element.paused)
  assert.equal(level.value,0)
  finish()
  assert.equal(h.plays.length,1)
  setAudioSettings({music:0})
  transit()
  assert.equal(c.read().status,'muted')
  assert.equal(h.plays.length,1)
  setAudioSettings({master:0,music:1})
  assert.equal(h.plays.length,1)
  setAudioSettings({master:1})
  await flush()
  assert.equal(h.plays.length,2)
  assert.equal(element.currentTime,32)
  c.focus('pause',true)
  c.setEnabled(false)
  c.focus('pause',false)
  assert.equal(h.plays.length,2)
  assert.equal(c.read().status,'off')
})

test('失焦、隐藏、返回缓存、设备中断与用户暂停分别生效，系统中断须手动重试',async t=>{
  const h=setup(t),c=h.c
  h.mount()
  c.toggle()
  await flush()
  const player=h.media[0]
  h.host.emit('blur')
  h.tab.hidden=true
  h.tab.emit('visibilitychange')
  h.host.emit('pagehide')
  h.host.emit('focus')
  assert.ok(player.paused)
  assert.equal(h.plays.length,1)
  h.host.emit('pageshow')
  assert.equal(h.plays.length,1)
  h.tab.hidden=false
  h.tab.emit('visibilitychange')
  await flush()
  assert.equal(h.plays.length,2)
  h.ctx.state='interrupted'
  h.ctx.emit('statechange')
  assert.equal(c.read().status,'blocked')
  assert.ok(player.paused)
  h.ctx.state='running'
  h.ctx.emit('statechange')
  h.host.emit('click',{isTrusted:true})
  assert.equal(h.plays.length,2)
  c.toggle()
  await flush()
  assert.equal(c.read().status,'playing')
  player.pause()
  player.onpause()
  assert.equal(c.read().status,'blocked')
  assert.equal(h.plays.length,3)
})

test('迟到的播放承诺、错误及上一首的结束回调不干扰新曲，不会在用户停止后重新出声',async t=>{
  const h=setup(t),c=h.c
  h.mount()
  const stale=Promise.withResolvers(),late=Promise.withResolvers()
  h.delays.push(stale)
  c.toggle()
  const element=h.media[0]
  const oldEnd=element.onended,oldError=element.onerror
  c.next()
  oldEnd()
  oldError()
  stale.reject(Error('stale'))
  await flush()
  assert.equal(c.read().status,'playing')
  assert.equal(c.read().song.id,'b')
  assert.equal(h.plays.length,2)
  assert.equal(h.media.length,1)
  h.delays.push(late)
  c.next()
  c.toggle()
  element.paused=false
  late.resolve()
  await flush()
  assert.ok(element.paused)
  assert.equal(c.read().status,'off')
  assert.equal(h.sources,1)
  assert.equal(h.opens,1)
})

test('拒绝自动播放、流媒体故障和超时均无自动重试循环，用户可切歌重试',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const h=setup(t),c=h.c
  h.mount()
  h.fail='NotAllowedError'
  c.toggle()
  await flush()
  assert.equal(c.read().status,'blocked')
  assert.ok(h.media[0].paused)
  setAudioSettings({music:.6})
  t.mock.timers.tick(30000)
  assert.equal(h.plays.length,1)
  h.fail=null
  c.toggle()
  await flush()
  assert.equal(c.read().status,'playing')
  const element=h.media[0]
  element.error={code:2}
  element.onerror()
  assert.equal(c.read().status,'error')
  assert.equal(element.src,'')
  c.previous()
  await flush()
  assert.equal(c.read().song.id,'c')
  assert.equal(c.read().status,'playing')
  element.onwaiting()
  t.mock.timers.tick(9000)
  element.onwaiting()
  t.mock.timers.tick(3000)
  assert.equal(c.read().status,'error')
  assert.ok(element.paused)
  t.mock.timers.tick(60000)
  assert.equal(h.plays.length,3)
})

test('纯 HTML 音频遵循音乐和总音量，音量不可控时宁可不播',async t=>{
  const h=setup(t,{web:false})
  h.mount()
  h.c.toggle()
  await flush()
  const element=h.media[0]
  assert.equal(element.volume,.24)
  setAudioSettings({master:.5,music:.5})
  assert.equal(element.volume,.06)
  h.c.focus('voice',true)
  assert.ok(element.volume<.02)
  setAudioSettings({muted:true})
  assert.equal(element.muted,true)
  assert.ok(element.paused)
  const restricted=setup(t,{web:false})
  restricted.fixedVolume=true
  restricted.mount()
  restricted.c.toggle()
  assert.equal(restricted.c.read().status,'unsupported')
  assert.equal(restricted.plays.length,0)
  assert.ok(restricted.media[0].paused)
})

test('一次同听不写入个人偏好，结束恢复原曲进度，拒绝旧句柄',async t=>{
  const h=setup(t)
  h.mount('street')
  const c=h.c
  assert.equal(c.singleTrack('missing'),null)
  assert.equal(h.plays.length,0)
  c.toggle()
  await flush()
  h.media[0].currentTime=10.25
  const song=c.singleTrack('c')
  assert.ok(song)
  await flush()
  assert.equal(c.read().song.id,'c')
  assert.equal(song.align(1250),true)
  assert.equal(song.elapsed(),1250)
  assert.equal(song.align(-1),false)
  assert.equal(song.align(610000),false)
  assert.equal(c.singleTrack('b'),null)
  h.media[0].finish()
  await flush()
  assert.equal(c.read().song.id,'a')
  assert.equal(h.media[0].currentTime,10.25)
  assert.equal(h.writes.length,1)
  assert.equal(song.align(6666),false)
  song.release()
  assert.equal(c.read().song.id,'a')
  c.toggle()
  const next=c.singleTrack('b')
  await flush()
  next.release()
  assert.equal(c.read().enabled,false)
  assert.equal(h.media[0].paused,true)
  assert.equal(h.writes.length,2)
})
test('同听尊重本地静音，手动切台始终优先',async t=>{
  const h=setup(t)
  h.mount('roof')
  setAudioSettings({muted:true})
  assert.equal(h.c.singleTrack('a'),null)
  assert.equal(h.plays.length,0)
  setAudioSettings({muted:false})
  const pair=h.c.singleTrack('a')
  await flush()
  h.c.next()
  pair.release()
  assert.equal(pair.current(),false)
  assert.equal(h.c.read().song.id,'b')
})
