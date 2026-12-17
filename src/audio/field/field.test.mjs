import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {createFieldPlayer} from './index.js'
import {audioBus,resetAudioSettings,setAudioSettings} from '../mixer.js'

// Independent approved names and hashes protect the public sample set. The
// project may ship these six CC0 edits. No private or reference clips here.
const approved={
  birds:'c0e6fc82545721f2d8f620c9c5c25210b3f434c03d688c1bc02d9d78507c5038',
  road:'9e4742ed20b689cc4edc6621e399c11f5177a7761450fc23a5c55614497ed552',
  metro:'d80dd3db905e8251514f7e32963d846b8bfbffb527df548f14b0b655043b7bcb',
  purchase:'b79e8ddd10919533bb86e4ead1dcef7b83df613229dee5137424ec5a75289db9',
  'car-door':'c407a03c5c703760b87e953ab3cdfb39f61f49c45c4160710416e19b08f173a6',
  'car-pass':'83ebc89f1aa02ac670464c924c3ce879b9640eecc4ae3fb15a932771c8d59198',
}
const vehicleClips={
  'car-horn':'d5d74ad6ac30cabeff9b3a4a4992fd879fbdb03058d4fb6e88218eef8f93ac74',
  'car-start':'976da8b7417c941e988eb66bdc73c8cc7a683f028d626adcc21ad8406f833ba8',
}
const lengths={birds:10.5,road:13.65,metro:6.8,purchase:.73,'car-door':.639,'car-pass':5.69,'car-start':1.01,'car-horn':.36}
test('公开 CC0 片段逐个核验发行哈希，六个环境音低于 350 KB，两个新车声低于 12.5 KB',()=>{
  const dir=new URL('../../../public/audio/field/',import.meta.url)
  const docs=readFileSync(new URL('../../../docs/audio-credits.md',import.meta.url),'utf8')
  const credits=readFileSync(new URL('CREDITS.md',dir),'utf8')
  const clips={...approved,...vehicleClips}
  assert.deepEqual(readdirSync(dir).sort(),['CREDITS.md',...Object.keys(clips).map(x=>x+'.mp3')].sort())
  let bytes=0,vehicleBytes=0
  for(const [name,hash] of Object.entries(clips)){
    const data=readFileSync(new URL(name+'.mp3',dir))
    assert.equal(createHash('sha256').update(data).digest('hex'),hash)
    assert.ok(docs.includes(hash)&&docs.includes(name+'.mp3')&&credits.includes(name+'.mp3'))
    if(Object.hasOwn(vehicleClips,name))vehicleBytes+=data.byteLength
    else bytes+=data.byteLength
  }
  assert.ok(bytes<350000)
  assert.ok(vehicleBytes<12500)
  assert.ok(bytes+vehicleBytes<360000)
})

function target(){
  const listeners=new Map()
  return {
    addEventListener(k,fn){listeners.set(k,fn)},
    removeEventListener(k,fn){if(listeners.get(k)===fn)listeners.delete(k)},
    emit(k,e={isTrusted:true}){listeners.get(k)?.(e)},
    size:()=>listeners.size,
  }
}
const settled=()=>new Promise(resolve=>setImmediate(resolve))
function lab(t,portable=false){
  const surface=target(),tab=target()
  surface.navigator={maxTouchPoints:portable?5:0}
  const calls=[],played=[],decoded=[],gates=[]
  const param=()=>({value:0,setTargetAtTime(x){this.value=x},setValueAtTime(x){this.value=x},
    linearRampToValueAtTime(x){this.value=x}})
  const node=()=>({connect(out){this.dest=out},disconnect(){this.dest=null}})
  const ctx={...target(),state:'running',destination:{},currentTime:0,
    createBufferSource:()=>({...node(),start(){played.push(this)},stop(){this.stopped=true;this.onended?.()}}),
    createGain:()=>({...node(),gain:param()}),
    createStereoPanner:()=>({...node(),pan:param()}),
    async decodeAudioData({name}){
      decoded.push(name)
      if(options.decode)await options.decode()
      return {name,numberOfChannels:1,length:48000*lengths[name],duration:lengths[name]}
    }}
  const options={surface,tab,open(){gates.push(1);return ctx},clock:()=>ctx.currentTime*1000,random:()=>0,
    async request(url,config){
      const name=url.split('/').at(-1).replace('.mp3','')
      calls.push({name,url,config})
      if(options.fetch)await options.fetch()
      return {ok:!options.fail,arrayBuffer:async()=>({name,byteLength:12345})}
    }}
  const field=createFieldPlayer(options)
  const tick=(ms,args={})=>{
    ctx.currentTime=ms/1000
    field.updateField({active:true,nearRoad:true,inCar:false,night:false,speed:0,...args})
  }
  const unlock=()=>{tick(0);surface.emit('pointerdown')}
  t.after(()=>{
    field.stopField()
    ctx.state='closed'
    ctx.emit('statechange')
    resetAudioSettings()
  })
  return {surface,tab,ctx,calls,decoded,played,gates,tick,field,options,unlock}
}

