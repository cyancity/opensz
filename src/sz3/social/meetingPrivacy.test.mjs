import test from 'node:test'
import assert from 'node:assert/strict'
import {createCircle} from './circle.js'
import {createPortrait} from './portrait/permit.js'
import {mockBrowser} from './call/fixtures.mjs'
import {cardFor} from './choice/cards.js'
import {setup,pose,roster} from './circleFixture.mjs'
import {ASK,FRAME,NEAR} from './pair/wire.js'

function cameras(){
  let time=5000,blocked=null
  const wire=[]
  function camera(){
    const side={lines:[]}
    const control=createPortrait({now:()=>time,clock:()=>time,near:()=>true,next:()=>8,
      notify:(view,line)=>{side.view=view;if(line)side.lines.push(line)},
      send:({value})=>{
        if(blocked===side)return false
        wire.push([side,value])
        return true
      }})
    return Object.assign(side,control)
  }
  const host=camera(),guest=camera()
  function deliver(){
    for(const [from,msg] of wire.splice(0))(from===host?guest:host).receive(msg)
  }
  assert.ok(host.ask())
  deliver()
  assert.ok(guest.accept(guest.view))
  deliver()
  const shot=host.view
  assert.ok(host.allowed(shot))
  return {host,guest,shot,wire,deliver,block:side=>{blocked=side},tick:ms=>{time+=ms}}
}

test('合影撤回未送达要告知风险，恢复发送后补发结束，旧快门无效',()=>{
  const {host,guest,shot,block,tick,deliver,wire}=cameras()
  block(guest)
  assert.equal(guest.cancel(),false)
  assert.equal(guest.view,null)
  assert.match(guest.lines.at(-1),/未送达.*仍可能/)
  block(null)
  tick(400)
  guest.expire()
  assert.deepEqual(wire.map(([,v])=>v),[[3,shot.id,shot.born,0]])
  deliver()
  assert.equal(host.expose(shot),false)
  guest.expire()
  assert.equal(wire.length,0)
})

test('同意期间保持单次许可，重复确认不能续期，持续丢失撤回时快速关闭快门',()=>{
  const {host,guest,shot,block,tick,deliver,wire}=cameras()
  let refresh
  for(let i=0;i<6;i++){
    tick(800)
    guest.expire()
    refresh=wire.at(-1)[1]
    deliver()
    assert.ok(host.allowed(shot))
  }
  block(guest)
  guest.cancel()
  tick(1600)
  host.receive(refresh)
  tick(1000)
  assert.equal(host.expose(shot),false)
  host.receive(refresh)
  assert.equal(host.allowed(shot),false)
})

test('排队的旧确认不能从收包时再延长整个拍摄窗口',()=>{
  const {host,guest,shot,tick,block,deliver}=cameras()
  tick(800)
  guest.expire()
  block(guest)
  guest.cancel()
  tick(1400)
  deliver()
  assert.ok(host.allowed(shot))
  tick(1100)
  assert.equal(host.expose(shot),false)
})

test('拍摄回执发送失败时不放行快门，也不能用旧按钮补拍',()=>{
  const {host,guest,shot,tick,block,deliver,wire}=cameras()
  tick(800)
  guest.expire()
  deliver()
  assert.ok(host.allowed(shot))
  assert.equal(wire.length,0)
  block(host)
  assert.equal(host.expose(shot),false)
  block(null)
  assert.equal(host.expose(shot),false)
})

function keep(c,pc){
  assert.ok(c.choice.start())
  const [,ticket,born]=pc.sent.at(-1).value
  pc.data('choice',[2,ticket,born,0])
  assert.ok(c.choice.pick(2))
  for(const op of [3,4,5])pc.data('choice',[op,ticket,born,op===4?4:0])
  assert.ok(c.choice.keep(c.read().choice))
  c.choice.stop()
  return c.read().stops
}

test('房间换邀请限频不应挂断或清路线，通话错误仍清理',t=>{
  const {c,host,outgoing}=setup(t)
  const s=host(),pc=outgoing(s),stops=keep(c,pc)
  assert.ok(c.chat.say('等一下'))
  assert.ok(c.command('refresh'))
  const count=s.sent.length
  s.emit({op:'error',code:'limit'})
  assert.match(c.read().error,/稍等/)
  assert.equal(c.read().chat,'live')
  assert.equal(c.read().stops,stops)
  assert.equal(c.read().voice.log.length,1)
  assert.equal(s.sent.length,count)
  assert.equal(pc.closed,0)
  s.emit({op:'error',code:'consent'})
  assert.equal(c.read().partner,0)
  assert.equal(c.read().stops,null)
  assert.equal(pc.closed,1)
})

