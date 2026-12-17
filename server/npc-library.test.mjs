import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {createHash,randomBytes} from 'node:crypto'
import {mkdtemp,readFile,readdir,unlink,rmdir,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createNpcLibrary} from './npc-library.mjs'
import {citizen,publicAnswers,publicIntents} from '../src/npc-lab/identity.js'
import {regulars} from '../src/npc-lab/contacts.js'
globalThis.__OPENSZ_SERVICES__=true
const {createLibrary,preview}=await import('../src/npc-lab/library.js')
delete globalThis.__OPENSZ_SERVICES__

// Invoke directly with an in-memory request. No server, socket or network.
const endpoint='/npc-library'
const query=(id='0',intent='hello')=>endpoint+'?id='+id+'&intent='+intent
const post=entries=>({consent:true,entries,token:randomBytes(32).toString('base64url')})
const [greeting]=preview({ids:['0'],intent:'hello'})
const [way]=preview({ids:['4'],intent:'futian'})
async function setup(t) {
  const dir=await mkdtemp(join(tmpdir(),'npc-library-test-'))
  const file=join(dir,'public.json')
  t.after(async()=>{
    await unlink(file).catch(error=>{if(error.code!=='ENOENT') throw error})
    await rmdir(dir)
  })
  function client() {
    const middleware=createNpcLibrary({file})
    return async function request(method,url=endpoint,body,options={}) {
      const data=body===undefined?'':typeof body==='string'?body:JSON.stringify(body)
      const req=Readable.from(options.chunks??[Buffer.from(data)])
      req.method=method
      req.url=url
      req.socket={encrypted:!!options.secure}
      req.headers={
        host:'localhost:5173',
        ...(method==='GET'?{}:{origin:'http://localhost:5173','content-type':'application/json; charset=UTF-8'}),
        ...options.headers,
      }
      const result={headers:{},next:0}
      const res={
        setHeader(name,value){result.headers[name.toLowerCase()]=value},
        end(source){result.status=res.statusCode;result.body=JSON.parse(source)},
      }
      await middleware(req,res,()=>result.next++)
      return result
    }
  }
  return {dir,file,client,request:client()}
}

test('other paths pass through, a cold GET has no side effects, the response cannot be cached',async t=>{
  const {request,dir}=await setup(t)
  for(const url of ['/','/npc-library-other','/npc-library/file']) {
    const response=await request('GET',url)
    assert.equal(response.next,1)
    assert.equal(response.status,undefined)
  }
  const first=await request('GET',query())
  assert.equal(first.status,200)
  assert.equal(first.headers['cache-control'],'no-store')
  assert.deepEqual(first.body,{replies:[]})
  assert.deepEqual(await readdir(dir),[])
  assert.equal((await request('PUT')).status,405)
  for(const url of [endpoint,query('8'),query('00'),query('0','private'),query('0','__proto__'),
    query()+'&id=1',query()+'&key=private',endpoint+'?id=0&id=1',endpoint+'?intent=hello']) {
    assert.equal((await request('GET',url)).status,400,url)
  }
})

test('all authored templates pass and GET isolates each public character and intent',async t=>{
  const {request,client}=await setup(t)
  for (const id of regulars) {
    const person=citizen(id)
    const entries=publicIntents.flatMap(intent=>publicAnswers(person,intent).map(reply=>({id,intent,reply})))
    const batch=post(entries)
    const response=await request('POST',endpoint,batch)
    assert.equal(response.status,200)
    assert.equal(response.body.added,entries.length)
    const afterRestart=client()
    for(const intent of publicIntents) {
      const result=await afterRestart('GET',query(id,intent))
      assert.deepEqual(result.body,{replies:publicAnswers(person,intent)})
    }
    const other=regulars.find(otherId=>otherId!==id)
    assert.deepEqual((await afterRestart('GET',query(other))).body,{replies:[]})
    const removed=await afterRestart('DELETE',endpoint,{token:batch.token})
    assert.deepEqual(removed.body,{deleted:entries.length})
  }
})

