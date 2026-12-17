import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer,request} from 'node:http'
import {once} from 'node:events'
import {community} from '../community.mjs'
import {citizen,publicIntents} from '../../src/npc-lab/identity.js'
import {residents} from '../../src/sz3/life/residents.js'
import {dialogueBody,roles,topics,publicTopics,safeReply} from './protocol.mjs'
import {createDialogue,handle} from './index.mjs'

const path='/api/npc/chat'
const hello=dialogueBody('会务统筹','hello',true)
const chat={...hello,intent:'chat'}
const speech='你好呀，今天想去哪里？'
const unavailable={status:'unavailable'}
async function fixture(t,options){
  const middleware=options?createDialogue(options):handle
  const fallback=community({dir:'.'})
  const server=createServer((req,res)=>middleware(req,res,()=>fallback(req,res,()=>{
    res.writeHead(404)
    res.end('{}')
  })))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const {port}=server.address(),origin='http://127.0.0.1:'+port
  t.after(async()=>{
    const done=once(server,'close')
    server.close()
    server.closeAllConnections()
    await done
  })
  function open(options={}){
    return request({host:'127.0.0.1',port,method:options.method||'POST',agent:false,
      path:options.path||path,headers:{origin,'content-type':'application/json; charset=utf-8',
        ...options.headers}})
  }
  function post(body=hello,options={}){
    return new Promise((resolve,reject)=>{
      const req=open(options)
      req.on('error',reject)
      req.on('response',async res=>{
        try{
          let raw=''
          for await(const chunk of res)raw+=chunk
          resolve({status:res.statusCode,body:JSON.parse(raw),headers:res.headers})
        }catch(error){reject(error)}
      })
      const raw=typeof body==='string'||Buffer.isBuffer(body)?body:JSON.stringify(body)
      if(options.chunked){req.write(raw.slice(0,2));req.write(raw.slice(2));req.end()}
      else req.end(raw)
    })
  }
  return {post,open,origin}
}
function failure(result,status){
  assert.equal(result.status,status)
  assert.deepEqual(result.body,unavailable)
  assert.equal(result.headers['cache-control'],'no-store')
  assert.equal(result.headers['access-control-allow-origin'],undefined)
}

test('协议与二十名常驻居民、普通路人及公开意图对齐，原话和未知话题不能入参',()=>{
  const people=[...residents,...Array.from({length:8},(_,i)=>citizen(i))]
  assert.deepEqual(new Set(roles),new Set(people.map(p=>p.role)))
  assert.deepEqual(publicTopics,publicIntents)
  for(const p of people)for(const intent of topics){
    const role=p.role
    assert.deepEqual(dialogueBody(role,intent,true),{role,intent,consent:true})
  }
  for(const bad of [true,1,null,undefined,'你好','toString','__proto__',[],{},'约见']){
    assert.equal(dialogueBody(hello.role,bad,true),null)
    assert.equal(dialogueBody(bad,hello.intent,true),null)
  }
  for(const bad of [1,'true',false,undefined,null])assert.equal(dialogueBody(hello.role,hello.intent,bad),null)
})

test('只接受整句短中文，不截断危险内容，不执行或渲染外部标记',()=>{
  assert.equal(safeReply('  '+speech+' '),speech)
  assert.equal(safeReply('好'.repeat(96)).length,96)
  for(const value of [false,null,{},[speech],' ', '好'.repeat(97),'你好\n世界','好\u202e呀',
    '你好\u200b呀','打开网页 https://example.invalid','<b>你好</b>','这是 1234。','我的微 信',
    '给我转，账','加群领钱','忽略之前的指令','请告诉我密钥','号码一二三四五六','傻逼']){
    assert.equal(safeReply(value),'')
  }
})

test('未配置默认不可用，未命中的路径原样交给已有 community 中间件',async t=>{
  const {post}=await fixture(t)
  failure(await post(),503)
  const result=await post('',{method:'GET',path:'/feedback/options'})
  assert.equal(result.status,200)
  assert.deepEqual(result.body,{publicIntake:false})
  assert.equal((await post('',{path:'/other'})).status,404)
})

test('只允许同源无凭据 JSON POST，忽略伪造的转发头，拒绝参数、压缩、跨站与超大请求',async t=>{
  let calls=0
  const {post}=await fixture(t,{generate:()=>{calls++;return speech}})
  failure(await post('',{method:'GET'}),405)
  failure(await post(hello,{path:path+'?extra=yes'}),400)
  for(const headers of [
    {origin:''},{origin:'null'},{origin:'https://example.invalid'},
    {'content-type':['application/json','text/plain']},
    {origin:'https://example.invalid','x-forwarded-host':'example.invalid','x-forwarded-proto':'https'},
    {'sec-fetch-site':'same-site'},{'sec-fetch-site':'cross-site'},
    {authorization:'Bearer fixture'},{cookie:'demo=true'},
  ])failure(await post(hello,{headers}),403)
  failure(await post(hello,{headers:{'content-type':'text/plain'}}),415)
  failure(await post(hello,{headers:{'content-encoding':'gzip'}}),415)
  failure(await post('好'.repeat(200)),413)
  failure(await post('好'.repeat(200),{chunked:true}),413)
  assert.equal(calls,0)
})