test('只有前台场景的可信手势可以解锁，禁用声音时无设备和网络访问',async t=>{
  const {surface,tab,calls,gates,field,tick}=lab(t)
  assert.equal(surface.size(),0)
  tick(0,{active:false})
  surface.emit('pointerdown')
  tick(5)
  assert.equal(field.playField('purchase'),false)
  surface.emit('click',{isTrusted:false})
  surface.emit('keydown',{isTrusted:true,repeat:true})
  setAudioSettings({muted:true})
  surface.emit('touchend')
  assert.equal(gates.length,0)
  assert.equal(calls.length,0)
  setAudioSettings({muted:false})
  surface.emit('keydown')
  surface.emit('click')
  tick(300)
  await settled()
  assert.equal(gates.length,1)
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'/audio/field/road.mp3')
  assert.equal(calls[0].config.credentials,'omit')
  tab.hidden=true
  tab.emit('visibilitychange')
  tick(600)
  assert.equal(tab.size()+surface.size(),0)
  assert.equal(field.playField('car-door'),false)
})

test('首击可等待异步设备恢复，未恢复不请求，迟到的操作不补播',async t=>{
  const {tick,unlock,field,ctx,calls,played}=lab(t)
  ctx.state='suspended'
  unlock()
  assert.equal(field.playField('car-door'),true)
  assert.equal(field.playField('car-door'),false)
  tick(75)
  assert.equal(calls.length,0)
  ctx.state='running'
  tick(190,{nearRoad:false})
  await settled()
  assert.deepEqual(played.map(x=>x.buffer.name),['car-door'])
  field.stopField()
  ctx.state='suspended'
  unlock()
  assert.equal(field.playField('purchase'),true)
  ctx.state='running'
  tick(1200,{nearRoad:false})
  await settled()
  assert.equal(calls.length,1)
})

test('车流单循环，车内、夜晚和高速依次降低底声，离开道路时淡出并复用缓存',async t=>{
  const {tick,unlock,played,ctx,calls,decoded,field,surface,tab}=lab(t)
  unlock()
  for(let i=0;i<80;i++)tick(i*10)
  await settled()
  assert.equal(played.length,1)
  const src=played[0],gain=src.dest.gain,walk=gain.value
  assert.ok(src.loop&&walk>0)
  assert.equal(src.dest.dest,audioBus(ctx,'ambient'))
  tick(820,{inCar:true})
  const car=gain.value
  tick(830,{inCar:true,night:true})
  const night=gain.value
  tick(1100,{inCar:true,night:true,speed:-23})
  assert.ok(walk>car&&car>night&&night>gain.value)
  tick(1250,{nearRoad:false})
  assert.ok(src.stopped&&!src.dest)
  tick(1500)
  assert.equal(played.length,2)
  assert.equal(calls.length,1)
  assert.equal(decoded.length,1)
  field.stopField()
  field.stopField()
  assert.equal(surface.size()+tab.size(),0)
  assert.ok(played.every(source=>source.stopped&&!source.dest))
  assert.equal(ctx.state,'running')
})

test('偶发鸟叫只在白天车外，掠过声在路边通过引擎总线播放，可独立静音',async t=>{
  const {tick,unlock,played,ctx,field}=lab(t)
  unlock()
  tick(0)
  tick(4500)
  await settled()
  assert.deepEqual(played.map(s=>s.buffer.name),['road','birds'])
  tick(4600,{night:true})
  assert.ok(played[1].stopped)
  tick(15000,{night:true})
  await settled()
  const pass=played[2]
  assert.equal(pass.buffer.name,'car-pass')
  assert.equal(pass.dest.dest.dest,audioBus(ctx,'engine'))
  assert.equal(field.playField('car-pass'),false)
  setAudioSettings({engine:0})
  assert.ok(pass.stopped&&!played[0].stopped)
  tick(65000,{night:true})
  assert.equal(field.playField('car-pass'),false)
  setAudioSettings({engine:1})
  tick(68000,{inCar:true})
  assert.equal(field.playField('car-pass'),false)
  assert.equal(played.length,3)
})

test('购买、车门和乘地铁只在请求时播放，地铁过场压掉环境床，静音后释放全部声部',async t=>{
  const {tick,unlock,calls,played,field}=lab(t)
  unlock()
  tick(0)
  for(const clip of ['road','birds','../secret','toString','__proto__',null,['purchase']]){
    assert.equal(field.playField(clip),false)
  }
  for(const clip of ['purchase','car-door']){
    assert.equal(field.playField(clip),true)
    assert.equal(field.playField(clip),false)
  }
  await settled()
  assert.equal(calls.length,3)
  assert.equal(field.playField('metro'),true)
  await settled()
  assert.ok(played[0].stopped)
  tick(1100)
  assert.equal(calls.length,4)
  const metro=played.find(s=>s.buffer.name==='metro')
  metro.onended()
  tick(7100)
  assert.equal(played.filter(s=>s.buffer.name==='road').length,2)
  setAudioSettings({muted:true})
  assert.ok(played.every(s=>!s.dest))
  assert.equal(field.playField('metro'),false)
})

