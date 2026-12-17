import test from 'node:test'
import assert from 'node:assert/strict'
import {createCircle} from './circle.js'
import {createRoomClient} from './roomClient.js'
import {makePermit} from '../../cars/memento/permit.js'
import {connectPeers,getPeers} from '../stories/bridge.js'

const endpoint='ws://127.0.0.1:51307/room'
const self={id:1,name:3,online:true,state:null}
const second={...self,id:2,name:5}
const third={...second,id:3}
const people=[self,second]
const ticket='t'.repeat(32),invite='i'.repeat(32)
const pose=(change={})=>({scene:'street',x:2,y:.08,z:1,yaw:0,pitch:0,look:8,height:180,
  pose:0,car:0,gesture:0,left:0,right:0,...change})

function fixture(t){
  t.mock.timers.enable({apis:['Date','setTimeout'],now:10000})
  const calls=[],sockets=[],clock={now:()=>Date.now(),setTimeout,clearTimeout}
  let released=0
  class Socket{
    sent=[]
    readyState=0
    bufferedAmount=0
    constructor(){sockets.push(this)}
    open(){this.readyState=1;this.onopen?.()}
    send(text){this.sent.push(JSON.parse(text))}
    close(){this.readyState=3}
    emit(m){this.onmessage({data:JSON.stringify(m)})}
    state(id,state){this.emit({op:'state',id,state})}
    phone(from,value){this.emit({op:'call',from,value})}
  }
  function call({onEvent}){
    const pc={
      sent:[],closed:false,muted:false,recording:false,
      async offer(){return {type:'offer'}},async accept(){return true},async start(){return true},
      open(){onEvent({op:'open'})},
      close(){pc.closed=true;pc.recording=false;onEvent({op:'closed'})},
      data(op,value){onEvent({op:'data',value:{op,value}})},
      send(packet){pc.sent.push(packet);return true},
      async startTalk(){pc.recording=true;onEvent({op:'microphone',active:true});return true},
      stopTalk(){pc.recording=false;onEvent({op:'microphone',active:false})},
      setMuted(muted){pc.muted=muted;onEvent({op:'speaker',muted})},
      resumeAudio(){return true},
    }
    calls.push(pc)
    return pc
  }
  const room=options=>createRoomClient({...options,WebSocketImpl:Socket,clock})
  const exchange={generate:()=>ticket,encode:async()=>invite,
    decode:async()=>({id:ticket,name:second.name,description:{type:'answer'},expires:130000})}
  const music={songs:[{id:'test'}],radio:{singleTrack:()=>({release(){released++},current:()=>true})}}
  const c=createCircle({url:endpoint,call,room,now:clock.now,monotonic:clock.now,exchange,music})
  t.after(()=>c.leave())
  function host(list=people){
    c.join(self.name)
    const s=sockets.at(-1)
    s.open()
    s.emit({op:'welcome',id:1,host:1,people:[self],ticket,invite})
    s.emit({op:'roster',host:1,people:list})
    assert.equal(c.read().stage,'live')
    return s
  }
  async function direct(){
    await c.make(self.name,false)
    await c.complete('answer')
    const pc=calls.at(-1)
    pc.open()
    pc.data('state',pose())
    c.publish(pose({x:0}))
    assert.equal(c.read().chat,'live')
    return pc
  }
  return {c,calls,sockets,host,direct,released:()=>released}
}

test('房间内只在本机隐藏指定同名成员，遮住旧气泡和新位置，恢复可见最新站位',t=>{
  const {c,host}=fixture(t)
  const s=host([...people,third])
  const off=connectPeers(()=>c.frames('street'))
  t.after(off)
  c.publish(pose({x:0}))
  s.state(2,pose())
  s.state(3,pose({x:9}))
  s.emit({op:'ping',from:2,value:0})
  assert.equal(getPeers().length,2)
  assert.ok(getPeers()[0].ping)
  const count=s.sent.length
  assert.equal(c.setHidden(2,true),true)
  assert.equal(c.setHidden(1,true),false)
  assert.equal(c.setHidden(2,true),false)
  assert.equal(c.setHidden(8,true),false)
  assert.equal(c.read().people.length,3)
  assert.ok(c.read().people[1].hidden)
  assert.equal(c.read().people[2].hidden,undefined)
  assert.deepEqual(getPeers().map(p=>p.id),[3])
  assert.deepEqual(c.relative(2),{scene:'away'})
  assert.equal(c.position(2),null)
  s.state(2,pose({x:7}))
  s.emit({op:'ping',from:2,value:1})
  assert.equal(c.read().note.includes('我在这里'),false)
  assert.equal(c.read().note.includes('见到你'),false)
  assert.equal(s.sent.length,count)
  assert.ok(c.setHidden(2,false))
  assert.deepEqual(c.position(2),[7,1])
  assert.equal(getPeers().find(p=>p.id===2).ping,'')
  assert.equal(s.sent.length,count)
})

