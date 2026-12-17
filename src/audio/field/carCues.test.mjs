import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {drive,emitDrive} from '../../drive/store.js'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'
import {getEngineProfile} from '../engine/profiles.js'
import {createDriveLayers} from '../engine/driveLayers.js'
import {EngineSound} from '../engine/EngineSound.js'
import {audioBus,resetAudioSettings,setAudioSettings} from '../mixer.js'
import {playHorn} from '../vehicleFx.js'
import {createFieldPlayer} from './index.js'
import {tryCarHorn} from './carCues.js'

const clips={
  'car-horn':{
    author:'DeVern',id:349922,file:'349/349922_2866779-hq.mp3',time:0.360-0,
    preview:'9c273b1dbabd7286e84ee3814c4219b3a36ad714714a1307371307a8eb56f5ba',
    release:'d5d74ad6ac30cabeff9b3a4a4992fd879fbdb03058d4fb6e88218eef8f93ac74',
  },
  'car-start':{
    author:'GiocoSound',id:401554,file:'401/401554_5820033-hq.mp3',time:1.060-0.050,
    preview:'58a71177c330815c0a4b0a1aa1709b7c6f1b01ef9bd92022bdd2fcbb4a48c747',
    release:'976da8b7417c941e988eb66bdc73c8cc7a683f028d626adcc21ad8406f833ba8',
  },
}

test('两段车声的 CC0 链接、作者、预览与派生校验值相互对应，发行文件为单声道 32 kHz',()=>{
  const read=path=>readFileSync(new URL('../../../'+path,import.meta.url))
  const folder='public/audio/field/'
  const docs=read('docs/audio-credits.md').toString().split('### 另两段汽车交互实录')[1].split('\n## ')[0]
  const credits=read(folder+'CREDITS.md').toString()
  for(const text of [docs,credits])assert.ok(text.includes('[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)'))
  for(const [name,clip] of Object.entries(clips)){
    const link='https://freesound.org/people/'+clip.author+'/sounds/'+clip.id+'/'
    for(const text of [docs,credits]){
      const line=text.split('\n').find(s=>s.startsWith('| ['+name+'.mp3]'))
      assert.ok(line.includes(clip.author+' · [')&&line.includes(link))
    }
    assert.ok(docs.includes('https://cdn.freesound.org/previews/'+clip.file))
    assert.ok(docs.includes('| '+name+'.mp3 | `'+clip.release+'` | `'+clip.preview+'` |'))
    // Bare MPEG-1 Layer III, 64 kbps and mono, no ID3 prefix.
    const data=read(folder+name+'.mp3')
    assert.equal(data.readUInt16BE(0)&0xfffe,0xfffa)
    assert.equal(data[2]>>4,5)
    assert.equal((data[2]>>2)&3,2)
    assert.equal(data[3]>>6,3)
  }
})

function target(){
  const fns=new Map()
  return {
    addEventListener(k,f){if(!fns.has(k))fns.set(k,new Set());fns.get(k).add(f)},
    removeEventListener(k,f){fns.get(k)?.delete(f)},
    emit(k,data={}){for(const fn of fns.get(k)||[])fn(data)},
  }
}
const settle=()=>new Promise(resolve=>setImmediate(resolve))

