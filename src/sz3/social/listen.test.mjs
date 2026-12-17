import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createListening} from './listen.js'
import {sendPacket} from './call/wire.js'

function pair(){
  const fx={time:0}
  function mock(){
    const device={begins:0,stops:0,messages:[],notes:[],offset:-1}
    device.channel={readyState:'open',bufferedAmount:0,send:text=>device.messages.push(JSON.parse(text))}
    const radio={singleTrack(id){
      if(device.mute)return null
      device.begins++
      device.track=id
      return {ready:()=>device.ready!==false,elapsed:()=>device.head??5200,align(ms){device.offset=ms;return !device.ended},
        current:()=>!!device.track,release(){device.stops++;device.track=null}}
    }}
    const session=createListening({songs:[{id:'morning'},{id:'after'}],radio,now:()=>fx.time,
      notify:(m,text)=>{device.duet=m;device.mode=m?.mode;if(text)device.notes.push(text)},
      send:m=>!device.down&&sendPacket(device.channel,m)})
    return Object.assign(device,session,{sendTo(other){
      const next=device.messages.shift()
      assert.equal(next.op,'listen')
      other.receive(next.value)
      return next.value
    }})
  }
  return Object.assign(fx,{a:mock(),b:mock()})
}
function congested(){
  const p=pair(),{a,b}=p
  assert.ok(a.start('morning'))
  p.offer=a.sendTo(b)
  b.channel.bufferedAmount=65536
  p.time=5000
  assert.equal(b.accept(),false)
  assert.equal(a.mode,'offered')
  assert.equal(b.mode,'incoming')
  assert.equal(b.duet.id,'morning')
  assert.match(b.duet.joinError,/加入没发出去.*网络恢复/)
  assert.equal(b.messages.length,0)
  assert.equal(b.track,null)
  assert.equal(b.stops,1)
  return p
}
test('加入未入队立即释放，恢复后须再次点击，用原票加入并清除提示',()=>{
  const p=congested(),{a,b,offer}=p
  b.channel.bufferedAmount=0
  p.time=14000
  b.expire()
  b.receive(['at',offer[1],offer[2],5000])
  assert.equal(b.begins,1)
  assert.equal(b.messages.length,0)
  assert.equal(b.offset,-1)
  assert.ok(b.accept())
  assert.equal(b.begins,2)
  assert.deepEqual(b.duet,{mode:'waiting',id:'morning'})
  assert.deepEqual(b.sendTo(a),['join',...offer.slice(1)])
  a.sendTo(b)
  assert.deepEqual(b.duet,{mode:'playing',id:'morning'})
  a.stop()
  a.sendTo(b)
  assert.equal(b.duet,null)
  assert.equal(b.stops,2)
  assert.equal(a.stops,1)
})
test('连续失败与重复来邀均不延长原期限，到期点击不会起播，旧票不复活',()=>{
  const p=congested(),{b,offer}=p
  p.time=29999
  b.receive(offer)
  assert.equal(b.accept(),false)
  assert.equal(b.mode,'incoming')
  assert.equal(b.stops,2)
  b.channel.bufferedAmount=0
  p.time=30000
  assert.equal(b.accept(),false)
  assert.equal(b.duet,null)
  assert.match(b.notes.at(-1),/过期.*重新邀请/)
  b.receive(offer)
  assert.equal(b.accept(),false)
  assert.equal(b.begins,2)
  assert.equal(b.stops,2)
  assert.deepEqual(b.messages.map(m=>m.value[0]),['end'])
})
test('堵塞时拒绝，即使结束包发不出去，恢复后也不再接受原邀请',()=>{
  const {b,offer}=congested()
  b.stop()
  b.channel.bufferedAmount=0
  b.receive(offer)
  b.expire()
  assert.equal(b.duet,null)
  assert.equal(b.accept(),false)
  assert.equal(b.stops,1)
  assert.equal(b.messages.length,0)
})
test('临近到期重试已发出，迟到的起播包不能延长邀请',()=>{
  const p=congested(),{b,offer}=p
  p.time=29990
  b.channel.bufferedAmount=0
  assert.ok(b.accept())
  assert.equal(b.mode,'waiting')
  p.time=30000
  b.receive(['at',offer[1],offer[2],5300])
  assert.equal(b.duet,null)
  assert.equal(b.offset,-1)
  assert.equal(b.stops,2)
  assert.match(b.notes.at(-1),/重新邀请/)
})
test('对端结束后换歌，旧邀请、旧结束包和旧位置均不干扰新歌',()=>{
  const {a,b,offer}=congested()
  a.stop()
  const end=a.sendTo(b)
  assert.equal(b.duet,null)
  assert.equal(b.accept(),false)
  assert.equal(b.stops,1)
  assert.ok(a.start('after'))
  a.sendTo(b)
  assert.deepEqual(b.duet,{mode:'incoming',id:'after'})
  b.channel.bufferedAmount=0
  assert.ok(b.accept())
  b.receive(end)
  b.receive(['at',offer[1],offer[2],9000])
  assert.equal(b.offset,-1)
  assert.equal(b.track,'after')
  b.close()
  assert.equal(b.stops,2)
  assert.equal(b.duet,null)
  assert.equal(b.accept(),false)
})
test('接收方须手动点唱。一次确认只接受一次起播指令，单击任一端均能停下',()=>{
  const p=pair(),{a,b}=p
  assert.ok(a.start('morning'))
  const intro=a.sendTo(b)
  assert.equal(intro.length,4)
  assert.equal(b.mode,'incoming')
  assert.equal(b.begins,0)
  assert.ok(b.accept())
  assert.equal(b.begins,1)
  assert.equal(b.mode,'waiting')
  b.sendTo(a)
  assert.equal(a.mode,'playing')
  p.time+=180
  const at=a.sendTo(b)
  assert.equal(b.offset,5290)
  assert.equal(b.mode,'playing')
  b.receive([...at.slice(0,3),50000])
  assert.equal(b.offset,5290)
  b.stop()
  b.sendTo(a)
  assert.equal(a.stops,1)
  assert.equal(b.stops,1)
  assert.equal(a.mode,undefined)
})
test('对端发来的任意链接、伪造加入、畸形时钟、过期和重播都不能打开本机声音',()=>{
  const p=pair(),{a,b}=p
  for(const op of ['offer','join','at','end']){
    for(const data of [[op,1,'https://invalid.invalid/',0],[op,1,'after',NaN],
      [op,0,'after',1],[op,2,'after',650000],[op,2,'after',1,1]]){
      b.receive(data)
    }
  }
  assert.equal(b.mode,undefined)
  a.start('morning')
  const offer=a.sendTo(b)
  b.receive(['join',offer[1],offer[2],0])
  b.receive(['at',offer[1],offer[2],300])
  p.time+=30001
  assert.equal(b.accept(),false)
  assert.equal(b.begins,0)
  assert.equal(b.mode,undefined)
  a.expire()
  assert.equal(a.stops,1)
})
test('结束、拒绝、双方同时邀请和断连不启动下一首',()=>{
  const p=pair(),{a,b}=p
  a.start('morning')
  a.sendTo(b)
  b.stop()
  b.sendTo(a)
  assert.equal(a.stops,1)
  assert.equal(b.begins,0)
  assert.equal(a.start('morning'),false)
  p.time+=4000
  assert.ok(a.start('morning'))
  assert.ok(b.start('after'))
  a.sendTo(b);b.sendTo(a)
  assert.equal(a.stops,2)
  assert.equal(b.stops,1)
  assert.equal(b.mode,undefined)
  a.close();b.close()
  assert.equal(b.stops,1)
})
test('本地静音、跳过曲目、收不到起播位置和频道失效都能安全返回',()=>{
  const p=pair(),{a,b}=p
  b.mute=true
  assert.equal(b.start('after'),false)
  assert.equal(b.begins,0)
  a.start('after')
  a.sendTo(b)
  assert.equal(b.accept(),false)
  assert.match(b.duet.joinError,/本机暂时无法播放/)
  assert.equal(b.stops,0)
  b.mute=false
  assert.ok(b.accept())
  assert.equal(b.duet.joinError,undefined)
  a.track=null
  a.expire()
  assert.equal(a.mode,undefined)
  p.time+=6501
  b.expire()
  assert.equal(b.mode,undefined)
  assert.equal(b.stops,1)
  b.close()
  b.down=true
  assert.equal(b.start('after'),false)
  assert.equal(b.stops,2)
})
test('冷启动后由接收方校时。仅接受一次应答，断网、误差小、卡顿和旧会话不强制定位',()=>{
  const p=pair(),{a,b}=p
  a.start('morning')
  const [,ticket,id]=a.sendTo(b)
  b.accept()
  b.sendTo(a)
  a.sendTo(b)
  assert.equal(b.offset,5200)
  b.ready=false
  p.time+=1800
  b.expire()
  assert.equal(b.messages.length,0)
  b.ready=true
  p.time+=500
  b.expire()
  a.head=7500
  b.head=200
  b.sendTo(a)
  p.time+=76
  const reply=a.sendTo(b)
  assert.equal(b.offset,7538)
  for(const bad of [reply,['sample',ticket,id,20000],['at',ticket,id,22000]])b.receive(bad)
  assert.equal(b.offset,7538)
  p.time+=12500
  b.expire()
  b.sendTo(a)
  p.time+=2000
  a.sendTo(b)
  assert.equal(b.offset,7538)
  p.time+=11000
  b.expire()
  a.head=30200
  b.head=30400
  b.sendTo(a)
  a.sendTo(b)
  assert.equal(b.offset,7538)
  a.receive(['check',ticket,id,0])
  assert.equal(a.messages.length,0)
  b.stop()
  p.time+=13000
  b.expire()
  b.receive(['sample',ticket,id,43000])
  assert.equal(b.offset,7538)
  assert.equal(b.messages.length,1)
  assert.equal(b.messages[0].value[0],'end')
})

