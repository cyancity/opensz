import test from 'node:test'
import assert from 'node:assert/strict'
import {createInbox,inboundHint,canShowInbound} from './inbound.js'
import {pendingInvite} from './link.js'

const direct='SZ1_'+'A'.repeat(128)
const other='SZ1_'+'B'.repeat(128)
const token='T'.repeat(32)
const offer=expires=>({expires,description:{type:'offer',sdp:'not-for-ui'}})
const start=120000
function inbox(t,code=direct){
  t.mock.timers.enable({apis:['Date'],now:start})
  return createInbox(pendingInvite(code,start))
}

test('未确认直连不提示也不允许开始，核验后只传递原始期限，不向界面复制邀请内容',async t=>{
  const b=inbox(t)
  const first=b.read()
  assert.equal(inboundHint(first),null)
  assert.equal(b.valid(first),false)
  await b.check(first,async value=>{
    assert.equal(value,direct)
    return offer(start+42100)
  })
  const d=b.read()
  assert.equal(b.valid(first),false)
  assert.equal(b.valid(d),true)
  assert.deepEqual(inboundHint(d),{kind:'direct',until:start+42100})
  assert(!JSON.stringify(d).includes('not-for-ui'))
  assert.equal(inboundHint(d,start+42100),null)
  assert.equal(b.valid(d,start+42100),false)
})

test('房间码只显示本页暂存，重复接收、收起、打开和前台恢复都不续期',t=>{
  const b=inbox(t,token)
  const d=b.read()
  assert.deepEqual(inboundHint(d),{kind:'room'})
  let updates=0
  const stop=b.subscribe(()=>updates++)
  for(const elapsed of [10,65000,119999]){
    t.mock.timers.setTime(start+elapsed)
    b.finishEditing()
    b.expire()
    assert.equal(b.receive(token),true)
    assert.equal(b.read(),d)
    assert.equal(b.valid(d),true)
    assert.equal(updates,0)
  }
  t.mock.timers.setTime(start+120000)
  assert.equal(b.receive(token),false)
  assert.equal(b.valid(d),false)
  b.expire()
  assert.deepEqual(Object.keys(b.read()),['problem'])
  assert.equal(updates,1)
  stop()
  b.cancel()
  assert.equal(updates,1)
  assert.equal(b.read(),null)
})

test('手动草稿和新粘贴的邀请优先于后来触发的链接，放弃或退出编辑后才允许切换',t=>{
  const b=inbox(t,token)
  b.edit('',true)
  assert.equal(b.receive(other),false)
  assert.equal(b.read(),null)
  b.edit(direct,true)
  assert.equal(b.receive(other),false)
  assert.equal(b.read().code,direct)
  b.finishEditing()
  assert.equal(b.receive(other),true)
  assert.equal(b.read().code,other)
  b.edit(direct,true)
  b.cancel()
  assert.equal(b.receive(token),true)
  assert.deepEqual(inboundHint(b.read()),{kind:'room'})
})

test('失效的解码结果不能恢复放弃、到期、切换甚至重新打开同一邀请的状态',async t=>{
  const b=inbox(t)
  for(const action of ['cancel','expire','replace','reopen'])for(const fail of [false,true]){
    b.cancel()
    b.receive(direct)
    const stale=b.read()
    const deferred=Promise.withResolvers()
    const pending=b.check(stale,()=>deferred.promise)
    if(action==='cancel')b.cancel()
    if(action==='expire')b.expire(start+120000)
    if(action==='replace')b.receive(token)
    if(action==='reopen'){b.cancel();b.receive(direct)}
    const expected=b.read()
    if(fail)deferred.reject(Error('private'))
    else deferred.resolve(offer(start+50000))
    await pending
    assert.equal(b.read(),expected)
    assert.equal(b.valid(stale),false)
    assert(!JSON.stringify(b.read()).includes('private'))
  }
})

test('过期、伪造输入和回执不可作为邀请，失败提示不含服务内容',async t=>{
  const b=inbox(t)
  for(const [reason,matches] of [
    [()=>offer(start),/过期/],
    [()=>{throw Error('邀请已过期，请重新邀请。')},/过期/],
    [()=>({description:{type:'answer'}}),/回执/],
    [()=>{throw Error('SZ1_private')},/无效/]
  ]){
    b.receive(direct)
    await b.check(b.read(),reason)
    assert.deepEqual(Object.keys(b.read()),['problem'])
    assert.match(b.read().problem,matches)
    assert.doesNotMatch(b.read().problem,/SZ1_/)
    assert.equal(inboundHint(b.read()),null)
  }
  assert.equal(b.receive('not an invite'),false)
})

test('商店、相机、移动载具、进行中委托暂不显示，退出后仅恢复还有效的状态',async t=>{
  const b=inbox(t)
  await b.check(b.read(),async()=>offer(start+47000))
  const at=(s,foot)=>canShowInbound(s,foot)&&inboundHint(b.read())||null
  const wanted={kind:'direct',until:start+47000}
  for(const state of [{panel:'shop_wongtee'},{panel:'together'},{panel:'phone'},
    {portrait:true},{ride:{}},{job:{}},{delivery:{}},{task:{until:start+40000}}]){
    assert.equal(at(state,true),null)
    assert.deepEqual(at({},true),wanted)
  }
  assert.equal(at({},false),null)
  t.mock.timers.setTime(start+47001)
  b.expire()
  assert.equal(at({},true),null)
})
