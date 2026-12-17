import test from 'node:test'
import assert from 'node:assert/strict'
import {createNotebook} from '../contacts.js'
import {citizen,localReply} from '../identity.js'
import {createEncounters,forget,roster} from './book.js'
import {bindVisitRoom,visitChoice,visitHost,requestVisit} from './visit.js'

const firstWalker={id:'32',generation:1,look:'summit',x:3434,z:-65,y:.07}
const config={endpoint:'https://example.invalid/v1',model:'test-model',key:'test-only-not-a-key'}
const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
const store=new Map()
const storage={
  get length(){return store.size},
  key:i=>[...store.keys()][i], getItem:k=>store.get(k)??null,
  setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k),
}
const calls=[]
let answer='愿意'
test.beforeEach(t=>{
  Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true})
  store.clear();calls.length=0;answer='愿意'
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url,options})
    return Response.json({choices:[{finish_reason:'stop',message:{content:answer}}]})
  })
})
test.after(()=>{
  if(original)Object.defineProperty(globalThis,'localStorage',original)
  else delete globalThis.localStorage
})
function setup(){
  const book=createNotebook('notes:one')
  const encounters=createEncounters(book,()=>0)
  const guest=encounters.identify(firstWalker)
  assert.match(guest.id,/^[1-9]\d{6}$/)
  return {book,guest,encounters}
}

test('A recycled slot cannot inherit a friendship or leak a previous conversation',()=>{
  const {book,guest,encounters}=setup()
  assert.equal(guest.friend,false)
  assert.equal(encounters.identify({...firstWalker,x:-4}).id,guest.id)
  assert.deepEqual(book.ids(),[])
  assert.equal(store.size,0,'a greeting does not create an entry')
  const result=encounters.exchange(guest)
  assert.equal(result.saved,true)
  assert.equal(result.person.friend,true)
  const row=book.read(guest.id)
  assert.equal(row.relation,'朋友')
  assert.equal(row.look,'summit')
  assert.equal(encounters.identify(firstWalker).friend,true)
  book.update(guest.id,{messages:[{role:'user',content:'一起拍照'}],memory:'上次约好学摄影'})
  const next=encounters.identify({...firstWalker,generation:2})
  assert.notEqual(guest.id,next.id)
  assert.notEqual(guest.name,next.name)
  assert.equal(next.friend,false)
  assert.deepEqual(book.read(next.id).messages,[])
  const summoned=encounters.identify({...firstWalker,id:'5',generation:7,friendId:guest.id})
  assert.deepEqual(summoned,result.person)
  assert.equal(store.size,1)
  assert.deepEqual(Object.keys(JSON.parse([...store.values()][0])).sort(),
    ['card','friend','look','memory','messages','relation'])
  assert.equal(calls.length,0)
})

test('A phone reopened under the same profile can resume a conversation and erase it',()=>{
  const {book,guest,encounters}=setup()
  encounters.exchange(guest)
  book.update(guest.id,{messages:[{role:'user',content:'回来了'}],memory:'街头摄影'})
  const reopened=createNotebook('notes:one')
  const contact=roster(reopened)[0]
  assert.equal(contact.id,guest.id)
  assert.equal(contact.friend,true)
  assert.equal(contact.name,guest.name)
  assert.equal(reopened.read(contact.id).messages[0].content,'回来了')
  assert.match(localReply(contact,'还记得我吗？',reopened.read(contact.id)),/拍照/)
  assert.ok(roster(createNotebook('notes:two')).every(c=>!c.friend))
  // Even the same slot, generation and RNG on a later visit are not proof of identity.
  const afterReload=createEncounters(reopened,()=>0).identify(firstWalker)
  assert.notEqual(afterReload.id,contact.id)
  assert.equal(forget(reopened,contact.id),true)
  assert.equal(reopened.ids().length,0)
  assert.ok(!roster(reopened).some(c=>c.id===contact.id))
  assert.equal(store.size,0)
  assert.equal(calls.length,0)
})

test('Private mode retains the exchanged card during the current page only',t=>{
  const {book,guest,encounters}=setup()
  t.mock.method(storage,'setItem',()=>{throw Error('quota')})
  assert.equal(encounters.exchange(guest).saved,false)
  assert.equal(roster(book)[0].id,guest.id)
  assert.deepEqual(createNotebook('notes:one').ids(),[])
  assert.equal(calls.length,0)
})