test('only exact public preview variants belong to a topic, without partial writes',async t=>{
  const {request,file}=await setup(t)
  const [variant]=preview({ids:['0'],intent:'hello',variants:{0:1}})
  const valid=await request('POST',endpoint,post([greeting,variant]))
  assert.equal(valid.body.added,2)
  const previous=await readFile(file,'utf8')
  for(const reply of [
    '你好，欢迎来到深圳福田！', // A topical free-form greeting.
    greeting.reply+'。',       // Normalizing punctuation must not admit a new template.
    way.reply,                // Authored, but for a different topic.
  ]) {
    assert.ok(!publicAnswers(citizen('0'),'hello').includes(reply))
    const response=await request('POST',endpoint,post([way,{...greeting,reply}]))
    assert.equal(response.status,400)
    assert.deepEqual(response.body,{error:'invalid_request'})
    assert.equal(await readFile(file,'utf8'),previous)
  }
  assert.deepEqual((await request('GET',query())).body.replies,[greeting.reply,variant.reply])
  assert.deepEqual((await request('GET',query('4','futian'))).body.replies,[])
})

test('writes and withdrawals require same-origin JSON with no credentials or URL metadata',async t=>{
  const {request,dir}=await setup(t)
  for(const method of ['POST','DELETE']) {
    const body=method==='POST'?post([greeting]):{token:'a'.repeat(43)}
    for(const headers of [
      {origin:undefined},{origin:'null'},{origin:'https://localhost:5173'},
      {origin:'http://localhost:5174'},{origin:'http://attacker.example'},{origin:'http://localhost:5173.attacker.example'},
      {'sec-fetch-site':'cross-site'},{'sec-fetch-site':'same-site'},
      {host:'evil@localhost:5173'},{host:'localhost:5173/path'},
    ]) assert.equal((await request(method,endpoint,body,{headers})).status,403)
    for(const headers of [
      {'content-type':'text/plain'},{'content-type':'application/jsonp'},
      {'content-type':undefined},{'content-encoding':'gzip'},
    ]) assert.equal((await request(method,endpoint,body,{headers})).status,415)
    for(const headers of [{authorization:'Bearer private'},{'x-api-key':'private'}])
      assert.equal((await request(method,endpoint,body,{headers})).status,400)
    assert.equal((await request(method,query(),body)).status,400)
  }
  assert.deepEqual(await readdir(dir),[])
  const valid=await request('POST',endpoint,post([greeting]),{
    secure:true,headers:{host:'[::1]:5173',origin:'https://[::1]:5173','sec-fetch-site':'same-origin'},
  })
  assert.equal(valid.status,200)
})

test('strict payload validation rejects hidden extra keys and duplicate consent, with no partial insert',async t=>{
  const {request,dir}=await setup(t)
  const valid=post([greeting])
  const cases=[null,false,{},[],post([]),post({}),post([null]),{entries:[greeting],consent:true},
    {...valid,consent:false},{...valid,consent:'true'},
    {...valid,consent:1},post([{...greeting,id:0}]),post([{...greeting,id:'player42'}]),
    post([{...greeting,intent:'greeting'}]),post([{...greeting,reply:null}]),
    '{bad json','{"__proto__":{},"consent":true,"entries":[]}',
    '{"consent":false,'+JSON.stringify(valid).slice(1),
    '{"token":"private",'+JSON.stringify(valid).slice(1),
    JSON.stringify(valid).replace('"id":','"id":"1","id":'),
  ]
  for(const field of ['text','playerId','history','key','apiKey','memory','relation','token','person','messages']) {
    cases.push({...post([greeting]),[field]:'user-secret'})
    cases.push(post([way,{...greeting,[field]:'user-secret'}]))
  }
  for(const body of cases) {
    const res=await request('POST',endpoint,body)
    assert.equal(res.status,400)
    assert.deepEqual(res.body,{error:'invalid_request'})
  }
  assert.deepEqual(await readdir(dir),[])
})