function street(t){
  const calls=[],shots=[],surface=target(),tab=target()
  function node(){
    const param=()=>({value:0,setTargetAtTime(n){this.value=n},cancelScheduledValues(){},
      setValueAtTime(n){this.value=n},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}})
    return {gain:param(),frequency:param(),Q:param(),playbackRate:param(),
      connect(dest){this.dest=dest},disconnect(){this.dest=null},setPeriodicWave(){},
      start(){if(this.buffer&&!this.loop)shots.push(this)},
      stop(){this.stopped=true;this.onended?.()}}
  }
  const ctx={...target(),state:'running',destination:{},currentTime:0,async resume(){},
    createGain:node,createBiquadFilter:node,createOscillator:node,createBufferSource:node,
    sampleRate:8000,createWaveShaper:node,createPeriodicWave:()=>({}),
    createBuffer:(_,n)=>({file:'synth',getChannelData:()=>new Float32Array(n)}),
    async decodeAudioData(data){
      await options.decode?.()
      const duration=clips[data.file].time
      return {file:data.file,duration,length:Math.round(duration*48000),numberOfChannels:1}
    }}
  const options={open:()=>ctx,tab,surface,clock:()=>ctx.currentTime*1000,
    async request(url,init){
      const file=url.split('/').at(-1).replace('.mp3','')
      calls.push({url,file,...init})
      return {ok:!options.offline,arrayBuffer:async()=>({file,byteLength:9000})}
    }}
  const field=createFieldPlayer(options)
  function tick(ms){
    ctx.currentTime=ms/1000
    field.updateField({active:true,nearRoad:false,inCar:!!drive.vehicle,night:true,speed:0})
  }
  const gesture=()=>surface.emit('keydown',{isTrusted:true})
  const layers=new Set()
  function ignition(v=drive.vehicle,ambient=true){
    const layer=createDriveLayers(ctx,getEngineProfile(v.spec.sound),audioBus(ctx,'engine'),ambient&&audioBus(ctx,'ambient'))
    layers.add(layer)
    return ()=>{if(layers.delete(layer))layer.stop()}
  }
  const old={mode:drive.mode,vehicle:drive.vehicle}
  function driver(id='city-hatch',kind='car'){
    drive.mode=id?'drive':'walk'
    drive.vehicle=id?{kind,driving:true,condition:100,spec:VEHICLE_SPECS[id]}:null
    emitDrive()
    return drive.vehicle
  }
  t.after(()=>{
    driver(null)
    for(const layer of layers)layer.stop()
    field.stopField()
    ctx.state='closed'
    ctx.emit('statechange')
    Object.assign(drive,old)
    emitDrive()
    resetAudioSettings()
  })
  tick(0)
  return {ctx,calls,shots,tab,field,gesture,ignition,driver,tick,options,
    files:()=>shots.map(s=>s.buffer.file),requested:()=>calls.map(c=>c.file)}
}

test('首次按键未解码立即发合成声，成功后只发实录，电车可以鸣笛且没有燃油启动音',async t=>{
  const {ctx,calls,shots,gesture,ignition,driver,tick,files,requested,field,options}=street(t)
  const previous=globalThis.window
  globalThis.window={AudioContext:function(){return ctx}}
  t.after(()=>{if(previous)globalThis.window=previous;else delete globalThis.window})
  gesture()
  assert.deepEqual(calls,[])
  const car=driver('city-crossover')
  ignition()
  assert.deepEqual(requested(),['car-horn'])
  assert.equal(playHorn(car),true)
  assert.deepEqual(files(),['synth'])
  await settle()
  assert.deepEqual(files(),['synth'])
  tick(400)
  assert.equal(playHorn(car),true)
  assert.equal(playHorn(car),false)
  assert.deepEqual(files(),['synth','car-horn'])
  assert.equal(shots[1].dest.dest,audioBus(ctx,'ambient'))
  assert.equal(calls[0].url,'/audio/field/car-horn.mp3')
  assert.equal(calls[0].credentials,'omit')
  assert.equal(calls[0].redirect,'error')
  assert.equal(calls.length,1)
  setAudioSettings({ambient:0})
  assert.ok(shots[1].stopped)
  tick(1100)
  assert.equal(playHorn(car),false)
  setAudioSettings({ambient:1})
  ctx.state='suspended'
  assert.equal(playHorn(car),false)
  ctx.state='running'
  field.stopField()
  options.offline=true
  tick(1400)
  gesture()
  await settle()
  assert.equal(playHorn(car),true)
  tick(2200)
  assert.equal(playHorn(car),true)
  assert.deepEqual(files(),['synth','car-horn','synth','synth'])
  assert.deepEqual(requested(),['car-horn','car-horn'])
})