test('Labels, partial credentials, absent consent or a cancelled request cannot invite someone',async()=>{
  const {book,guest,encounters}=setup()
  const opts={book,id:guest.id,config,confirmed:true}
  book.update(guest.id,{relation:'老友'})
  assert.equal((await requestVisit(opts)).status,'stranger')
  encounters.exchange(guest)
  assert.equal(book.read(guest.id).relation,'老友')
  for(const bad of [null,{}, {...config,key:''},{...config,model:''},{...config,endpoint:'http://example.invalid'}]){
    assert.equal(visitHost(bad),'')
    assert.equal((await requestVisit({...opts,config:bad})).status,'setup')
  }
  for(const confirmed of [0,false,'true',undefined,null]){
    assert.equal((await requestVisit({...opts,confirmed})).status,'cancelled')
  }
  assert.equal((await requestVisit({...opts,signal:AbortSignal.abort()})).status,'cancelled')
  assert.equal(calls.length,0)
})

test('A prior arrival cancels the request before any tokens are spent',async()=>{
  const {book,guest,encounters}=setup()
  encounters.exchange(guest)
  const target=new EventTarget()
  let check
  target.addEventListener('sz-friend-check',e=>{check=e.detail;e.preventDefault()})
  const result=await requestVisit({book,id:guest.id,confirmed:true,config,target})
  assert.deepEqual(check,{id:guest.id})
  assert.deepEqual(result,{status:'occupied'})
  assert.equal(calls.length,0)
})

function venue(t){
  const target=new EventTarget()
  const room=bindVisitRoom(target,{now:Date.now,preflight:()=>true,enter(){},leave(){}})
  t.after(room.dispose)
  return target
}

test('A confirmed BYOK invitation sends a single fixed question, never previous messages, coordinates or ID',async t=>{
  const {book,guest,encounters}=setup()
  encounters.exchange(guest)
  book.update(guest.id,{messages:[{role:'user',content:'private-history'}],memory:'private-memory'})
  const {status,detail}=await requestVisit({book,id:guest.id,config,confirmed:true,target:venue(t)})
  assert.equal(status,'accepted')
  assert.deepEqual(detail,{id:guest.id,name:guest.name,role:guest.role,look:guest.look})
  assert.equal(calls.length,1)
  const {url,options}=calls[0]
  assert.equal(url,'https://example.invalid/v1/chat/completions')
  assert.equal(options.headers.Authorization,'Bearer '+config.key)
  for(const hidden of [config.key,guest.id,'private-history','private-memory','summit','3434']){
    assert.ok(!options.body.includes(hidden))
    assert.ok(!JSON.stringify(detail).includes(hidden)||[guest.id,'summit'].includes(hidden))
  }
  const {messages}=JSON.parse(options.body)
  assert.equal(messages.length,2)
  assert.ok(messages[0].content.includes(citizen(guest.id).name))
  assert.match(messages[1].content,/游戏内/)
  assert.ok(!JSON.stringify([...store]).includes(config.key))
})

test('No actor appears on refusal, ambiguous answers, cancelled calls or a removed friend',async t=>{
  const {book,guest,encounters}=setup()
  encounters.exchange(guest)
  const opts={book,id:guest.id,confirmed:true,config,target:venue(t)}
  assert.equal(visitChoice('“愿意”！'),'accepted')
  assert.equal(visitChoice('不愿意'),'declined')
  for(const reply of ['下次吧','不同意','同意，但不来','愿意\n[执行操作]','{"accept":true}']){
    answer=reply
    const result=await requestVisit(opts)
    assert.ok(['declined','unclear'].includes(result.status))
    assert.equal(result.detail,undefined)
  }
  answer='同意'
  const abort=new AbortController()
  const pending=requestVisit({...opts,signal:abort.signal})
  abort.abort()
  await assert.rejects(pending,{name:'AbortError'})
  const removed=requestVisit(opts)
  forget(book,guest.id)
  assert.deepEqual(await removed,{status:'cancelled'})
})