test('后台中止下载，解码中的过期声部不能在新场景复活',async t=>{
  const {tick,unlock,options,calls,field,played,decoded}=lab(t)
  let finish
  options.fetch=()=>new Promise(resolve=>{finish=resolve})
  unlock()
  tick(0)
  tick(100,{active:false})
  assert.ok(calls[0].config.signal.aborted)
  finish()
  await settled()
  assert.equal(decoded.length,0)
  options.fetch=null
  options.decode=()=>new Promise(resolve=>{finish=resolve})
  unlock()
  assert.equal(field.playField('purchase'),true)
  await settled()
  assert.deepEqual(decoded,['purchase'])
  field.stopField()
  options.decode=null
  unlock()
  field.playField('purchase')
  finish()
  await settled()
  assert.deepEqual(decoded,['purchase','purchase'])
  assert.equal(played.length,1)
})

test('资源失败不会每帧重试，慢网的单次音效过期后只留缓存',async t=>{
  const {tick,unlock,options,calls,field,played,ctx}=lab(t)
  options.fail=true
  unlock()
  tick(0)
  await settled()
  options.fail=false
  for(let i=1;i<15;i++)tick(i*250)
  assert.equal(calls.length,1)
  let finish
  options.fetch=()=>new Promise(resolve=>{finish=resolve})
  field.playField('purchase')
  ctx.currentTime=8
  finish()
  await settled()
  assert.equal(played.length,0)
  assert.equal(field.playField('purchase'),true)
  assert.equal(played.length,1)
  assert.equal(calls.length,2)
  options.fetch=null
  tick(31000,{inCar:true})
  await settled()
  assert.equal(calls.length,3)
})

test('长时间未完成的解码会超时，晚到的旧结果不能打断重试',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {unlock,tick,options,played,calls}=lab(t)
  let finish
  options.decode=()=>new Promise(resolve=>{finish=resolve})
  unlock()
  tick(0,{inCar:true})
  await settled()
  tick(7000,{inCar:true})
  t.mock.timers.tick(7000)
  assert.ok(calls[0].config.signal.aborted)
  options.decode=null
  tick(9000,{inCar:true})
  assert.equal(calls.length,1)
  tick(37500,{inCar:true})
  await settled()
  finish()
  await settled()
  assert.equal(calls.length,2)
  assert.equal(played.length,1)
  assert.ok(played[0].loop)
})

test('触屏设备按解码后的 PCM 字节限制缓存，过大时淘汰旧缓冲，仍在播放的声部不中断',async t=>{
  const {unlock,tick,calls,played}=lab(t,true)
  unlock()
  tick(0)
  await settled()
  tick(5000)
  await settled()
  assert.equal(played.length,2)
  assert.ok(!played[0].stopped)
  tick(5250,{nearRoad:false})
  tick(5500)
  await settled()
  assert.deepEqual(calls.map(x=>x.name),['road','birds','road'])
})

test('可信首击等待设备就绪，付款仍优先实录，只有自然结束才释放动作',async t=>{
  const {ctx,unlock,tick,field,calls,played}=lab(t)
  let rendered=0,ended=0
  ctx.state='suspended'
  unlock()
  const pay=()=>field.playHandCue('pay',()=>{rendered++},()=>{ended++})
  const stop=pay()
  tick(100,{nearRoad:false})
  pay()
  assert.equal(calls.length,0)
  ctx.state='running'
  tick(240,{nearRoad:false})
  await settled()
  assert.equal(calls.length,1)
  assert.equal(rendered,0)
  assert.equal(ended,0)
  assert.equal(played[0].buffer.name,'purchase')
  played[0].onended()
  stop()
  assert.equal(ended,1)
})

test('等待首击恢复时取消、过期或静音，均不取录音也不合成',async t=>{
  const {ctx,unlock,tick,field,calls}=lab(t)
  let rendered=0,ended=0
  for(const mode of ['cancel','stale','mute']){
    ctx.state='suspended'
    unlock()
    const stop=field.playHandCue('pay',()=>{rendered++},()=>{ended++})
    if(mode==='cancel')stop()
    if(mode==='mute'){setAudioSettings({master:0});resetAudioSettings()}
    ctx.state='running'
    tick(mode==='stale'?700:100,{nearRoad:false})
    await settled()
    field.stopField()
  }
  assert.equal(ended,3)
  assert.equal(calls.length,0)
  assert.equal(rendered,0)
})

test('解码回调抢在过期计时器前执行，只降级一次，旧解码仅供下次使用',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {ctx,unlock,field,options,calls,played}=lab(t)
  const late=Promise.withResolvers()
  options.decode=()=>late.promise
  unlock()
  let rendered=0
  const pay=()=>field.playHandCue('pay',()=>{rendered++})
  const stop=pay()
  await settled()
  ctx.currentTime=.2
  late.resolve()
  await settled()
  t.mock.timers.tick(7000)
  assert.equal(rendered,1)
  assert.equal(played.length,0)
  stop()
  ctx.currentTime=.6
  pay()
  assert.equal(played[0].buffer.name,'purchase')
  assert.equal(calls.length,1)
  assert.equal(rendered,1)
})
