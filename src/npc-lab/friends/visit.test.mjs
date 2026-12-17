import test from 'node:test'
import assert from 'node:assert/strict'
import {createNotebook} from '../contacts.js'
import {createEncounters,forget} from './book.js'
import {bindVisitRoom,requestVisit,activeVisit,endVisit,visitChoice,residentPlan,meetResident} from './visit.js'
import {residents,residentById,onShift} from '../../sz3/life/residents.js'

const config={endpoint:'https://example.invalid/v1',model:'fixture',key:'local-test-only'}
const complete=(content='愿意')=>({message:{content},finish_reason:'stop'})
function fixture(t){
  const target=new EventTarget()
  const records=new Map()
  const storage={get length(){return records.size},key:i=>[...records.keys()][i],
    getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)}
  for(const [name,value] of [['window',target],['localStorage',storage]]){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name]})
  }
  const book=createNotebook('visit')
  function exchange(notes){
    const cards=createEncounters(notes,()=>0)
    const slot=cards.identify({id:'29',generation:2,look:'studio'})
    return cards.exchange(slot).person.id
  }
  const id=exchange(book)
  const calls=[],entered=[],events=[]
  const state={time:0,ready:true,reply:()=>({choices:[complete()]})}
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push(options)
    return Response.json(await state.reply())
  })
  function mount(local){
    const room=bindVisitRoom(target,{now:()=>state.time,preflight:()=>state.ready,
      enter:person=>entered.push(person),leave(){},local})
    t.after(room.dispose)
    return room
  }
  const dispatch=detail=>target.dispatchEvent(new CustomEvent('sz-friend-arriving',{detail}))
  target.addEventListener('sz-friend-arriving',e=>events.push(e.detail))
  function request(patch={}){
    return requestVisit({book,id,target,config,confirmed:true,...patch})
  }
  async function invite(patch){
    const result=await request(patch)
    if(result.status==='accepted')dispatch(result.detail)
    return result.status
  }
  function changed(key='visit/'+id){
    target.dispatchEvent(Object.assign(new Event('storage'),{key,storageArea:storage}))
  }
  return {target,id,book,exchange,calls,entered,events,state,mount,dispatch,request,invite,records,changed}
}

function exchangeResident(book,p){
  const cards=createEncounters(book)
  const walker={id:'0',generation:1,residentId:p.id,look:p.look}
  const {person}=cards.exchange(cards.identify(walker))
  assert.equal(person.id,p.id)
  return book.read(p.id).card
}

test('20 张常驻名片重开后，公共地点及全周换班边界与街景一致',t=>{
  const {book,calls,records}=fixture(t)
  assert.equal(residents.length,20)
  for(const p of residents)exchangeResident(book,p)
  const reopened=createNotebook('visit')
  const before=new Map(records)
  for(const p of residents){
    const pos=[p.x,p.z]
    const minutes=new Set([0,1439.9,...p.times.flat().flatMap(m=>[m-.1,m])])
    for(let day=1;day<=7;day++)for(const minute of minutes){
      const plan=residentPlan(p.id,{day,minute},pos,reopened)
      assert.deepEqual(plan.pos,pos)
      assert.equal(plan.place,p.place)
      assert.equal(plan.inRange,true)
      assert.equal(!!plan.current,onShift(p,day,minute),p.name)
      const {offset,start,end,until}=plan.next
      assert.ok(offset*1440+start>minute)
      assert.equal(onShift(p,day+offset,start),true)
      assert.equal(onShift(p,day+until,end),false)
      assert.equal(onShift(p,day+until,end-.1),true)
    }
  }
  assert.deepEqual(records,before)
  assert.equal(calls.length,0)
})

test('下次时段取最近一班，区分午休、周末、跨周和跨夜',t=>{
  const {book}=fixture(t)
  for(const id of ['8573008','8573007','8573019'])exchangeResident(book,residentById(id))
  const plan=(id,day,minute)=>residentPlan(id,{day,minute},null,book)
  assert.deepEqual(plan('8573008',5,600).next,{offset:0,start:990,end:1170,until:0})
  assert.deepEqual(plan('8573008',5,1170).next,{offset:3,start:420,end:600,until:3})
  assert.deepEqual(plan('8573007',7,1050).next,{offset:6,start:600,end:1050,until:6})
  assert.deepEqual(plan('8573019',1,0).current,{offset:-1,start:1260,end:330,until:0})
  assert.deepEqual(plan('8573019',7,330).next,{offset:0,start:1260,end:330,until:1})
  assert.equal(plan('8573019',7,330).current,null)
  assert.equal(plan('8573008',0,600),null)
  assert.equal(plan('8573008',1,NaN),null)
})

