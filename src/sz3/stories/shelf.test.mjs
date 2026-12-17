import test from 'node:test'
import assert from 'node:assert/strict'
import {createShelf} from './shelf.js'
import {createNotebook} from './soundwalk/notebook.js'
import {createJournal} from './flower/journal.js'

function library(){
  const records=new Map(),writes=[]
  const storage=()=>({
    getItem:key=>records.get(key)??null,
    setItem(key,value){writes.push(key);records.set(key,value)},
  })
  function open(){
    const sound=createNotebook({key:'sound',storage,here:()=>true})
    const flower=createJournal({key:'flower',storage,here:()=>true})
    const items=[{id:'soundwalk',store:sound},{id:'flower',store:flower}]
    return {sound,flower,items,shelf:createShelf(items)}
  }
  return {open,writes}
}

test('切换只暂停上一项，重复开始、编辑和查看封面不重复通知',t=>{
  const {sound,flower,shelf,items}=library().open()
  t.after(()=>shelf.dispose())
  const seen=[]
  shelf.subscribe(()=>{
    const active=items.filter(item=>item.store.getState().active)
    assert.deepEqual(active,shelf.current()?[shelf.current()]:[])
    seen.push(shelf.current()?.id??null)
  })
  assert.equal(sound.start(),true)
  assert.equal(sound.start(),false)
  assert.equal(sound.edit('street',1),true)
  const take=sound.getState().draft
  assert.equal(shelf.get('flower'),items[1])
  assert.equal(shelf.get('missing'),undefined)
  assert.equal(shelf.current(),items[0])
  assert.equal(flower.start(),true)
  assert.equal(sound.pause(),false)
  assert.equal(sound.getState().draft,take)
  const bouquet=flower.getState().draft
  assert.equal(sound.start(),true)
  assert.equal(sound.getState().draft,take)
  assert.equal(flower.getState().draft,bouquet)
  assert.equal(flower.erase('draft',bouquet),true)
  assert.equal(shelf.current(),items[0])
  assert.equal(sound.erase('draft',take),true)
  assert.equal(shelf.current(),null)
  assert.deepEqual(seen,['soundwalk','flower','soundwalk',null])
})

test('重新读档保留两份进度，显式继续前没有当前任务，也不改写存档',t=>{
  const {open,writes}=library()
  const first=open()
  first.sound.start()
  first.sound.edit('street',1)
  first.sound.advance(first.sound.getState().draft)
  first.flower.start()
  first.flower.act(first.flower.getState().draft,'fold','r')
  const take=first.sound.getState().draft,bouquet=first.flower.getState().draft
  assert.equal(take.stage,'shelter')
  assert.equal(bouquet.crease,'r')
  first.shelf.dispose()
  writes.length=0

  const {shelf,sound,flower}=open()
  t.after(()=>shelf.dispose())
  assert.equal(shelf.current(),null)
  assert.deepEqual(shelf.get('soundwalk').store.getState().draft,take)
  assert.deepEqual(shelf.get('flower').store.getState().draft,bouquet)
  assert.equal(sound.start(),true)
  assert.deepEqual(sound.getState().draft,take)
  assert.equal(flower.start(),true)
  assert.equal(sound.getState().active,false)
  assert.equal(shelf.current().store,flower)
  assert.deepEqual(flower.getState().draft,bouquet)
  assert.deepEqual(writes,[])
})

function entry(id,active=false){
  const listeners=new Set()
  function set(value){
    active=value
    for(const fn of listeners)fn()
  }
  const store={
    getState:()=>({active}),
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
    pause:()=>set(false),
  }
  return {id,store,set,listeners}
}

test('接管已激活的入口时按目录顺序保留最后一项，重复信号不切换',t=>{
  const a=entry('a',true),b=entry('b',true),c=entry('c')
  const shelf=createShelf([a,b,c])
  t.after(()=>shelf.dispose())
  assert.equal(a.store.getState().active,false)
  assert.equal(shelf.current(),b)
  const seen=[]
  shelf.subscribe(()=>seen.push(shelf.current()))
  b.set(true)
  a.set(false)
  c.set(true)
  c.set(true)
  assert.deepEqual(seen,[c])
})

test('暂停旧任务时若另一入口同步激活，只通知最终任务一次',t=>{
  const a=entry('a',true),b=entry('b'),c=entry('c')
  const shelf=createShelf([a,b,c])
  t.after(()=>shelf.dispose())
  const seen=[]
  shelf.subscribe(()=>seen.push(shelf.current()?.id))
  const off=a.store.subscribe(()=>c.set(true))
  b.set(true)
  off()
  assert.equal(shelf.current(),c)
  assert.equal(b.store.getState().active,false)
  assert.deepEqual(seen,['c'])
})

test('重复编号在订阅前拒绝，取消监听和释放书架互不影响任务本身',()=>{
  const a=entry('a'),b=entry('b')
  assert.throws(()=>createShelf([a,entry('a')]),/重复/)
  assert.equal(a.listeners.size,0)
  const shelf=createShelf([a,b])
  let calls=0
  const off=shelf.subscribe(()=>calls++)
  a.set(true)
  off()
  off()
  b.set(true)
  assert.equal(calls,1)
  assert.equal(shelf.current(),b)
  shelf.dispose()
  shelf.dispose()
  assert.equal(a.listeners.size+b.listeners.size,0)
  assert.equal(b.store.getState().active,true)
  a.set(true)
  assert.equal(b.store.getState().active,true)
})

test('回调重新订阅后旧清理失效，通知中切换任务不会重复刷新后续监听者',t=>{
  const a=entry('a'),b=entry('b')
  const shelf=createShelf([a,b])
  t.after(()=>shelf.dispose())
  const seen=[]
  const update=()=>seen.push(shelf.current()?.id)
  const old=shelf.subscribe(update)
  old()
  shelf.subscribe(()=>{if(shelf.current()===a)b.set(true)})
  shelf.subscribe(update)
  old()
  a.set(true)
  assert.deepEqual(seen,['b'])
})