test('同听面板在原歌曲下显示失败原因、重试和拒绝，换歌或结束后清除',async()=>{
  const {registerHooks}=await import('node:module')
  const {readFileSync}=await import('node:fs')
  const {transformSync}=await import('rolldown/experimental')
  const {createElement}=await import('react')
  const {renderToStaticMarkup}=await import('react-dom/server')
  const {songs}=await import('../../audio/radio/songs.js')
  const mock=source=>({format:'module',shortCircuit:true,source})
  const hooks=registerHooks({load(url,context,next){
    if(url.endsWith('/social/runtime.js'))return mock('export const circle={}')
    if(url.endsWith('/social/listen.css'))return mock('')
    if(url.endsWith('/social/Listen.jsx'))
      return mock(transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code)
    return next(url,context)
  }})
  try{
    const {default:Listen}=await import('./Listen.jsx')
    const render=duet=>renderToStaticMarkup(createElement(Listen,{duet}))
    const {b}=congested()
    const failed=render({...b.duet,id:songs[0].id})
    assert.ok(failed.includes(songs[0].title))
    assert.match(failed,/role="alert">加入没发出去.*网络恢复/)
    assert.match(failed,/data-listen="join">重试加入/)
    assert.match(failed,/data-listen="stop">这次不了/)
    assert.doesNotMatch(failed,/播放并邀请|一起听首歌/)
    const fresh=render({mode:'incoming',id:songs[1].id})
    assert.match(fresh,/加入同听/)
    assert.doesNotMatch(fresh+render(null),/重试加入|role="alert"/)
  }finally{hooks.deregister()}
})
