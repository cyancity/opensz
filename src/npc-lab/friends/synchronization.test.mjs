import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createNotebook,replyTo} from '../contacts.js'
import {cardVersion,createEncounters,forget,hasCard,roster} from './book.js'

const scope='test:player', prefix=scope+'/'
const walker={id:1,generation:1,look:'summit'}
const second={id:2,generation:1,look:'ridge'}
const secret={memory:'上次留的回忆',messages:[{role:'user',content:'旧聊天'}]}

function environment(t) {
  const data=new Map()
  const storage={
    get length(){return data.size},
    key:i=>[...data.keys()][i],
    getItem:key=>data.get(key)??null,
    setItem:(key,value)=>data.set(key,value),
    removeItem:key=>data.delete(key),
  }
  const win=new EventTarget()
  const locks=[],queues=new Map()
  const navigator={locks:{request(name,run){
    locks.push(name)
    const result=(queues.get(name)??Promise.resolve()).then(run)
    queues.set(name,result.catch(()=>{}))
    return result
  }}}
  for(const [key,value] of Object.entries({localStorage:storage,window:win,navigator})){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key])
  }
  const emit=(key,storageArea=storage)=>win.dispatchEvent(Object.assign(new Event('storage'),{key,storageArea}))
  return {data,storage,emit,locks,navigator}
}

function page(person=walker) {
  const book=createNotebook(scope)
  const street=createEncounters(book,()=>0)
  const guest=street.identify(person)
  return {book,street,guest,id:guest.id}
}

test('跨页移除后，尚未收到 storage 的旧快照也不能邀请、改备注或恢复旧内容',t=>{
  const {data}=environment(t)
  const a=page()
  const {book,id}=a
  const card=a.street.exchange(a.guest).person
  book.update(id,secret)
  const b=createNotebook(scope)
  const snapshot=b.read(id)
  assert.equal(snapshot.friend,true)
  assert.equal(forget(book,id),true)
  assert.equal(b.update(id,{relation:'老友'}),null)
  assert.equal(hasCard(b,id),false)
  assert.equal(b.update(id,secret,snapshot),null)
  assert.deepEqual(b.read(id).messages,[])
  assert.equal(b.read(id).memory,'')
  assert.ok(!roster(b).some(p=>p.id===id))
  assert.equal(data.size,0)
  assert.equal(a.street.current(card),false)
  assert.notEqual(a.street.identify(walker).id,id)
})

test('发送前再查旧快照，删除和改回忆都阻止已捕获的上下文离开本机',async t=>{
  environment(t)
  const {book,id,street,guest}=page()
  street.exchange(guest)
  book.update(id,secret)
  const b=createNotebook(scope)
  let calls=0
  for(const edit of [()=>book.update(id,{memory:''}),()=>forget(book,id)]){
    const snapshot=b.read(id)
    edit()
    const controller=new AbortController()
    const answer=await replyTo(b,id,snapshot,controller,()=>{calls++;return '不应调用'})
    assert.equal(answer,null)
    assert.equal(controller.signal.aborted,true)
  }
  assert.equal(calls,0)
})

test('外页移除会取消待处理请求，忽略迟到回复与注销后的通知',async t=>{
  const {emit,data}=environment(t)
  const {book,id,street,guest}=page()
  street.exchange(guest)
  book.update(id,secret)
  const b=createNotebook(scope)
  const messages=[]
  const off=b.subscribe((key,external)=>messages.push([key,external]))
  const controller=new AbortController()
  const pending=Promise.withResolvers()
  const result=replyTo(b,id,b.read(id),controller,context=>{
    assert.deepEqual(Object.keys(context).sort(),['memory','messages','relation'])
    return pending.promise
  })
  emit('test:other/'+id)
  emit(prefix+id,{})
  emit(prefix+'malformed')
  assert.deepEqual(messages,[])
  emit(prefix+'2')
  assert.equal(controller.signal.aborted,false)
  forget(book,id)
  emit(prefix+id)
  assert.equal(controller.signal.aborted,true)
  pending.resolve('迟到的回复')
  assert.equal(await result,null)
  off()
  emit(null)
  assert.deepEqual(messages,[['2',true],[id,true]])
  assert.equal(data.size,0)
})

test('无 storage 事件时，回复完成和写入前各复核一次，清空所有本机数据也会撤销请求',async t=>{
  const {data,emit}=environment(t)
  const {book,id,street,guest}=page()
  street.exchange(guest)
  const b=createNotebook(scope)
  const snapshot=b.read(id)
  const late=replyTo(b,id,snapshot,new AbortController(),()=>Promise.resolve('已收到'))
  book.update(id,{memory:'另一页新写的回忆'})
  assert.equal(await late,null)
  const current=b.read(id)
  const answer=await replyTo(b,id,current,new AbortController(),()=>Promise.resolve('新回复'))
  assert.equal(answer,'新回复')
  const controller=new AbortController()
  const pending=replyTo(b,id,current,controller,()=>Promise.resolve('不应使用'))
  data.clear()
  emit(null)
  assert.equal(await pending,null)
  assert.equal(controller.signal.aborted,true)
  assert.equal(await b.exclusive(()=>b.update(id,secret,current)),null)
  assert.equal(data.size,0)
})

