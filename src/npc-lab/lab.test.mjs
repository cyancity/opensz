import test from 'node:test'
import assert from 'node:assert/strict'

const calls = [], store = new Map()
const original = {fetch:globalThis.fetch,storage:Object.getOwnPropertyDescriptor(globalThis,'localStorage')}
const storage = {
  get length(){return store.size},
  key:i=>[...store.keys()][i],
  getItem:key=>store.get(key) ?? null,
  setItem:(key,value)=>store.set(key,value),
  removeItem:key=>store.delete(key),
}
let reply
globalThis.fetch = async (path,init) => {
  calls.push({path,init})
  return reply()
}
Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true})
test.after(() => {
  globalThis.fetch = original.fetch
  if (original.storage) Object.defineProperty(globalThis,'localStorage',original.storage)
  else delete globalThis.localStorage
})
const {contacts,createNotebook,regulars} = await import('./contacts.js')
// Simulate the service-enabled build in this worker, using the fetch stub above.
globalThis.__OPENSZ_SERVICES__ = true
const {createLibrary,preview,readPublic,topics} = await import('./library.js')
delete globalThis.__OPENSZ_SERVICES__
const {citizen,publicIntents,publicAnswers,localReply} = await import('./identity.js')
const onLoad = calls.length
const selection = {ids:['2','3'],intent:'metro',variants:{2:1},memory:'secret',reply:'secret',key:'secret'}
test.beforeEach(() => {
  calls.length = 0
  store.clear()
  reply = () => Response.json({added:2})
})

test('nearby NPCs retain identity across movement, sorting, duplicates and malformed observations', () => {
  assert.equal(onLoad,0)
  const list = contacts([{id:'34',distance:8},null,{id:'2',distance:3},{id:'34',distance:1},
    {id:'__proto__',distance:1},{id:'3',distance:-1},{id:'4',distance:NaN}],['90','2'])
  assert.equal(list.length,10)
  assert.deepEqual(list[0],{...citizen('34'),distance:1})
  assert.equal(list[1].id,'2')
  assert.equal(list.find(x=>x.id==='3').distance,undefined)
  assert.equal(contacts(undefined)[0].name,citizen('0').name)
  assert.ok(localReply(list[0],'你好'))
  assert.equal(calls.length,0)
})

test('local notes retain only bounded plaintext dialogue, support deletion, and isolate profiles', () => {
  const book = createNotebook('notes:alice')
  const messages = Array.from({length:61},(_,i) => ({role:'user',content:String(i),key:'secret'}))
  assert.equal(book.update('32',{messages,memory:'花店',relation:'老友',distance:7,key:'secret'}),true)
  assert.ok(!JSON.stringify([...store]).includes('secret'))
  const reopened = createNotebook('notes:alice')
  assert.deepEqual(reopened.ids(),['32'])
  assert.deepEqual(createNotebook('notes:bob').ids(),[])
  assert.deepEqual(createNotebook('notes').ids(),[])
  assert.equal(reopened.read('32').messages.length,48)
  assert.deepEqual(reopened.read('32').messages[0],{role:'user',content:'13'})
  reopened.update('32',{memory:''})
  assert.equal(reopened.read('32').messages.length,48)
  reopened.update('32',{messages:[],relation:'初识'})
  assert.equal(store.size,0)
  assert.equal(calls.length,0)
})

test('all public topics and NPC selections preview only authored templates and require explicit consent', async () => {
  assert.deepEqual(Object.keys(topics),publicIntents)
  const lib = createLibrary('batches')
  for (const intent of publicIntents) {
    const rows = preview({intent,ids:regulars})
    assert.equal(rows.length,8)
    for (const row of rows) assert.ok(publicAnswers(citizen(row.id),intent).includes(row.reply))
  }
  for (const consent of [undefined,false,1,'true']) await assert.rejects(lib.share(selection,consent))
  for (const patch of [{ids:['22']},{ids:[]},{intent:'secret'},{variants:{2:'secret'}}]) {
    await assert.rejects(lib.share({...selection,...patch},true))
  }
  await assert.rejects(readPublic('1','unknown'))
  assert.equal(calls.length,0)
})