test('只在实际燃油汽车入座触发一次，切菜单不中途重启，快速上下车不串音',async t=>{
  const {ctx,field,driver,gesture,ignition,requested,shots,files}=street(t)
  gesture()
  const car=driver()
  ignition(car,false)() // showroom or standalone engine
  assert.deepEqual(requested(),[])
  const stop=ignition()
  assert.equal(field.playField('car-start'),false)
  assert.equal(field.playField('car-horn'),false)
  await settle()
  assert.deepEqual(requested(),['car-start','car-horn'])
  assert.deepEqual(files(),['car-start'])
  assert.equal(shots[0].dest.dest,audioBus(ctx,'engine'))
  drive.vehicle.paused=true
  stop()
  assert.ok(shots[0].stopped)
  drive.vehicle.paused=false
  ignition()
  assert.deepEqual(files(),['car-start'])
  driver(null)
  driver()
  const old=ignition()
  driver(null)
  driver()
  ignition()
  old()
  assert.deepEqual(files(),['car-start','car-start','car-start'])
  assert.equal(shots[2].stopped,undefined)
  assert.equal(requested().length,2)
})

test('摩托与损坏车不请求汽车录音，未授权设备和迟到的恢复不补点火',async t=>{
  const {ctx,field,gesture,driver,ignition,files,requested,tick}=street(t)
  const car=driver()
  ignition()
  assert.deepEqual(requested(),[])
  gesture()
  await settle()
  assert.deepEqual(requested(),['car-horn'])
  assert.deepEqual(files(),[])
  field.stopField()
  tick(1000)
  ctx.state='suspended'
  gesture()
  driver('gpt-r6','moto')
  ignition()
  driver().condition=0
  ignition()
  driver()
  ignition()
  assert.deepEqual(requested(),['car-horn'])
  ctx.state='running'
  tick(1800)
  await settle()
  assert.deepEqual(requested(),['car-horn','car-horn'])
  assert.deepEqual(files(),[])
  assert.equal(tryCarHorn(ctx,car),false)
})

test('真实引擎能在设备异步恢复时即时启动，首次更新后仅补一次未过期的点火声',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {ctx,driver,gesture,tick,files,requested,shots}=street(t)
  ctx.state='suspended'
  gesture()
  const v=driver()
  const sound=new EngineSound(ctx,v.spec.sound,{
    positional:false,destination:audioBus(ctx,'engine'),ambient:audioBus(ctx,'ambient'),
  })
  t.after(()=>{sound.dispose();t.mock.timers.tick(1800)})
  sound.start()
  assert.equal(sound.running,true)
  assert.deepEqual(requested(),[])
  ctx.state='running'
  tick(82)
  sound.start()
  await settle()
  assert.deepEqual(requested(),['car-start','car-horn'])
  assert.deepEqual(files(),['car-start'])
  sound.stop()
  assert.ok(shots[0].stopped)
})

test('按通道控制预载，初次上车已经静音时解除静音不会补播点火',async t=>{
  const {driver,gesture,ignition,files,requested,tick}=street(t)
  setAudioSettings({engine:0})
  gesture()
  driver()
  ignition()
  await settle()
  assert.deepEqual(requested(),['car-horn'])
  resetAudioSettings()
  tick(100)
  assert.deepEqual(files(),[])
  driver(null)
  driver()
  ignition()
  await settle()
  assert.deepEqual(files(),['car-start'])
})

test('静音、熄火、离开或后台使待解码点火失效，快速返回也不会迟播',async t=>{
  for(const reason of ['mute','engine','stop','leave','hidden','slow']){
    await t.test(reason,async t=>{
      const {tab,driver,gesture,ignition,options,files,calls,tick}=street(t)
      let resolve
      const wait=new Promise(done=>{resolve=done})
      options.decode=()=>wait
      gesture()
      driver()
      const stop=ignition()
      await settle()
      assert.equal(calls[0].file,'car-start')
      if(reason==='stop')stop()
      if(reason==='leave')driver(null)
      if(reason==='hidden'){tab.hidden=true;tab.emit('visibilitychange');tab.hidden=false}
      if(reason==='engine'||reason==='mute'){
        setAudioSettings(reason==='engine'?{engine:0}:{muted:true})
        resetAudioSettings()
      }
      if(reason==='slow')tick(301)
      else assert.ok(calls[0].signal.aborted)
      resolve()
      await settle()
      assert.deepEqual(files(),[])
    })
  }
})