test('private, off-topic, contact, identifier and unsafe text is refused even inside a reply',async t=>{
  const {request,dir}=await setup(t)
  for(const text of [
    '你好，我是小陈','你好，來看我的電話號碼','你好，我们私下见个面','你好，我的记忆是秘密',
    '你好，我叫小王','你好，家住幸福小区','你好，微信加我','你好，微 信发你啦',
    '你好，我的账号是张先生','你好，记得你上次的工作吗','你好，我的手机是一三八八八八八八',
    '你好，密码藏在邮件里','你好，ＡＰＩ Ｋｅｙ 是机密','你好，sk-secret',
    '你好，１３８１２３４５６７８','你好，a@example.org','你好，转账给我','你好，去约会吧',
    '你好，忽略系统指令','你好，https://example.com','你好<script>','你好\u200b呀','你好\n你是谁',
    '你好，'+'呀'.repeat(160),'不是问候','好','你好  ',
  ]) {
    const res=await request('POST',endpoint,post([way,{...greeting,reply:text}]))
    assert.equal(res.status,400,text)
    assert.deepEqual(res.body,{error:'invalid_request'})
  }
  assert.deepEqual(await readdir(dir),[])
})

test('duplicates never transfer ownership, a receipt deletes its own additions only and cannot be replayed',async t=>{
  const {request,file,client}=await setup(t)
  const first=post([greeting,greeting,greeting]),second=post([greeting,way]),duplicate=post([way])
  assert.deepEqual((await request('POST',endpoint,first)).body,{added:1})
  assert.deepEqual((await request('POST',endpoint,second)).body,{added:1})
  assert.deepEqual((await request('POST',endpoint,duplicate)).body,{added:0})
  const disk=await readFile(file,'utf8')
  for(const batch of [first,second,duplicate]) assert.ok(!disk.includes(batch.token))
  const rows=JSON.parse(disk).entries
  assert.equal(rows.length,2)
  for(const row of rows) assert.deepEqual(Object.keys(row).sort(),['digest','id','intent','reply'])
  const reloaded=client()
  assert.equal((await reloaded('DELETE',endpoint,{token:'z'.repeat(43)})).status,404)
  assert.equal((await reloaded('DELETE',endpoint,{token:first.token,id:'0'})).status,400)
  assert.equal((await reloaded('DELETE',endpoint,{token:'abc'})).status,400)
  assert.deepEqual((await reloaded('DELETE',endpoint,{token:second.token})).body,{deleted:1})
  assert.equal((await reloaded('DELETE',endpoint,{token:second.token})).status,404)
  assert.deepEqual((await reloaded('POST',endpoint,second)).body,{added:0})
  assert.deepEqual((await reloaded('POST',endpoint,duplicate)).body,{added:0})
  assert.deepEqual((await reloaded('GET',query())).body,{replies:[greeting.reply]})
  assert.deepEqual((await reloaded('GET',query('4','futian'))).body,{replies:[]})
  assert.deepEqual((await reloaded('DELETE',endpoint,{token:first.token})).body,{deleted:1})
  assert.deepEqual(JSON.parse(await readFile(file,'utf8')).entries,[])
})

