import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makePermit} from './permit.js'
import {roofPose,gestureNames} from '../../sz3/social/pose.js'
import {createPresence} from '../../sz3/social/presence.js'
import {validState} from '../../sz3/social/roomRules.js'
import {createCamera} from './session.js'
import {latest} from './watch.js'

function friends(){
  let t=0
  const clock=()=>t
  const advance=n=>{t+=n}
  function make(id,x){
    const state=roofPose({x,z:0,yaw:1,pitch:0},{height:165})
    const room={id,stage:'live',people:[{id:1,name:1,online:true},{id:2,name:2,online:true}]}
    const book=makePermit(clock)
    const tracks=createPresence(clock)
    tracks.roster(room.people,id)
    function receive(peer){
      tracks.update(3-id,peer)
      book.observe(room,latest({frames:tracks.list},clock()),state)
    }
    const send=()=>book.outgoing(state)
    const observe=()=>book.observe(room,latest({frames:tracks.list},clock()),state)
    return {room,state,book,send,receive,observe,status:book.getState}
  }
  const a=make(1,0),b=make(2,1.2)
  function tick(ms=150){
    advance(ms)
    const sa=a.send(),sb=b.send()
    assert.ok(validState(sa)&&validState(sb))
    a.receive(sb);b.receive(sa)
  }
  function invite(){
    tick()
    tick()
    assert.equal(a.book.invite(),true)
    tick()
    assert.equal(b.status().phase,'incoming')
    return b.status().ticket
  }
  function accept(){
    const ticket=invite()
    assert.ok(b.book.allow(ticket))
    tick()
    assert.equal(a.status().phase,'ready')
    assert.equal(b.status().phase,'joined')
    return a.status().ticket
  }
  return {a,b,tick,advance,invite,accept,clock}
}

test('两端明确发起与同意后单次使用。只变屋顶手势，不携带昵称、短句、聊天或账户信息',()=>{
  const {a,b,tick,invite}=friends()
  for(let i=18;i<30;i++)assert.equal(gestureNames[i],null)
  const token=invite()
  assert.equal(a.book.approved(a.status().ticket),null)
  assert.equal(b.book.approved(token),null)
  const street={...a.state,scene:'street'}
  assert.equal(a.book.outgoing(street),street)
  const request=a.send()
  assert.deepEqual(request,{...a.state,gesture:18})
  assert.equal(b.book.allow(token+1),false)
  assert.ok(b.book.allow(token))
  assert.equal(b.book.allow(token),false)
  assert.deepEqual(b.send(),{...b.state,gesture:23})
  tick()
  const key=a.status().ticket
  assert.ok(a.book.approved(key))
  assert.equal(b.book.approved(token),null)
  assert.equal(a.book.consume(key+1),false)
  assert.ok(a.book.consume(key))
  assert.equal(a.book.consume(key),false)
  tick()
  assert.equal(b.status().phase,'idle')
  assert.equal(b.book.allow(token),false)
  assert.equal(a.status().ticket,0)
  assert.ok(a.status().notice.includes('重新邀请'))
})

test('新到场未见中性边沿、聊天短句、已经作废的回应、重复点击和同时邀请不会授权',()=>{
  const {a,b,tick}=friends()
  a.receive({...b.state,gesture:18})
  tick()
  a.receive({...b.state,gesture:18})
  assert.equal(a.status().phase,'idle')
  a.book.reset()
  tick()
  tick()
  a.receive({...b.state,gesture:1})
  assert.equal(a.status().eligible,true)
  assert.equal(a.book.invite(),true)
  // No request has gone through the outgoing edge yet.
  a.receive({...b.state,gesture:23})
  assert.equal(a.status().phase,'idle')
  tick(820);tick()
  assert.ok(a.book.invite())
  assert.equal(a.send().gesture,19)
  a.receive({...b.state,gesture:23})
  assert.equal(a.status().phase,'idle')
  assert.equal(a.book.approved(a.status().ticket),null)
  const f=friends()
  f.tick();f.tick()
  assert.ok(f.a.book.invite()&&f.b.book.invite())
  f.tick()
  assert.equal(f.a.status().phase,'idle')
  assert.equal(f.b.status().phase,'idle')
})