test('结束通话同步撤下旧合影提示，同名下一位不继承许可或迟到通知',t=>{
  const {c,host,outgoing,calls,tick}=setup(t)
  const s=host(),pc=outgoing(s)
  s.emit({...roster,people:[...roster.people,{...roster.people[1],id:3}]})
  c.publish(pose())
  s.emit({op:'state',id:2,state:pose()})
  assert.ok(c.portrait.ask())
  const [,id,born]=pc.sent.at(-1).value
  pc.data('portrait',[2,id,born,born+23000])
  const shot=c.read().portrait
  assert.ok(c.portrait.allowed(shot))
  assert.match(c.read().note,/朋友同意/)
  c.callPeer(2,'end')
  assert.equal(c.read().note,'')
  tick(5000)
  c.callPeer(3,'ask')
  s.emit({op:'call',from:3,value:'allow'})
  calls[1].open()
  pc.data('portrait',[2,id,born,born+23000])
  assert.equal(c.read().partner,3)
  assert.equal(c.read().portrait,null)
  assert.equal(c.portrait.expose(shot),false)
})

for(const hidden of [true,false])test('后台首次收到的翻卡票不能在恢复后重放，隐藏='+hidden,async t=>{
  const {c,direct,tick}=setup(t)
  const pc=await direct()
  if(hidden)c.setHidden(2,true)
  c.away()
  const ticket=[1,77,Date.now(),0]
  pc.data('choice',ticket)
  c.foreground()
  if(hidden){
    c.setHidden(2,false)
    assert.ok(c.resumeTalk())
    pc.data('syncTalk',-pc.sent.at(-1).value)
  }
  tick(2400)
  pc.data('choice',ticket)
  assert.equal(c.read().choice,null)
  pc.data('choice',[1,78,Date.now(),0])
  assert.equal(c.read().choice.ticket,78)
})

async function connect(t,ride){
  t.mock.timers.enable({apis:['Date','setTimeout'],now:5000})
  const env=mockBrowser(t)
  const c=createCircle({ride,monotonic:Date.now,exchange:{
    generate:()=>'a',encode:async()=>'',decode:async()=>({id:'a',name:2,expires:125000,
      description:{...env.peers[0].localDescription,type:'answer'}})}})
  t.after(()=>c.leave())
  await c.make(1,false)
  await c.complete('reply')
  const rtc=env.peers[0]
  rtc.open()
  assert.equal(c.read().chat,'live')
  const pc={get sent(){return rtc.channel.sent.map(v=>JSON.parse(v))},
    data:(op,value)=>rtc.channel.receive(JSON.stringify({op,value}))}
  const tick=ms=>{t.mock.timers.tick(ms);c.expire()}
  const state=value=>{rtc.connectionState=value;rtc.onconnectionstatechange()}
  return {pc,c,tick,state,rtc}
}

test('短断打断碰面计时和旧快门，保留已到站，重连须等新位置并重新计满',async t=>{
  const {c,pc,state,tick}=await connect(t)
  keep(c,pc)
  function arrive(id){
    const [x,z]=cardFor(id).pos
    const point=pose({x,z,pose:0})
    c.publish(point,true)
    pc.data('state',point)
    tick(0)
    return point
  }
  arrive(2)
  tick(1200)
  const second=arrive(4)
  tick(800)
  assert.ok(c.portrait.ask())
  const [,id,born]=pc.sent.at(-1).value
  pc.data('portrait',[2,id,born,born+23000])
  const shot=c.read().portrait
  assert.ok(c.portrait.allowed(shot))
  state('disconnected')
  tick(1800)
  assert.equal(c.read().outing.count,1)
  assert.equal(c.portrait.expose(shot),false)
  assert.equal(c.position(2),null)
  const ticket=[1,77,Date.now(),0]
  pc.data('choice',ticket)
  state('connecting')
  assert.equal(c.chat.say('稍等'),false)
  state('connected')
  pc.data('choice',ticket)
  assert.equal(c.read().choice,null)
  const count=pc.sent.length
  c.publish(second)
  assert.equal(pc.sent.length,count+1)
  tick(1500)
  assert.equal(c.read().outing.count,1)
  pc.data('state',second)
  tick(0)
  tick(1199)
  assert.equal(c.read().outing.count,1)
  tick(1)
  assert.equal(c.read().outing.count,2)
})