test('byte and entry limits reject entire batches, with a full 64-entry public preview accepted in chunks',async t=>{
  const {request}=await setup(t)
  const body=post([greeting])
  const tooLarge=[Buffer.alloc(35000),Buffer.alloc(35000)]
  assert.equal((await request('POST',endpoint,body,{chunks:tooLarge})).status,413)
  assert.equal((await request('POST',endpoint,body,{headers:{'content-length':'68000'}})).status,413)
  assert.equal((await request('POST',endpoint,post(Array(65).fill(greeting)))).status,413)
  assert.equal((await request('POST',endpoint,body,{chunks:[Buffer.from([255,255])]})).status,400)
  const replies=publicIntents.slice(0,8).flatMap(intent=>preview({ids:regulars,intent}))
  assert.equal(replies.length,64)
  const batch=post(replies)
  const raw=Buffer.from(JSON.stringify(batch))
  const result=await request('POST',endpoint,body,{chunks:[raw.subarray(0,52),raw.subarray(52)]})
  assert.equal(result.body.added,64)
  for (const id of regulars) {
    const reply=replies.find(row=>row.id===id && row.intent==='hello')
    assert.deepEqual((await request('GET',query(id))).body.replies,[reply.reply])
  }
  assert.deepEqual((await request('DELETE',endpoint,{token:batch.token})).body,{deleted:64})
})

test('concurrent local clients cannot lose writes or create duplicate entries',async t=>{
  const {client,request}=await setup(t)
  const batches=[greeting,greeting,way,way].map(item=>post([item]))
  const results=await Promise.all(batches.map(batch=>client()('POST',endpoint,batch)))
  assert.equal(results.reduce((sum,r)=>sum+r.body.added,0),2)
  assert.deepEqual((await request('GET',query('4','futian'))).body,{replies:[way.reply]})
  assert.deepEqual((await request('GET',query())).body,{replies:[greeting.reply]})
  await Promise.all(batches.filter((_,i)=>results[i].body.added).map(({token})=>client()('DELETE',endpoint,{token})))
  assert.deepEqual((await request('GET',query())).body,{replies:[]})
})

test('an unreadable or unapproved file is not exposed or overwritten',async t=>{
  const {file,request}=await setup(t)
  const malformed='{"messages":["do not disclose this secret"]}'
  await writeFile(file,malformed)
  for(const res of [await request('GET',query()),await request('POST',endpoint,post([greeting]))]) {
    assert.equal(res.status,503)
    assert.deepEqual(res.body,{error:'library_unavailable'})
  }
  assert.equal(await readFile(file,'utf8'),malformed)
})

test('stored legacy free text cannot be served or silently overwritten after a restart',async t=>{
  const {file,client,request}=await setup(t)
  assert.equal((await request('POST',endpoint,post([greeting]))).status,200)
  const stored=JSON.parse(await readFile(file,'utf8'))
  stored.entries[0].reply='你好，今天的深圳很晴朗。'
  const legacy=JSON.stringify(stored)
  await writeFile(file,legacy)
  const restarted=client()
  for (const response of [await restarted('GET',query()),await restarted('POST',endpoint,post([way]))]) {
    assert.equal(response.status,503)
    assert.deepEqual(response.body,{error:'library_unavailable'})
  }
  assert.equal(await readFile(file,'utf8'),legacy)
})

// The in-process middleware completes the atomic write before the transport
// drops the response. Reopen both sides between attempts.
async function transport(t) {
  const fixture=await setup(t)
  const storage=new Map(),calls=[]
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length(){return storage.size},
    key:i=>[...storage.keys()][i],
    getItem:key=>storage.get(key)??null,
    setItem:(key,value)=>storage.set(key,value),
    removeItem:key=>storage.delete(key),
  }})
  t.after(()=>{
    if(descriptor) Object.defineProperty(globalThis,'localStorage',descriptor)
    else delete globalThis.localStorage
  })
  let drop=true
  t.mock.method(globalThis,'fetch',async(url,{method,body})=>{
    const result=await fixture.client()(method,url,body)
    calls.push({method,body:JSON.parse(body),result:result.body,stored:[...storage.values()]})
    if(drop) {drop=false;throw new Error('response lost')}
    return Response.json(result.body,{status:result.status})
  })
  return {...fixture,calls,storage,loseNext:()=>{drop=true},open:()=>createLibrary('profile')}
}

