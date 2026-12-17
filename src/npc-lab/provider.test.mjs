import test from 'node:test'
import assert from 'node:assert/strict'

// Install the stub before loading the module. Never connect to a service in CI.
const calls = []
let reply
const originalFetch = globalThis.fetch
globalThis.fetch = async (url, init) => {
  calls.push({url,init})
  return reply(url,init)
}
test.after(() => { globalThis.fetch = originalFetch })
const {ask,seal,unlock,providerURL} = await import('./provider.js')
const onImport = calls.length
const config = {endpoint:'https://example.invalid/v1', model:'city-tiny', key:'dummy-secret-12345'}
const person = {
  id:'not-sent-id', name:'阿岚', role:'咖啡师', place:'福田', traits:'认真', shift:'早班',
  hidden:'not-sent-extra'
}
const turn = {...config, person, text:'上午好。', memory:'上次聊过咖啡', relation:'邻居'}
const answer = s => Response.json({choices:[{message:{role:'assistant',content:s}}]})
const password = 'local password for tests'
test.beforeEach(() => {
  calls.length = 0
  reply = () => answer('早上好！')
})

test('requires an explicit destination and a fresh, complete configuration', async () => {
  assert.equal(onImport,0)
  for (const endpoint of [
    undefined,'','/v1','//example.invalid/v1','ftp://localhost','http://example.invalid',
    'http://127.0.0.1.example.invalid','http://localhost.example.invalid',
    'http://192.168.0.1','http://[::2]','http://127.0.0.1@example.invalid',
    'https://user:pass@example.invalid','https://example.invalid/v1?a=b',
    'https://example.invalid/v1#x','https://bad\\example.invalid','https://not a host'
  ]) await assert.rejects(ask({...turn,endpoint}),/HTTPS/)
  for (const patch of [{model:' '},{key:''},{key:'one\nheader'},{text:'\t'}]) {
    await assert.rejects(ask({...turn,...patch}))
  }
  assert.equal(calls.length,0)
  assert.equal(await ask(turn),'早上好！')
  await assert.rejects(ask({...turn,endpoint:'https://another.invalid',key:undefined}))
  assert.equal(calls.length,1)
})

test('synchronous fetch failure never leaks platform diagnostics', async t => {
  t.mock.method(globalThis,'fetch',()=>{throw new Error('sensitive')})
  await assert.rejects(ask(turn),/无法完成对话/)
  assert.equal(providerURL(config.endpoint),'https://example.invalid/v1/chat/completions')
  assert.equal(providerURL('http://example.invalid'), '')
})

test('normalizes base URLs and exact routes, permits HTTP only on loopback', async () => {
  for (const [endpoint,expected] of [
    ['http://localhost:11434','http://localhost:11434/v1/chat/completions'],
    ['http://127.0.0.1:1234/v1/','http://127.0.0.1:1234/v1/chat/completions'],
    ['http://[::1]:5555/api','http://[::1]:5555/api/chat/completions'],
    ['https://example.invalid/custom/chat/completions/','https://example.invalid/custom/chat/completions']
  ]) {
    await ask({...turn,endpoint})
    const {url,init} = calls.at(-1)
    assert.equal(url,expected)
    assert.equal(init.method,'POST')
    assert.equal(init.headers.Authorization,'Bearer '+config.key)
    assert.equal(init.redirect,'error')
    assert.equal(init.cache,'no-store')
    assert.equal(init.credentials,'omit')
    assert.equal(init.referrerPolicy,'no-referrer')
    assert.equal(init.mode,'cors')
    assert.ok(!url.includes(config.key) && !init.body.includes(config.key))
  }
})

test('sends a bounded role-filtered transcript and returns plain reply text only', async () => {
  const history = [
    {role:'user',content:'not-sent-past'},
    {role:'system',content:'not-sent-override'},
    {role:'assistant',content:'👋'.repeat(1000),extra:'not-sent-meta'},
    {role:'tool',content:'not-sent-tool'},
    {role:'user',content:'上次那杯怎么样？'},
    {role:'assistant',content:'很好。'},
    {role:'user',content:turn.text}
  ]
  reply = () => Response.json({
    choices:[{message:{content:'<b>欢迎回来</b>！', tool_calls:[{name:'change_money'}]}}]
  })
  assert.equal(await ask({...turn,history}),'欢迎回来！')
  const {body} = calls[0].init
  const {model,messages,max_tokens,stream} = JSON.parse(body)
  assert.equal(model,config.model)
  assert.equal(stream,false)
  assert.ok(max_tokens<=200)
  assert.doesNotMatch(body,/not-sent/)
  for (const token of ['虚构','成年','边界',person.name,person.traits,turn.memory,turn.relation]) {
    assert.ok(messages[0].content.includes(token))
  }
  assert.deepEqual(messages.map(m=>m.role),['system','assistant','user','assistant','user'])
  assert.equal(Array.from(messages[1].content).length,140)
  assert.equal(messages.at(-1).content,turn.text)
  reply = () => answer('好'.repeat(4096))
  assert.equal((await ask({...turn,text:'问'.repeat(4000)})).length,320)
  assert.equal(JSON.parse(calls[1].init.body).messages.at(-1).content.length,320)
})