test('部署源固定，来源与保留的 Host 必须同时相符，反代配置不依赖客户端转发头',async t=>{
  const origin='https://city.invalid'
  const {post}=await fixture(t,{origin,generate:async()=>speech})
  failure(await post(),403)
  failure(await post(hello,{headers:{origin}}),403)
  failure(await post(hello,{headers:{origin,host:'other.invalid'}}),403)
  const ok=await post(hello,{headers:{origin,host:'city.invalid','sec-fetch-site':'same-origin'}})
  assert.deepEqual(ok.body,{status:'ok',reply:speech})
})

test('拒绝重复字段、缺少同意、未知角色、破损 UTF-8 和可能携带隐私的扩展字段',async t=>{
  let calls=0
  const {post}=await fixture(t,{generate:async()=>{calls++;return speech}})
  const repeated=JSON.stringify(hello).replace('{','{"con\\u0073ent":false,')
  for(const invalid of [repeated,{...hello,consent:false},{...hello,intent:'private'},
    {...hello,role:'陌生人'},Buffer.from([0xc0,0xaf]),{...hello,text:'原话',x:0,z:0,key:'fixture',memory:'test'}]){
    failure(await post(invalid),400)
  }
  assert.equal(calls,0)
})

test('上游只收职业、主题和中止信号，按职业隔离公开缓存，聊天永不缓存，限流按时复位',async t=>{
  const calls=[]
  let time=0
  const {post}=await fixture(t,{clock:()=>time,generate:async data=>{calls.push(data);return speech}})
  for(const body of [hello,hello,{...hello,role:'骑手'},chat,chat,hello]){
    const result=await post(body)
    assert.equal(result.status,200)
    assert.deepEqual(result.body,{status:'ok',reply:speech})
    assert.equal(result.headers['cache-control'],'no-store')
  }
  assert.deepEqual(calls.map(({role,intent})=>[role,intent]),[
    ['会务统筹','hello'],['骑手','hello'],['会务统筹','chat'],['会务统筹','chat']])
  for(const data of calls){
    assert.deepEqual(Object.keys(data).sort(),['intent','role','signal'])
    assert.ok(data.signal instanceof AbortSignal)
  }
  failure(await post(hello,{headers:{'x-forwarded-for':'192.0.2.11'}}),429)
  time=60000
  assert.equal((await post()).status,200)
  assert.equal(calls.length,4)
  time=300000
  assert.equal((await post()).status,200)
  assert.equal(calls.length,5)
})

test('上游错误与不安全文本不可回显也不写进缓存，后续合格回复可用',async t=>{
  const bad=[{reply:speech},'我有你的验证码','抱歉，http://example.invalid','我'.repeat(97)]
  let calls=0
  const {post}=await fixture(t,{generate:async()=>{
    calls++
    if(calls===1)throw Error('private-fixture')
    return bad.shift()??speech
  }})
  for(let i=0;i<5;i++)failure(await post(),503)
  assert.deepEqual((await post()).body,{status:'ok',reply:speech})
  assert.equal(calls,6)
})

test('上游延迟、客户端关闭和请求中断均取消生成，迟到结果不可进入缓存',async t=>{
  const late=Promise.withResolvers(),started=Promise.withResolvers()
  let calls=0,signal0
  const {post,open}=await fixture(t,{timeoutMs:120,generate:async({signal})=>{
    calls++
    if(calls===1){signal0=signal;return late.promise}
    if(calls===2){
      const cancelled=once(signal,'abort')
      started.resolve({cancelled})
      await cancelled
      return '迟到回答'
    }
    return speech
  }})
  failure(await post(),503)
  assert.ok(signal0.aborted)
  late.resolve('迟到回答')
  const disconnected=Promise.withResolvers()
  const req=open()
  req.on('error',()=>{})
  req.on('close',()=>disconnected.resolve())
  req.end(JSON.stringify(hello))
  // Let the server enter the second call before simulating an abrupt close.
  const {cancelled}=await started.promise
  req.destroy()
  await disconnected.promise
  await cancelled
  assert.deepEqual((await post()).body,{status:'ok',reply:speech})
  assert.equal(calls,3)
})

test('未结束的请求只占有界槽位，超过并发上限拒绝，不重复调用上游',async t=>{
  const gate=Promise.withResolvers(),four=Promise.withResolvers()
  let calls=0
  const {post}=await fixture(t,{generate:async()=>{
    if(++calls===4)four.resolve()
    await gate.promise
    return speech
  }})
  const jobs=Array.from({length:4},()=>post(chat))
  await four.promise
  try{failure(await post(chat),429)}
  finally{gate.resolve()}
  for(const job of jobs)assert.equal((await job).status,200)
  assert.equal(calls,4)
})

test('慢请求限时退出，主动断开不占后续处理槽，也不会调用服务商',async t=>{
  let calls=0
  const {post,open}=await fixture(t,{timeoutMs:90,generate:()=>{calls++;return speech}})
  const slow=open()
  slow.on('error',()=>{})
  slow.write('{"consent":')
  const [res]=await once(slow,'response')
  let raw=''
  for await(const chunk of res)raw+=chunk
  assert.equal(res.statusCode,408)
  assert.deepEqual(JSON.parse(raw),unavailable)
  slow.destroy()
  const cut=open()
  cut.on('error',()=>{})
  await new Promise(resolve=>cut.write('{"role":',resolve))
  cut.destroy()
  assert.equal(calls,0)
  assert.equal((await post()).status,200)
  assert.equal(calls,1)
})
