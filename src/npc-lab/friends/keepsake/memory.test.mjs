import test from 'node:test'
import assert from 'node:assert/strict'
import {createNotebook} from '../../contacts.js'
import {cardVersion,createEncounters,forget} from '../book.js'
import {createMemory} from './memory.js'
import {nearLandmark,greeting} from './places.js'

function environment(t){
  const data=new Map(),win=new EventTarget()
  const disk={get length(){return data.size},key:i=>[...data.keys()][i],
    getItem:key=>data.get(key)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
  const navigator={locks:{request:async(_,run)=>run()}}
  for(const [key,value] of Object.entries({localStorage:disk,window:win,navigator})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key])
  }
  const book=createNotebook('test:card')
  const street=createEncounters(book,()=>.074)
  const person=street.exchange(street.identify({id:'0',generation:1,look:'summit'})).person
  const id=person.id,card=cardVersion(book,id),key='test:memory'
  const memory=createMemory({book,key})
  t.after(memory.watch())
  return {book,id,card,key,path:key+'/'+id,data,win,disk,navigator,memory}
}

const valid=()=>true
test('只保留最后确认的本机地点，聊天记录与通讯录内容都保持不变',async t=>{
  const {id,card,memory,book,key,path,disk,data}=environment(t)
  const before=book.read(id)
  const station=await memory.remember(id,card,'view-station',valid)
  assert.equal(station.temporary,false)
  assert.strictEqual(memory.read(id),station)
  assert.match(greeting(station.place),/福田站附近/)
  assert.equal(data.size,2)
  assert.deepEqual(JSON.parse(disk.getItem(path)),{v:1,card,place:'view-station'})
  const latest=await memory.remember(id,card,'view-wongtee',valid)
  assert.equal(data.size,2)
  assert.ok(!disk.getItem(path).includes('station'))
  assert.equal(await memory.forget(id,station),false)
  assert.equal(createMemory({book,key}).read(id).place.label,'皇庭广场')
  assert.equal(createMemory({book,key:key+'2'}).read(id),null)
  assert.equal(await memory.forget(id,latest),true)
  assert.equal(memory.read(id),null)
  assert.strictEqual(before,book.read(id))
  assert.equal(data.size,1)
})
test('移除名片、重新交换同一编号后不能带回前一份回忆',async t=>{
  const {id,card,memory,book,path,data}=environment(t)
  await memory.remember(id,card,'view-hotel',valid)
  const old=data.get(path)
  assert.ok(forget(book,id))
  assert.equal(memory.read(id),null)
  assert.equal(data.size,0)
  assert.ok(book.claim(id,'ridge',book.read(id)))
  assert.notEqual(card,cardVersion(book,id))
  data.set(path,old)
  assert.equal(memory.read(id),null)
  assert.ok(!data.has(path))
  assert.equal(await memory.remember(id,card,'view-hotel',valid),null)
})
test('别的窗口刚刚删卡，即使 storage 事件未到也会清除旧条目并阻断过期保存',async t=>{
  const {id,card,memory,path,data}=environment(t)
  await memory.remember(id,card,'view-expo',valid)
  const other=createNotebook('test:card')
  assert.ok(forget(other,id))
  assert.equal(await memory.remember(id,card,'view-expo',valid),null)
  assert.equal(memory.read(id),null)
  assert.ok(!data.has(path))
})
test('窗口同步新位置、删除名片和清理启动前断开的陈旧条目',async t=>{
  const {id,book,card,key,path,memory,win,data}=environment(t)
  let changes=0
  const off=memory.subscribe(()=>changes++)
  const send=key=>win.dispatchEvent(Object.assign(new Event('storage'),{key}))
  const other=createNotebook('test:card')
  const shared=createMemory({book:other,key})
  await shared.remember(id,card,'view-expo',valid)
  send(path)
  assert.ok(changes>0)
  assert.equal(memory.read(id).place.id,'view-expo')
  assert.ok(forget(other,id))
  send('test:card/'+id)
  assert.equal(data.size,0)
  data.set(path,JSON.stringify({v:1,card,place:'view-hotel'}))
  data.set('test:neighbor/'+id,'untouched')
  const stop=createMemory({book,key}).watch()
  assert.ok(!data.has(path))
  assert.equal(data.get('test:neighbor/'+id),'untouched')
  stop();off()
})
test('被阻止写入、锁不可用时明确只在当前页面记住，删除后立即消失',async t=>{
  const {id,book,card,key,memory,disk,navigator,data}=environment(t)
  disk.setItem=()=>{throw Error('quota')}
  const initial=await memory.remember(id,card,'view-station',valid)
  assert.equal(initial.temporary,true)
  assert.strictEqual(memory.read(id),initial)
  assert.equal(createMemory({book,key}).read(id),null)
  navigator.locks=null
  const next=await memory.remember(id,card,'view-expo',valid)
  assert.equal(next.temporary,true)
  assert.strictEqual(memory.read(id),next)
  assert.equal(data.size,1)
  assert.ok(forget(book,id))
  assert.equal(memory.read(id),null)
  assert.equal(data.size,0)
})
test('拒绝未确认或任意文本，拒绝不属于游戏街坊的编号，地标回退不暴露坐标',async t=>{
  const {id,card,memory,data}=environment(t)
  for(const [who,where,confirm] of [[id,'view-station',()=>false],[id,'私密位置',valid],
    ['room-peer','view-station',valid],[id,'__proto__',valid],['1000000','view-station',valid]]){
    assert.equal(await memory.remember(who,card,where,confirm),null)
  }
  assert.equal(data.size,1)
  assert.deepEqual(nearLandmark(390.3,561.78),{id:'futian',label:'福田街头',pos:null})
})