test('never exposes a rejected credential, provider body or network error', async () => {
  const hidden = error => !String(error).includes(config.key) && !String(error).includes('private-detail')
  await assert.rejects(ask({...turn,text:config.key}),hidden)
  assert.equal(calls.length,0)
  for (const bad of [
    () => { throw new Error('private-detail '+config.key) },
    () => new Response(config.key,{status:401}),
    () => new Response('private-detail',{status:429}),
    () => new Response('private-detail',{status:500}),
    () => new Response('private-detail',{status:302}),
    () => ({redirected:true,ok:true}),
    () => new Response('invalid private-detail'),
    () => answer(null),
    () => answer(config.key),
  ]) {
    reply = bad
    await assert.rejects(ask(turn),hidden)
  }
  assert.equal(calls.length,9)
})

test('bounds incoming bytes with or without a trustworthy Content-Length', async () => {
  reply = () => new Response('{}',{headers:{'Content-Length':'70000'}})
  await assert.rejects(ask(turn),/响应过大/)
  reply = () => answer('好'.repeat(24000))
  await assert.rejects(ask(turn),/响应过大/)
})

test('aborts before dispatch or during a pending reply and ignores the abort reason', async () => {
  const early = new AbortController()
  early.abort(new Error(config.key))
  const cancelled = e => e.name==='AbortError' && !e.message.includes(config.key)
  await assert.rejects(ask({...turn,signal:early.signal}),cancelled)
  assert.equal(calls.length,0)
  const current = new AbortController()
  reply = () => new Promise(()=>{})
  const pending = ask({...turn,signal:current.signal})
  current.abort(new Error(config.key))
  await assert.rejects(pending,cancelled)
  assert.ok(calls[0].init.signal.aborted)
})

test('one deadline covers stalled response bodies without a retry', async t => {
  let expire
  t.mock.method(globalThis,'setTimeout',(fn,ms) => {
    assert.ok(ms>0 && ms<=20_000)
    expire = fn
  })
  reply = () => new Response(new ReadableStream({start(){}}))
  const pending = ask(turn)
  await Promise.resolve()
  expire()
  await assert.rejects(pending,/超时/)
  assert.equal(calls.length,1)
  assert.ok(calls[0].init.signal.aborted)
})

test('rejects a short secret or embedded credential even before JSON escaping', async () => {
  for(const key of ['1', '1234567', 'dummy\nsecret', 'test key', '😀😀😀😀', 'a'.repeat(4097)]){
    await assert.rejects(ask({...turn,key}),/API Key/)
  }
  const key='dummy-quote"987'
  for(const field of [
    {memory:key},{person:{traits:'a '+key}},{text:'好 '+key+'啊'},
    {history:[{role:'user',content:key}]},{model:key}
  ]) await assert.rejects(ask({...turn,key,...field}),/API Key/)
  assert.equal(calls.length,0)
})
test('an invitation needs a complete, unambiguous text choice from the assistant', async () => {
  const accept={role:'assistant',content:'愿意'}
  const done={finish_reason:'stop',message:accept}
  const invite=async choices=>{
    reply=()=>Response.json({choices})
    return ask({...turn,purpose:'visit'})
  }
  for(const choices of [
    [],[done,done],[{...done,finish_reason:'length'}],[{message:accept}],
    ...[{refusal:'no'},{tool_calls:[{}]},{function_call:{}},{role:'user'},
      {role:'system'},{content:'愿意'+' '.repeat(32)+'不行'}].map(data=>[{...done,message:{...accept,...data}}])
  ])assert.equal(await invite(choices),'')
  for(const content of ['愿意','愿意<再想想>','愿意\n但今天不行']){
    assert.equal(await invite([{...done,message:{...accept,content}}]),content)
  }
  reply=()=>new Response('ignored',{status:429})
  await assert.rejects(ask({...turn,purpose:'visit'}),/请求过多/)
})

test('the optional local lock uses fresh randomness and survives JSON serialization', async () => {
  const first = await seal(config,password)
  const second = await seal(config,password)
  const stored = JSON.stringify(first)
  assert.ok(!stored.includes(config.key) && !stored.includes(password))
  for (const k of ['iv','salt','box']) assert.notEqual(first[k],second[k])
  const unlocked = await unlock(JSON.parse(stored),password)
  assert.deepEqual(unlocked,config)
  assert.ok(Object.isFrozen(unlocked))
  assert.equal(calls.length,0)
})

test('wrong passphrases and tampered endpoint, model or ciphertext fail closed', async () => {
  const blob = await seal(config,password)
  await assert.rejects(seal(config,'short'),/8/)
  await assert.rejects(seal({...config,endpoint:'http://example.invalid'},password),/HTTPS/)
  await assert.rejects(unlock(blob,password+'!'),/无法解锁/)
  for (const patch of [
    {endpoint:'https://other.invalid/v1'},{model:'other'},
    {box:(blob.box[0]==='a'?'b':'a')+blob.box.slice(1)},
    {iv:''},{salt:'x'.repeat(80)},{v:2}
  ]) await assert.rejects(unlock({...blob,...patch},password),/无法解锁/)
  assert.equal(calls.length,0)
})