test('同意的期限、主动拒绝、主动撤回、退出后台、房间重连、旁人加入、走远、换场都能阻止快门',()=>{
  const {a,b,invite,tick}=friends()
  const request=invite()
  assert.ok(b.book.cancel(request))
  assert.equal(b.book.allow(request),false)
  assert.equal(b.send().gesture,28)
  tick()
  assert.equal(a.status().phase,'idle')
  for(const stop of ['timeout','cancel','hidden','reconnect','roster','extra','gone','far','overlap','away','old']){
    const f=friends()
    const ticket=f.accept()
    assert.ok(f.a.book.approved(ticket))
    if(stop==='timeout')f.advance(15000)
    if(stop==='cancel'){assert.ok(f.b.book.cancel(f.b.status().ticket));f.tick()}
    if(stop==='hidden')f.a.book.reset()
    if(stop==='reconnect'){f.a.room.stage='reconnecting';f.tick()}
    if(stop==='roster'){f.a.room.people=[...f.a.room.people];f.tick()}
    if(stop==='extra'){f.a.room.people.push({id:3,online:true});f.tick()}
    if(stop==='gone'){f.a.room.people[1].online=false;f.tick()}
    if(stop==='far'){f.b.state.x=5;f.tick()}
    if(stop==='overlap'){f.b.state.x=.3;f.tick()}
    if(stop==='away'){f.b.state.scene='away';f.tick()}
    if(stop==='old')f.advance(500)
    assert.equal(f.a.book.approved(ticket),null,stop)
    assert.equal(f.a.book.consume(ticket),false,stop)
  }
})

test('本机轮询同一缓存不能续期。撤回包迟到 9.2 秒，双人快门也不复制画布',()=>{
  const f=friends()
  const ticket=f.accept()
  let copies=0
  const camera=createCamera({grant:f.a.book,now:f.clock,copy:()=>{copies++;return Promise.resolve({})}})
  assert.ok(camera.setup('pair',ticket))
  for(let i=0;i<2;i++)camera.after(camera.getState(),{})
  const old=f.b.send()
  assert.ok(f.b.book.cancel(f.b.status().ticket))
  for(let i=0;i<80;i++){
    f.advance(115)
    f.a.observe()
    if(i===7)assert.equal(f.a.book.approved(ticket),null)
  }
  assert.equal(camera.shoot(),false)
  camera.after(camera.getState(),{})
  assert.equal(copies,0)
  f.a.receive(old)
  assert.equal(f.a.book.approved(ticket),null)
  assert.equal(f.a.book.consume(ticket),false)
  camera.dispose()
})

test('静止时收到新确认能继续取景，未确认的旧邀请不得点同意',()=>{
  const f=friends()
  const ticket=f.accept()
  for(let i=0;i<40;i++){
    f.tick(240)
    assert.ok(f.a.book.approved(ticket))
  }
  assert.ok(f.a.book.consume(ticket))
  const stale=friends()
  const request=stale.invite()
  for(let i=0;i<9;i++){stale.advance(110);stale.b.observe()}
  assert.equal(stale.b.book.allow(request),false)
})

test('倒计时中撤回，即使延迟到来的旧帧也不会被复制',()=>{
  const f=friends()
  const token=f.accept()
  let shots=0
  const camera=createCamera({grant:f.a.book,copy:()=>shots++,now:f.clock})
  assert.ok(camera.setup('pair',token))
  for(let i=0;i<2;i++)camera.after(camera.getState(),{})
  assert.equal(camera.getState().phase,'ready')
  assert.ok(camera.shoot(true))
  const stale=camera.getState()
  for(let i=0;i<15;i++){f.tick(160);camera.tick()}
  assert.equal(camera.getState().count,1)
  f.b.book.cancel(f.b.status().ticket)
  f.tick()
  camera.tick()
  assert.equal(camera.getState().phase,'error')
  camera.after(stale,{})
  camera.after(camera.getState(),{})
  assert.equal(shots,0)
})

test('单次曝光消费授权，快门完成后只能重新请求。等待压缩时不能连按',async()=>{
  const f=friends()
  const token=f.accept()
  let resolve,shots=0
  const camera=createCamera({grant:f.a.book,now:f.clock,copy:()=>{
    shots++
    return new Promise(done=>{resolve=done})
  }})
  assert.ok(camera.setup('pair',token))
  for(let i=0;i<2;i++)camera.after(camera.getState(),{})
  assert.ok(camera.shoot())
  const expected=camera.getState()
  camera.after(expected,{})
  camera.after(expected,{})
  assert.equal(camera.getState().phase,'saving')
  assert.equal(camera.shoot(),false)
  assert.equal(camera.setup(),false)
  assert.equal(f.a.book.consume(token),false)
  assert.equal(shots,1)
  resolve({blob:{size:3}})
  await Promise.resolve()
  assert.equal(camera.getState().phase,'result')
  assert.equal(camera.setup('pair',token),false)
  assert.ok(camera.setup())
  assert.equal(camera.getState().photo,null)
  camera.dispose()
})