test('本人在附近优先打招呼，免费碰面须符合名片、作息、位置、安全与单人约见约束',t=>{
  const {book,mount,target,state,calls,events,entered,records}=fixture(t)
  const p=residentById('8573008'),id=p.id
  const version=exchangeResident(book,p)
  const before=new Map(records)
  const clock={day:1,minute:420},position=[p.x,p.z]
  const meet=patch=>meetResident({book,id,target,version,clock,position,...patch})
  let nearby=true
  mount(key=>nearby&&key===id?{talk:true}:null)
  assert.equal(meet(),'nearby')
  nearby=false
  assert.equal(meet({clock:{day:1,minute:600}}),'offShift')
  assert.equal(meet({position:[p.x+p.radius+1,p.z]}),'tooFar')
  assert.equal(meet({position:[NaN,p.z]}),'tooFar')
  state.ready=false
  assert.equal(meet(),'unsuitable')
  state.ready=true
  assert.equal(events.length,0)
  assert.equal(meet(),'started')
  assert.equal(meet(),'occupied')
  assert.equal(activeVisit(target).id,id)
  assert.deepEqual(entered,[{id,name:p.name,role:p.role,look:p.look}])
  assert.deepEqual(events,entered)
  assert.ok(endVisit(activeVisit(target),target))
  assert.deepEqual(records,before)
  assert.equal(meet(),'started')
  assert.ok(forget(book,id))
  assert.equal(activeVisit(target),null)
  assert.equal(meet(),'stranger')
  exchangeResident(book,p)
  assert.equal(meet(),'stranger')
  assert.equal(calls.length,0)
})

test('同号旧卡和普通好友没有常驻作息或现场碰面权限',t=>{
  const {book,mount,id,records,target,calls,events}=fixture(t)
  const p=residents[0],position=[p.x,p.z],clock={day:2,minute:420}
  const version=exchangeResident(book,p)
  const legacy=JSON.parse(records.get('visit/'+p.id))
  delete legacy.resident
  records.set('visit/'+p.id,JSON.stringify(legacy))
  mount()
  for(const key of [p.id,id]){
    assert.equal(residentPlan(key,clock,position,book),null)
    assert.equal(meetResident({id:key,version,book,target,clock,position}),'stranger')
  }
  assert.equal(calls.length+events.length,0)
})

test('A venue must explicitly accept the exchange and have room before any paid request',async t=>{
  const {mount,id,state,records,calls,invite,target}=fixture(t)
  target.addEventListener('sz-friend-check',e=>{e.detail.ready=true})
  assert.equal(await invite(),'unavailable')
  assert.equal(await invite({target:null}),'unavailable')
  mount()
  state.ready=false
  assert.equal(await invite(),'unsuitable')
  state.ready=true
  for(const bad of ['42','0','7','0100000',Number(id)]){
    records.set('visit/'+bad,JSON.stringify({friend:true}))
    assert.equal(await invite({id:bad}),'stranger')
  }
  records.set('visit/'+id,JSON.stringify({friend:true,relation:'朋友'}))
  assert.equal(await invite(),'stranger')
  assert.equal(calls.length,0)
})