test('sharing and withdrawal send disjoint payloads and receipts never enter the public UI', async () => {
  const lib = createLibrary('batches:alice')
  assert.equal(lib.enabled,true)
  assert.deepEqual(await lib.share(selection,true),{added:2,saved:true})
  const [{path,init}] = calls
  assert.equal(path,'/npc-library')
  assert.equal(init.method,'POST')
  assert.equal(init.credentials,'omit')
  assert.equal(init.mode,'same-origin')
  assert.equal(init.redirect,'error')
  assert.equal(init.referrerPolicy,'no-referrer')
  assert.deepEqual(init.headers,{'Content-Type':'application/json'})
  const {token} = JSON.parse(init.body)
  assert.match(token,/^[A-Za-z0-9_-]{43}$/)
  assert.deepEqual(JSON.parse(init.body),{consent:true,entries:preview(selection),token})
  assert.ok(!JSON.stringify(calls).includes('secret'))
  const reopened = createLibrary('batches:alice')
  const [receipt] = reopened.list()
  assert.ok(!JSON.stringify(receipt).includes(token))
  await assert.rejects(createLibrary('batches:bob').withdraw(receipt.id))
  assert.equal(calls.length,1)
  reply = () => Response.json({deleted:2})
  assert.equal(await reopened.withdraw(receipt.id),2)
  assert.equal(calls[1].init.method,'DELETE')
  assert.deepEqual(JSON.parse(calls[1].init.body),{token})
  assert.deepEqual(createLibrary('batches:alice').list(),[])
  assert.equal(store.size,0)
})

test('failed withdrawal keeps receipt, missing batch forgets it, duplicate submission leaves none', async () => {
  const lib = createLibrary('batches')
  reply = () => Response.json({added:0})
  await lib.share(selection,true)
  assert.equal(store.size,0)
  reply = () => Response.json({added:1})
  await lib.share(selection,true)
  const [{id}] = lib.list()
  reply = () => new Response('<html>',{status:404})
  await assert.rejects(lib.withdraw(id))
  assert.equal(lib.list().length,1)
  reply = () => Response.json({error:'batch_not_found'},{status:404})
  assert.equal(await lib.withdraw(id),0)
  assert.equal(store.size,0)
})

test('blocked browser storage refuses sharing before send, local dialogue still works in memory', async t => {
  t.mock.method(storage,'setItem',()=>{throw new Error('quota')})
  const book = createNotebook('notes')
  assert.equal(book.update('4',{memory:'flowers'}),false)
  assert.equal(book.read('4').memory,'flowers')
  await assert.rejects(createLibrary('batches').share(selection,true),/未发送/)
  assert.equal(calls.length,0)
})

test('manual reading requests only public identifiers and discards untrusted server text', async () => {
  const [row] = preview(selection)
  reply = () => Response.json({replies:['untrusted',row.reply,'<script>']})
  assert.deepEqual(await readPublic(row.id,row.intent),[row.reply])
  const [{path,init}] = calls
  assert.equal(path,'/npc-library?id=2&intent=metro')
  assert.equal(init.method,'GET')
  assert.equal(init.body,undefined)
})

test('sharing requires an exact durable token before POST and survives failure to save the confirmation', async t => {
  const set = storage.setItem
  const write = t.mock.method(storage,'setItem',(key,value) => set(key,value.replace(/"token":"./,'"token":"!')))
  const lib = createLibrary('batches')
  await assert.rejects(lib.share(selection,true),/未发送/)
  assert.equal(calls.length,0)
  store.clear()
  write.mock.mockImplementation((key,value) => {
    if (store.has(key)) throw new Error('quota')
    set(key,value)
  })
  let before
  reply = () => {
    before = JSON.parse([...store.values()][0])
    return Response.json({added:1})
  }
  assert.deepEqual(await lib.share(selection,true),{added:1,saved:true})
  assert.equal(before.pending,true)
  assert.equal(before.token,JSON.parse(calls[0].init.body).token)
  assert.ok(!JSON.stringify(before).includes('secret'))
  const reopened = createLibrary('batches')
  const [pending] = reopened.list()
  assert.equal(pending.pending,true)
  reply = () => Response.json({deleted:1})
  assert.equal(await reopened.withdraw(pending.id),1)
  assert.deepEqual(JSON.parse(calls[1].init.body),{token:before.token})
})

test('unconfirmed batches require fresh consent, reject ambiguous receipts and cannot be retried after withdrawal',async () => {
  const lib = createLibrary('batches')
  reply = () => Response.json({added:0,unexpected:true})
  await assert.rejects(lib.share(selection,true),/待核实/)
  const [batch] = lib.list()
  assert.equal(batch.pending,true)
  await assert.rejects(lib.share(batch.selection,false,batch.id))
  await assert.rejects(lib.share({...batch.selection,ids:['2']},true,batch.id),/未发送/)
  assert.equal(calls.length,1)
  reply = () => Response.json({added:3})
  await assert.rejects(lib.share(batch.selection,true,batch.id),/待核实/)
  assert.equal(calls[0].init.body,calls[1].init.body)
  assert.deepEqual(lib.list(),[batch])
  const other = createLibrary('batches')
  reply = () => Response.json({error:'batch_not_found',extra:true},{status:404})
  await assert.rejects(other.withdraw(batch.id),/撤回结果未确认/)
  assert.deepEqual(other.list(),[batch])
  reply = () => Response.json({deleted:1})
  await other.withdraw(batch.id)
  await assert.rejects(lib.share(batch.selection,true,batch.id),/未发送/)
  assert.equal(calls.length,4)
  assert.deepEqual(lib.list(),[])
})