test('申请、邀请和连线只使用既有拒绝和结束动作，拒绝旧消息和迟到信令，其他成员仍能私聊',t=>{
  const {c,host,calls}=fixture(t)
  const s=host([...people,third])
  s.phone(2,'ask')
  assert.equal(c.read().chat,'incoming')
  c.setHidden(2,true)
  assert.deepEqual(s.sent.at(-1),{op:'call',to:2,value:'deny'})
  assert.equal(c.read().chat,'')
  s.phone(2,'ask')
  assert.equal(c.read().partner,0)
  assert.deepEqual(s.sent.at(-1),{op:'call',to:2,value:'deny'})
  const count=s.sent.length
  c.callPeer(2,'ask')
  c.callPeer(2,'allow')
  c.command('call',{to:2,value:'ask'})
  assert.equal(s.sent.length,count)
  c.setHidden(2,false)
  c.callPeer(2,'ask')
  assert.equal(c.read().chat,'asking')
  c.setHidden(2,true)
  assert.deepEqual(s.sent.at(-1),{op:'call',to:2,value:'end'})
  s.phone(2,'allow')
  assert.equal(calls.length,0)
  c.setHidden(2,false)
  c.callPeer(2,'ask')
  s.phone(2,'allow')
  const first=calls[0]
  first.open()
  first.data('chat','消息')
  assert.equal(c.read().voice.unread,1)
  c.setHidden(2,true)
  assert.ok(first.closed)
  first.data('chat','迟到')
  assert.equal(c.read().voice.log.length,0)
  t.mock.timers.tick(5000)
  c.callPeer(3,'ask')
  s.phone(3,'allow')
  calls[1].open()
  assert.ok(c.chat.say('另一位'))
  c.setHidden(2,false)
  c.setHidden(2,true)
  assert.equal(c.read().chat,'live')
  assert.equal(c.read().partner,3)
  assert.equal(c.read().voice.log.length,1)
  assert.equal(calls[1].closed,false)
})

for(const muted of [false,true])test('双人直连本机暂停，保留位置通道，恢复后无旧消息或邀请，原静音 '+muted,async t=>{
  const {c,direct,released}=fixture(t)
  const pc=await direct()
  if(muted)c.chat.mute()
  pc.data('chat','待清理')
  pc.data('ping',1)
  assert.ok(await c.chat.press())
  assert.ok(c.choice.start())
  assert.ok(c.listen.offer('test'))
  assert.equal(c.setHidden(2,true),true)
  assert.equal(pc.closed,false)
  assert.equal(pc.recording,false)
  assert.equal(pc.muted,true)
  assert.equal(c.read().choice,null)
  assert.equal(c.read().duet,null)
  assert.equal(released(),1)
  const sent=pc.sent.length
  assert.equal(c.read().stage,'live')
  assert.equal(c.read().chat,'')
  assert.equal(c.chat.say('不可送达'),false)
  assert.equal(await c.chat.press(),false)
  c.chat.speak()
  c.chat.mute()
  assert.equal(c.sendPing(1),false)
  assert.equal(c.choice.start(),false)
  assert.equal(c.listen.offer('test'),false)
  pc.data('chat','忽略')
  pc.data('ping',4)
  const retry=[1,30001,Date.now(),0]
  pc.data('choice',retry)
  pc.data('listen',['offer',8,'test',0])
  pc.data('state',pose({x:7}))
  assert.equal(c.frames('street').length,0)
  assert.equal(pc.sent.length,sent)
  assert.equal(c.read().voice.log.length,0)
  assert.equal(pc.muted,true)
  c.away()
  c.foreground()
  assert.equal(pc.muted,true)
  assert.ok(c.setHidden(2,false))
  assert.equal(pc.muted,true)
  assert.equal(c.read().talkGate,'closed')
  pc.data('chat','恢复显示时迟到')
  assert.equal(c.read().voice.log.length,0)
  assert.ok(c.resumeTalk())
  assert.equal(c.read().talkGate,'waiting')
  const sync=pc.sent.at(-1)
  assert.equal(sync.op,'syncTalk')
  pc.data('chat','恢复私聊前迟到')
  pc.data('syncTalk',-sync.value)
  assert.equal(c.read().voice.log.length,0)
  assert.equal(pc.muted,muted)
  pc.data('choice',retry)
  assert.equal(c.read().choice,null)
  assert.equal(c.read().duet,null)
  assert.deepEqual(c.position(2),[7,1])
  assert.equal(c.frames('street')[0].ping,'')
  assert.equal(c.read().chat,'live')
  assert.equal(c.read().voice.unread,0)
  pc.data('chat','新消息')
  assert.equal(c.read().voice.log.length,1)
  assert.equal(c.read().voice.log[0].text,'新消息')
})