test('Incomplete, tool, mixed and negated replies never dispatch a visit via the actual provider',async t=>{
  const {mount,invite,state,events,entered}=fixture(t)
  mount()
  const yes=complete()
  for(const choices of [
    ...['愿意<不愿意>','愿意'+' '.repeat(320)+'不愿意','愿意'+' '.repeat(24),
      '愿意\u0000','不愿意','同意，但不来','“愿意','愿意”','愿意!!','\u200b愿意','我愿意？',
      ['愿意'],null].map(text=>[complete(text)]),
    [],[yes,yes],[{message:yes.message}],[{...yes,finish_reason:'length'}],
    [{...yes,finish_reason:'content_filter'}],
    ...[{refusal:'不愿意'},{tool_calls:[{}]},{function_call:{}}].map(extra=>
      [{...yes,message:{content:'愿意',...extra}}]),
  ]){
    state.reply=()=>({choices})
    assert.ok(['declined','unclear'].includes(await invite()))
  }
  assert.equal(events.length,0)
  assert.equal(entered.length,0)
  assert.equal(visitChoice('愿意'+' '.repeat(24)),'unclear')
  for(const text of ['愿意','\t“愿意”！\r\n','「我愿意」。']){
    state.reply=()=>({choices:[complete(text)]})
    assert.equal(await invite(),'accepted')
    assert.ok(endVisit(activeVisit()))
  }
  assert.equal(entered.length,3)
})

test('A pending offer is exclusive and aborts on disposal, cancellation, deletion and timeout',async t=>{
  const {mount,state,request,calls,events,target,changed,records}=fixture(t)
  const first=mount()
  state.reply=()=>new Promise(()=>{})
  const pending=request()
  assert.equal((await request()).status,'occupied')
  assert.equal(calls.length,1)
  first.dispose()
  assert.equal((await pending).status,'cancelled')
  const next=mount()
  const abort=new AbortController()
  const waiting=request({signal:abort.signal})
  abort.abort()
  await assert.rejects(waiting,{name:'AbortError'})
  const overdue=request()
  state.time=20_000
  next.sweep()
  assert.equal((await overdue).status,'cancelled')
  const hidden=request()
  target.dispatchEvent(new Event('pagehide'))
  assert.equal((await hidden).status,'cancelled')
  const deleted=request()
  records.clear();changed(null)
  assert.equal((await deleted).status,'cancelled')
  assert.ok(calls.every(options=>options.signal.aborted))
  assert.equal(events.length,0)
})

test('An offer is bound to the current scene and card until a single, prompt handoff',async t=>{
  const {mount,state,request,dispatch,book,entered,target}=fixture(t)
  mount()
  const old=await request()
  assert.equal(old.status,'accepted')
  mount()
  dispatch(old.detail)
  const abort=new AbortController()
  const cancelled=await request({signal:abort.signal})
  abort.abort()
  dispatch(cancelled.detail)
  const stale=await request()
  state.time=3_000
  dispatch(stale.detail)
  const blocked=await request()
  state.ready=false
  dispatch(blocked.detail)
  state.ready=true
  const removed=await request()
  assert.ok(forget(book,removed.detail.id))
  dispatch(removed.detail)
  assert.equal(entered.length,0)
  assert.equal(activeVisit(target),null)
})

test('A cross-tab re-exchange cannot revive a late answer, and external removal ends a live visit',async t=>{
  const {mount,id,exchange,state,request,invite,changed,entered}=fixture(t)
  mount()
  const other=createNotebook('visit')
  let respond
  state.reply=()=>new Promise(resolve=>{respond=resolve})
  const pending=request()
  assert.equal(forget(other,id),true)
  assert.equal(exchange(other),id)
  respond({choices:[complete()]})
  assert.equal((await pending).status,'cancelled','response can race ahead of storage notification')
  assert.equal(entered.length,0)
  state.reply=()=>({choices:[complete()]})
  assert.equal(await invite(),'accepted')
  const current=activeVisit()
  assert.equal(current.id,id)
  other.update(id,{memory:'上次聊过摄影'})
  changed()
  assert.equal(activeVisit(),current)
  assert.equal(forget(other,id),true)
  changed()
  assert.equal(activeVisit(),null)
})

test('A provider failure or a refusal leaves the venue available for a new explicit confirmation',async t=>{
  const {mount,invite,state,entered,calls}=fixture(t)
  mount()
  state.reply=()=>{throw Error('mock offline')}
  await assert.rejects(invite())
  state.reply=()=>({choices:[complete('下次吧')]})
  assert.equal(await invite(),'declined')
  state.reply=()=>({choices:[complete()]})
  assert.equal(await invite(),'accepted')
  assert.equal(calls.length,3)
  assert.equal(entered.length,1)
})
