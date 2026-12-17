import test from 'node:test'
import assert from 'node:assert/strict'
import {createExchange} from './direct.js'

const first='1'.repeat(32),second='2'.repeat(32)
const envelope=(id=first,type='offer',expires=120000)=>({
  id,name:7,description:{type,sdp:'fixture'},expires,
})

function setup(){
  let time=0,current=null,seq=0
  const ui={stage:'idle',invite:'',error:''}
  const calls=[],stops=[],encoded=[],decoded=new Map()
  const patch=change=>Object.assign(ui,change)
  const h={ui,calls,stops,encoded,decoded,tick:ms=>{time+=ms}}
  const session=options=>{
    const s={...options,offers:0,answers:0,accepts:0,live:false,pc:{
      async offer(){s.offers++;return {type:'offer'}},
      async answer(){s.answers++;return {type:'answer'}},
      async accept(){s.accepts++;return h.accept?.promise??true},
    }}
    calls.push(s)
    return current=s
  }
  function stop(error=''){
    current=null
    h.exchange.clear()
    stops.push(error)
    patch({stage:'idle',invite:'',error})
  }
  h.stop=stop
  h.exchange=createExchange({patch,session,stop,now:()=>time,active:()=>current,
    generate:()=>String(++seq).repeat(32),
    async encode(data){
      encoded.push(data)
      return h.encoding?.promise??'encoded'
    },
    async decode(code){
      if(!decoded.has(code))throw Error('private-fixture')
      return decoded.get(code)
    },
  })
  return h
}

test('手动邀请默认只在本地收集，回执必须匹配方向、标识和原始截止时间，最多接受一次',async()=>{
  const h=setup(),x=h.exchange
  for(const name of [0,33,'1',false])await x.make(name,false)
  assert.equal(h.calls.length,0)
  await x.make(1,false)
  assert.equal(h.ui.stage,'offer')
  assert.equal(h.ui.expiry,120000)
  const [a]=h.calls
  assert.equal(a.initiator,true)
  assert.equal(a.manual,true)
  assert.deepEqual(a.config.iceServers,[])
  assert.equal(h.encoded[0].id,first)
  assert.equal(h.encoded[0].name,1)
  await x.make(2,true)
  assert.equal(h.calls.length,1)
  for(const invalid of [envelope(),envelope(second,'answer'),envelope(first,'answer',119999)]){
    h.decoded.set('reply',invalid)
    await x.complete('reply')
    assert.equal(a.accepts,0)
    assert.equal(h.ui.stage,'offer')
    assert.ok(h.ui.error)
  }
  h.decoded.set('reply',envelope(first,'answer'))
  await x.complete('reply')
  await x.complete('reply')
  assert.equal(a.accepts,1)
  assert.equal(a.peer,7)
  assert.equal(h.ui.stage,'connecting')
  assert.equal(h.ui.invite,'')
  a.live=true
  h.tick(121000)
  x.expire()
  assert.equal(h.stops.length,0)
})

test('手动应答沿用原邀请有效期和标识，已交换的旧邀请不能在同页重新开通话',async()=>{
  const h=setup(),x=h.exchange
  h.tick(75000)
  h.decoded.set('original',envelope())
  h.decoded.set('same-id',envelope())
  h.decoded.set('other',envelope(second))
  await x.make(2,true,'original')
  assert.equal(h.calls[0].initiator,false)
  assert.equal(h.calls[0].peer,7)
  assert.equal(h.calls[0].answers,1)
  assert.equal(h.calls[0].config.iceServers.length,1)
  assert.equal(h.ui.stage,'reply')
  assert.equal(h.ui.expiry,120000)
  assert.deepEqual(h.encoded[0],{id:first,name:2,description:{type:'answer'},expires:120000})
  h.calls[0].live=true
  x.clear()
  h.stop()
  await x.make(3,false,'same-id')
  assert.equal(h.calls.length,1)
  assert.equal(h.ui.invite,'')
  await x.make(3,false,'other')
  assert.equal(h.calls.length,2)
})