test('两页同一候选编号必须串行，重号时展示新名片且等待第二次明确确认',async t=>{
  const {data,locks}=environment(t)
  const a=page(), b=page(second)
  assert.equal(a.id,b.id)
  assert.equal(data.size,0)
  const [one,two]=await Promise.all([a.street.confirm(a.guest),b.street.confirm(b.guest)])
  assert.deepEqual(locks,[prefix,prefix])
  assert.equal(one.saved,true)
  assert.equal(two.reconfirm,true)
  assert.equal(two.saved,false)
  assert.equal(two.person.friend,false)
  assert.notEqual(two.person.id,one.person.id)
  assert.notEqual(two.person.name,one.person.name)
  assert.equal(two.person.look,second.look)
  assert.equal(data.size,1)
  assert.equal(b.street.identify(second),two.person)
  a.book.update(a.id,secret)
  assert.equal((await b.street.confirm(b.guest)).cancelled,true)
  assert.equal((await b.street.confirm({...two.person})).cancelled,true)
  assert.equal((await b.street.confirm(two.person,()=>false)).cancelled,true)
  assert.equal(data.size,1)
  const other=await b.street.confirm(two.person)
  assert.equal(other.saved,true)
  assert.equal(data.size,2)
  assert.equal(a.book.read(a.id).memory,secret.memory)
  assert.equal(a.book.read(other.person.id).memory,'')
  assert.deepEqual(b.book.read(other.person.id).messages,[])
  assert.equal(b.book.read(a.id).look,walker.look)
})

test('已删除的旧卡不能控制同编号的新卡，换卡代号仅随交换更新',t=>{
  environment(t)
  const a=page()
  const p=a.street.exchange(a.guest).person
  const version=cardVersion(a.book,a.id)
  assert.match(version,/^[a-f0-9]{32}$/)
  a.book.update(a.id,{...secret,relation:'老友'})
  assert.equal(cardVersion(a.book,a.id),version)
  const old=a.book.read(a.id)
  const stale=createNotebook(scope)
  assert.equal(hasCard(stale,a.id),true)
  const b=createNotebook(scope)
  forget(b,a.id)
  const c=page(second)
  assert.equal(c.id,a.id)
  c.street.exchange(c.guest)
  assert.notEqual(cardVersion(c.book,c.id),version)
  assert.equal(a.street.current(p),false)
  assert.equal(forget(stale,a.id),null)
  assert.equal(forget(a.book,a.id,old),null)
  assert.equal(a.book.update(a.id,secret,old),null)
  assert.equal(c.book.read(c.id).memory,'')
  assert.equal(c.book.read(c.id).friend,true)
  assert.equal(a.street.identify(walker).friend,false)
})

test('他人记录、缓存空数据和已换代的槽位都不能被合并或用来直接换卡',t=>{
  const {data}=environment(t)
  const a=page()
  data.set(prefix+a.id,'{}')
  assert.equal(a.street.exchange(a.guest).reconfirm,true)
  const b=page(second)
  assert.notEqual(b.id,a.id)
  const next=b.street.identify({...second,generation:2})
  assert.equal(b.street.exchange(b.guest).cancelled,true)
  const c=createNotebook(scope)
  c.update(next.id,secret)
  const assigned=b.street.exchange(next)
  assert.equal(assigned.reconfirm,true)
  assert.notEqual(assigned.person.id,next.id)
  assert.equal(c.read(next.id).memory,secret.memory)
  assert.equal(c.read(next.id).friend,false)
})

test('兼容严格的旧七位换卡，普通历史和可编辑备注没有邀约权限',t=>{
  const {data}=environment(t)
  const book=createNotebook(scope)
  const old={friend:true,look:'summit',relation:'老友',...secret}
  data.set(prefix+'1234567',JSON.stringify(old))
  const version=cardVersion(book,'1234567')
  assert.ok(version)
  assert.equal(book.read('1234567').memory,secret.memory)
  book.update('1234567',{relation:'熟人'})
  assert.equal(cardVersion(createNotebook(scope),'1234567'),version)
  for(const [id,patch] of [['2',{}],['42',{}],['1000001',{look:'unknown'}],
    ['1000002',{card:'bad'}],['1000003',{friend:false}],['1000004',{extra:'ignored'}]]){
    data.set(prefix+id,JSON.stringify({...old,...patch}))
    assert.equal(hasCard(book,id),false)
    assert.equal(book.read(id).memory,secret.memory)
  }
  book.update('1000005',{friend:true,card:'0'.repeat(32),look:'summit',relation:'朋友'})
  assert.equal(hasCard(book,'1000005'),false)
})

test('禁用本机存储或没有跨页锁时仍能在本页交换、聊天、移除并通知监听者',async t=>{
  const {data,storage,navigator}=environment(t)
  for(const mode of ['no-lock','blocked']){
    if(mode==='no-lock')navigator.locks=null
    else{
      navigator.locks={request:async(_name,fn)=>fn()}
      t.mock.method(storage,'getItem',()=>{throw Error('blocked')})
    }
    const {book,id,street,guest}=page()
    const log=[]
    const off=book.subscribe((key,external)=>log.push([key,external]))
    const p=await street.confirm(guest)
    assert.equal(p.saved,false)
    assert.equal(hasCard(book,id),true)
    assert.equal(hasCard(createNotebook(scope),id),false)
    const current=book.read(id)
    assert.equal(await book.exclusive(localOnly=>book.update(id,secret,current,localOnly)),false)
    assert.equal(book.read(id).memory,secret.memory)
    await book.exclusive(localOnly=>forget(book,id,book.read(id),localOnly))
    assert.equal(hasCard(book,id),false)
    assert.equal(data.size,0)
    assert.deepEqual(log,[[id,false],[id,false],[id,false]])
    off()
  }
})