test('已进入同车视角，短断清镜头，恢复拦截旧票、断线中邀请及迟到画面',async t=>{
  let current
  const ride={eligible:(role,phase,peer)=>({self:pose({pose:0}),peer,car:1}),
    transition:card=>{current=card},reset:()=>{current=null}}
  const {c,pc,state,tick}=await connect(t,ride)
  const update=()=>pc.data('state',pose({pose:7,car:1}))
  const offer=id=>pc.data('pair',[1,ASK,id,5000,1])
  update()
  offer(7)
  const old=current
  assert.ok(c.pair.accept(old))
  assert.equal(current.phase,'waiting')
  const nonce=pc.sent.at(-1).value[4]
  const pitch=-Math.atan2(.83-.235,1.5*1.68)
  const frame=[1,FRAME,7,5000,nonce,1,0,1,25,.09,11,.1,NEAR,
    0,.83,1.68,Math.sin(pitch/2),0,0,Math.cos(pitch/2),55]
  pc.data('pair',frame)
  assert.equal(current.phase,'riding')
  assert.ok(c.pair.sample())
  state('disconnected')
  assert.equal(current,null)
  assert.equal(c.pair.sample(),null)
  offer(8)
  tick(3200)
  state('connected')
  update()
  pc.data('pair',frame)
  offer(7)
  offer(8)
  assert.equal(c.read().pair,null)
  assert.equal(c.pair.accept(old),false)
  offer(9)
  assert.equal(current.phase,'offered')
})

test('房间撤回失败的重试和提示不转交下一位，旧邀请按钮也失效',t=>{
  const {c,host,outgoing,calls,tick}=setup(t)
  const s=host(),pc=outgoing(s)
  s.emit({...roster,people:[...roster.people,{...roster.people[1],id:3}]})
  c.publish(pose())
  s.emit({op:'state',id:2,state:pose()})
  pc.data('portrait',[1,86,Date.now(),0])
  const old=c.read().portrait
  assert.ok(c.portrait.accept(old))
  pc.busy=true
  assert.equal(c.portrait.cancel(),false)
  assert.match(c.read().note,/未送达/)
  c.callPeer(2,'end')
  assert.equal(c.read().note,'')
  tick(5000)
  c.callPeer(3,'ask')
  s.emit({op:'call',from:3,value:'allow'})
  calls[1].open()
  tick(800)
  assert.equal(calls[1].sent.length,0)
  s.emit({op:'state',id:3,state:pose()})
  calls[1].data('portrait',[1,86,Date.now(),0])
  assert.equal(c.portrait.accept(old),false)
  assert.ok(c.portrait.accept(c.read().portrait))
})

test('短断立即销毁同意，恢复仅补发撤回，旧邀请与确认不能重开',async t=>{
  const {c,pc,state,tick}=await connect(t)
  const ask=[1,806,Date.now(),0]
  c.publish(pose())
  pc.data('state',pose())
  pc.data('portrait',ask)
  assert.ok(c.portrait.accept(c.read().portrait))
  state('disconnected')
  assert.equal(c.read().portrait,null)
  assert.match(c.read().note,/未送达/)
  tick(1200)
  state('connected')
  tick(400)
  assert.deepEqual(pc.sent.at(-1),{op:'portrait',value:[3,806,ask[2],0]})
  c.publish(pose())
  pc.data('state',pose())
  tick(3000)
  pc.data('portrait',ask)
  assert.equal(c.read().portrait,null)
  assert.deepEqual(pc.sent.filter(p=>p.op==='portrait').map(p=>p.value[0]),[2,3])
})

test('切后台时撤回失败，回前台须能看到风险提示且重试不带内容',async t=>{
  const {c,direct,tick}=setup(t)
  const pc=await direct()
  c.publish(pose())
  pc.data('state',pose())
  pc.data('portrait',[1,86,Date.now(),0])
  assert.ok(c.portrait.accept(c.read().portrait))
  pc.busy=true
  c.away()
  tick(800)
  pc.busy=false
  c.foreground()
  assert.match(c.read().note,/未送达.*仍可能/)
  assert.deepEqual(pc.sent.at(-1),{op:'portrait',value:[3,86,0,0]})
})
