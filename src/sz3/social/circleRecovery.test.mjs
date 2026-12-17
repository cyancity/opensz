import test from 'node:test'
import assert from 'node:assert/strict'
import {createCircle} from './circle.js'
import {pose,setup} from './circleFixture.mjs'

const request={op:'requestState',value:1}
const state=value=>({op:'state',value})

test('仅有效直连请求允许下一帧去重例外，不回放缓存、不回问、不定时重发',async t=>{
  const {c,direct,tick}=setup(t)
  const pc=await direct()
  c.publish(pose())
  pc.sent.length=0
  for(const value of [null,0,true,'1',2,[1]])pc.data(request.op,value)
  tick(100)
  c.publish(pose())
  assert.deepEqual(pc.sent,[])
  for(let i=0;i<4;i++)pc.data(request.op,1)
  assert.deepEqual(pc.sent,[])
  tick(100)
  const fresh=pose({x:28})
  c.publish(fresh)
  pc.data(request.op,1)
  tick(100)
  c.publish(fresh)
  assert.deepEqual(pc.sent,[state(fresh)])
  tick(500)
  pc.data(request.op,1)
  for(let i=0;i<30;i++){tick(100);c.publish(fresh)}
  assert.deepEqual(pc.sent,[state(fresh),state(fresh)])
})

test('隐藏、后台与房内私聊都不响应姿态请求，离开后旧通道无效',async t=>{
  const {c,direct,tick,host,outgoing}=setup(t)
  const pc=await direct()
  c.publish(pose())
  c.setHidden(2,true)
  pc.data(request.op,1)
  c.setHidden(2,false)
  tick(100)
  c.publish(pose())
  assert.deepEqual(pc.sent,[state(pose())])
  c.away()
  pc.data(request.op,1)
  tick(1000)
  assert.deepEqual(pc.sent.map(p=>p.value.scene),['street','away'])
  c.foreground()
  c.leave()
  const socket=host(),roomCall=outgoing(socket)
  c.publish(pose())
  const count=socket.sent.length
  pc.data(request.op,1)
  roomCall.data(request.op,1)
  tick(1000)
  c.publish(pose())
  assert.equal(socket.sent.length,count)
  assert.deepEqual(roomCall.sent,[])
})

test('短断请求按通道限频，旧端静默不重试，离开清掉待发请求',async t=>{
  let time=0,serial=0
  const channels=[]
  const exchange={generate:()=>++serial,encode:async data=>data,decode:async data=>data}
  function call({onEvent}){
    const pc={sent:[],emit:op=>onEvent({op}),close(){},stopTalk(){},setMuted(){},
      offer:async()=>({type:'offer'}),accept:async()=>true,
      send(packet){this.sent.push(packet);return !this.busy}}
    channels.push(pc)
    return pc
  }
  const c=createCircle({call,exchange,monotonic:()=>time})
  t.after(()=>c.leave())
  async function open(){
    await c.make(1,false)
    await c.complete({...c.read().invite,name:2,description:{type:'answer'}})
    const pc=channels.at(-1)
    pc.emit('open')
    return pc
  }
  const gap=pc=>{pc.emit('interrupted');pc.emit('resumed')}
  const first=await open()
  first.emit('resumed')
  c.publish(pose())
  assert.deepEqual(first.sent,[state(pose())])
  gap(first)
  gap(first)
  assert.deepEqual(first.sent.slice(1),[request])
  for(let i=0;i<30;i++){time+=100;c.expire();c.publish(pose())}
  assert.deepEqual(first.sent.slice(1),[request,state(pose()),request])
  c.away()
  gap(first)
  assert.equal(first.sent.at(-1).value.scene,'away')
  c.leave()
  c.foreground()
  const next=await open()
  gap(first)
  c.publish(pose())
  assert.deepEqual(next.sent,[state(pose())])
  next.busy=true
  gap(next)
  next.busy=false
  for(let i=0;i<30;i++){time+=100;c.publish(pose())}
  assert.deepEqual(next.sent.slice(1),[request,state(pose()),request])
})