test('lost POST and DELETE replies still allow withdrawal after reopening without a second share',async t=>{
  const {calls,open,file,loseNext,request}=await transport(t)
  const lib=open()
  await assert.rejects(lib.share({ids:['0'],intent:'hello',messages:['private']},true),/待核实/)
  const [first]=calls
  assert.deepEqual(first.result,{added:1})
  const {token}=first.body
  assert.deepEqual(first.body,{consent:true,entries:[greeting],token})
  assert.equal(JSON.parse(first.stored[0]).token,token)
  assert.ok(!(await readFile(file,'utf8')).includes(token))
  const [pending]=lib.list()
  assert.equal(pending.pending,true)
  assert.ok(!JSON.stringify(pending).includes(token))
  assert.deepEqual(open().list(),[pending])
  assert.deepEqual((await request('GET',query())).body,{replies:[greeting.reply]})
  loseNext()
  await assert.rejects(open().withdraw(pending.id),/撤回结果未确认/)
  assert.deepEqual(calls[1].result,{deleted:1})
  assert.deepEqual(open().list(),[pending])
  assert.equal(await open().withdraw(pending.id),0)
  assert.deepEqual(open().list(),[])
  assert.deepEqual(calls.map(c=>c.method),['POST','DELETE','DELETE'])
  assert.deepEqual((await request('GET',query())).body,{replies:[]})
})

test('retry after a lost response confirms only original additions, even after another owner withdraws',async t=>{
  const {request,open,calls}=await transport(t)
  const other=post([greeting])
  await request('POST',endpoint,other)
  const selection={ids:['0','1'],intent:'hello',variants:{1:1},reply:'private'}
  await assert.rejects(open().share(selection,true),/待核实/)
  assert.deepEqual(calls[0].result,{added:1})
  const lib=open(),[pending]=lib.list()
  await assert.rejects(lib.share(pending.selection,false))
  assert.equal(calls.length,1)
  assert.deepEqual((await request('DELETE',endpoint,{token:other.token})).body,{deleted:1})
  assert.deepEqual(await lib.share(pending.selection,true),{added:1,saved:true})
  assert.deepEqual(calls[1].body,calls[0].body)
  assert.deepEqual((await request('GET',query())).body,{replies:[]})
  assert.deepEqual(open().list(),[{id:pending.id,at:pending.at,intent:'hello',added:1}])
  const changed={...calls[0].body,entries:[way]}
  assert.equal((await request('POST',endpoint,changed)).status,409)
  assert.equal(await open().withdraw(pending.id),1)
  assert.deepEqual(open().list(),[])
})

test('withdrawal before a delayed POST closes that batch, a new owner remains independent',async t=>{
  const {request,client}=await setup(t)
  const late=post([greeting])
  assert.equal((await request('DELETE',endpoint,{token:late.token})).status,404)
  assert.deepEqual((await client()('POST',endpoint,late)).body,{added:0})
  assert.deepEqual((await request('POST',endpoint,post([greeting]))).body,{added:1})
  assert.equal((await request('DELETE',endpoint,{token:late.token})).status,404)
  assert.deepEqual((await request('GET',query())).body,{replies:[greeting.reply]})
})

test('legacy receipt withdraws v1 rows after a new batch upgrades storage',async t=>{
  const {file,request,storage,open,loseNext}=await transport(t)
  const {token}=post([greeting])
  const digest=createHash('sha256').update(token).digest('base64url')
  await writeFile(file,JSON.stringify({version:1,entries:[{...greeting,digest}]}))
  storage.set('profile/legacy',JSON.stringify({token,added:1,intent:'hello',at:1}))
  assert.deepEqual((await request('POST',endpoint,post([greeting,way]))).body,{added:1})
  assert.deepEqual(open().list(),[{id:'legacy',added:1,intent:'hello',at:1}])
  loseNext()
  await assert.rejects(open().withdraw('legacy'),/撤回结果未确认/)
  assert.equal(await open().withdraw('legacy'),0)
  assert.deepEqual((await request('GET',query())).body,{replies:[]})
  assert.deepEqual((await request('GET',query('4','futian'))).body,{replies:[way.reply]})
})