test('撤回后旧解码无论成功或失败，都不能抢占新会话、更新界面或释放新锁',async()=>{
  for(const reject of [false,true]){
    const h=setup(),x=h.exchange
    const old=Promise.withResolvers(),fresh=Promise.withResolvers()
    h.decoded.set('old',old.promise)
    h.decoded.set('fresh',fresh.promise)
    const firstAttempt=x.make(1,false,'old')
    h.stop()
    const next=x.make(2,false,'fresh')
    if(reject)old.reject(Error('private-fixture'))
    else old.resolve(envelope())
    await firstAttempt
    assert.equal(h.calls.length,0)
    assert.equal(h.ui.stage,'checking')
    assert.equal(h.ui.error,'')
    await x.make(3,false)
    assert.equal(h.calls.length,0)
    fresh.resolve(envelope(second))
    await next
    assert.equal(h.calls.length,1)
    assert.equal(h.calls[0].name,2)
    assert.equal(h.encoded[0].id,second)
  }
})

test('旧邀请编码或接受回执的异步结果不得覆盖新邀请、错误或解锁新操作',async()=>{
  for(const step of ['encoding','accept']){
    const h=setup(),x=h.exchange,late=Promise.withResolvers()
    h[step]=late
    const reached=Promise.withResolvers()
    if(step==='accept'){
      await x.make(1,false)
      h.decoded.set('reply',envelope(first,'answer'))
    }
    // Resolve this checkpoint only once the old operation is waiting for
    // the actual simulated encoder or RTC accept, without wall-clock sleeps.
    const pending=late.promise
    Object.defineProperty(late,'promise',{get(){reached.resolve();return pending}})
    const old=step==='encoding'?x.make(1,false):x.complete('reply')
    await reached.promise
    h.stop()
    h[step]=null
    const fresh=Promise.withResolvers()
    h.decoded.set('new',fresh.promise)
    const next=x.make(2,false,'new')
    late.resolve('stale')
    await old
    await x.make(3,false)
    assert.equal(h.calls.length,1)
    assert.equal(h.ui.stage,'checking')
    assert.equal(h.ui.invite,'')
    fresh.resolve(envelope(second))
    await next
    assert.equal(h.calls.length,2)
    assert.equal(h.calls[1].name,2)
  }
})

test('操作期间跨越截止时间时，不发过期邀请、不调用过期回执，也不等轮询补救',async()=>{
  for(const step of ['decode','encoding','reply']){
    const h=setup(),x=h.exchange,late=Promise.withResolvers()
    h.decoded.set('delayed',late.promise)
    if(step==='encoding')h.encoding=late
    if(step==='reply')await x.make(1,false)
    const pending=step==='reply'?x.complete('delayed'):x.make(1,false,step==='decode'?'delayed':'')
    h.tick(120000)
    late.resolve(step==='encoding'?'stale':envelope(first,step==='reply'?'answer':'offer'))
    await pending
    assert.equal(h.ui.invite,'')
    assert.equal(h.ui.stage,'idle')
    assert.equal(h.calls.length,step==='decode'?0:1)
    assert.ok(h.calls.every(s=>s.accepts===0))
  }
})

test('过期撤回一次，无效描述和反向回执不会触发通话或显示原始异常',async()=>{
  const h=setup(),x=h.exchange
  await x.make(2,false,'not-a-code')
  assert.equal(h.ui.stage,'idle')
  assert.ok(h.ui.error&&!h.ui.error.includes('private-fixture'))
  h.decoded.set('answer',envelope(first,'answer'))
  await x.make(2,false,'answer')
  assert.equal(h.calls.length,0)
  await x.make(2,false)
  h.tick(119999)
  x.expire()
  assert.equal(h.ui.stage,'offer')
  h.tick(1)
  x.expire()
  x.expire()
  assert.equal(h.ui.stage,'idle')
  assert.equal(h.stops.length,1)
})
