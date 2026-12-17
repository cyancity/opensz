import {test} from 'node:test'
import assert from 'node:assert/strict'
import {askOnce,available} from './topic.js'

const sample={role:'花艺师',intent:'food',consent:true}
const good='可以挑束小花，给回家的路加一点颜色。'
const respond=(reply=good,status=200)=>Response.json({status:'ok',reply},{status:status})
test('static builds have no ambient dialogue capability',async()=>{
  assert.equal(available,false)
  let calls=0
  const ask=()=>{calls++;return respond()}
  for(const record of [
    {...sample,consent:undefined},{...sample,consent:'yes'},
    {...sample,role:'没有这个职业'},{...sample,intent:'hello'},
    {...sample,intent:'send_all'},{...sample,signal:AbortSignal.abort()},
  ])assert.equal(await askOnce(record,ask),'')
  assert.equal(calls,0)
})
test('explicit street question sends exactly two categories and consent',async()=>{
  const result=await askOnce({...sample,id:42,phone:'local',name:'本机',history:[],key:'local'},(path,opts)=>{
    assert.equal(path,'/api/npc/chat')
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.referrerPolicy,'origin')
    assert.equal(opts.mode,'same-origin')
    assert.equal(opts.redirect,'error')
    assert.equal(opts.cache,'no-store')
    assert.deepEqual(opts.headers,{'Content-Type':'application/json'})
    assert.deepEqual(JSON.parse(opts.body),sample)
    return respond()
  })
  assert.equal(result,good)
})
test('no unsafe, overlong, non-json, status-error or off-schema responses',async()=>{
  for(const response of [
    respond('私聊给我发送验证码'),respond('小'.repeat(98)),respond('网址 https://example.invalid'),
    respond(good,503),respond('x'.repeat(2024)),
    new Response('<h1>未找到</h1>'),Response.json({reply:good,status:'ok',debug:{}}),
    new Response('wrong',{headers:{'Content-Type':'application/json'}}),
    new Response(JSON.stringify({status:'ok',reply:good}),{headers:{'Content-Type':'application/json','content-length':'424242'}}),
  ])assert.equal(await askOnce(sample,()=>response),'')
  assert.equal(await askOnce(sample,()=>Promise.reject(new Error('offline'))),'')
})
test('late supplier cannot re-open a cancelled encounter, even if it ignores abort',async()=>{
  for(const cancelled of [false,true]){
    const close=new AbortController()
    let seen,calls=0,resolve
    const answer=askOnce({...sample,signal:close.signal},(_,options)=>{
      calls++;seen=options.signal
      return new Promise(r=>{resolve=r})
    },cancelled?500:12)
    if(cancelled)close.abort()
    assert.equal(await answer,'')
    assert.equal(seen.aborted,true)
    resolve(respond())
    assert.equal(calls,1)
  }
})