test('短断线自动重连保留选择，离开新建同编号房间不继承',t=>{
  const {c,host,sockets}=fixture(t)
  const s=host()
  c.setHidden(2,true)
  s.close()
  s.onclose({code:1006})
  t.mock.timers.tick(300)
  const resume=sockets.at(-1)
  resume.open()
  resume.emit({op:'welcome',id:1,host:1,people,ticket:'r'.repeat(32),invite})
  resume.state(2,pose())
  assert.ok(c.read().people[1].hidden)
  assert.equal(c.frames('street').length,0)
  c.leave()
  const other=host()
  other.state(2,pose())
  assert.equal(c.read().people[1].hidden,undefined)
  assert.equal(c.frames('street').length,1)
})

test('天台隐藏使旧合影许可失效，恢复时仍需一次新邀请和明确确认',t=>{
  const {c,host}=fixture(t)
  const s=host()
  const p=makePermit(Date.now)
  const sample=()=>p.observe(c.read(),c.frames('roof',Date.now()+106),{x:0,z:0})
  s.state(2,pose({scene:'roof'}))
  sample()
  t.mock.timers.tick(180)
  sample()
  assert.ok(p.invite())
  const ticket=p.getState().ticket
  const invite=p.outgoing(pose({scene:'roof'}))
  t.mock.timers.tick(150)
  s.state(2,pose({scene:'roof',gesture:invite.gesture+5}))
  sample()
  assert.equal(p.getState().phase,'ready')
  assert.ok(p.approved(ticket))
  c.setHidden(2,true)
  sample()
  assert.equal(p.getState().phase,'idle')
  assert.equal(p.approved(ticket),null)
  s.state(2,pose({scene:'roof',gesture:23}))
  assert.equal(c.frames('roof').length,0)
  c.setHidden(2,false)
  sample()
  assert.equal(p.getState().phase,'idle')
  assert.equal(p.approved(ticket),null)
  assert.equal(p.invite(),false)
})

test('对已隐藏者只保留恢复和房主管理，不露出定位、私聊、同听和游戏面板',async()=>{
  const {registerHooks}=await import('node:module')
  const {readFileSync}=await import('node:fs')
  const {transformSync}=await import('rolldown/experimental')
  const {createElement}=await import('react')
  const {renderToStaticMarkup}=await import('react-dom/server')
  const mock=source=>({format:'module',shortCircuit:true,source})
  const hooks=registerHooks({load(url,context,next){
    if(url.endsWith('/social/runtime.js'))return mock('export const circle={canCall:true,relative:()=>({m:5})}')
    if(url.endsWith('/life/navigation.js'))return mock('export const markPlace=()=>null')
    if(url.endsWith('.css'))return mock('')
    if(url.endsWith('.jsx'))return mock(transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code)
    return next(url,context)
  }})
  try{
    const {default:Company}=await import('./Company.jsx')
    const only=[self,{...second,hidden:true}]
    const html=(mode,people)=>renderToStaticMarkup(createElement(Company,{m:{
      id:1,host:1,mode,stage:'live',partner:2,chat:'live',people,pending:[],voice:{log:[]},
    }}))
    for(const mode of ['room','direct']){
      const text=html(mode,only)
      assert.match(text,/data-safe="restore"/)
      assert.equal(text.includes('移出 '),mode==='room')
      assert.doesNotMatch(text,/meet-chat|meet-mic|meet-talk|data-listen|data-choice|meet-phrases|就在身边|标记碰面点/)
    }
    const group=html('room',[...only,third])
    assert.match(group,/本机已隐藏的成员也能收到/)
    assert.match(group,/data-safe="hide"/)
    assert.match(group,/data-safe="restore"/)
  }finally{hooks.deregister()}
})
