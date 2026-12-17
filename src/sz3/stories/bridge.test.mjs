import test from 'node:test'
import assert from 'node:assert/strict'
import {createShelf} from './shelf.js'
import {createNotebook} from './soundwalk/notebook.js'
import {subscribe,snapshot,trackShelf,connectPeers,getPeers} from './bridge.js'

function source(item){
  const listeners=new Set()
  return {
    current:()=>item,
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
    emit(next){item=next;for(const fn of listeners)fn()},
    listeners,
  }
}

function observe(t){
  const seen=[]
  const off=subscribe(()=>seen.push(snapshot()?.id??null))
  t.after(off)
  return {seen,off}
}

test('跟踪已有任务，街头提示和场景可独立退订，最后解绑清空快照',t=>{
  const store=createNotebook({key:'test',storage:()=>({getItem:()=>null,setItem(){}})})
  const item={id:'soundwalk',store}
  store.start()
  const shelf=createShelf([item])
  t.after(()=>shelf.dispose())
  const hint=observe(t),scene=observe(t)
  assert.equal(snapshot(),null)
  const off=trackShelf(shelf)
  t.after(off)
  assert.equal(snapshot(),item)
  hint.off()
  store.pause()
  store.start()
  off()
  off()
  assert.equal(snapshot(),null)
  assert.equal(store.getState().active,true)
  store.pause()
  store.start()
  assert.deepEqual(hint.seen,['soundwalk'])
  assert.deepEqual(scene.seen,['soundwalk',null,'soundwalk',null])
})

test('首次通知内同步暂停也能读到最新快照',t=>{
  const shelf=source({id:'a'})
  const {seen}=observe(t)
  t.after(subscribe(()=>{if(snapshot())shelf.emit(null)}))
  const scene=observe(t)
  t.after(trackShelf(shelf))
  assert.equal(snapshot(),null)
  assert.deepEqual(seen,['a',null])
  assert.deepEqual(scene.seen,[null])
})

test('旧入口的更新和迟到的清理不能覆盖新入口',t=>{
  const a=source({id:'a'}),b=source({id:'b'})
  const {seen}=observe(t)
  const offA=trackShelf(a)
  t.after(offA)
  const offB=trackShelf(b)
  t.after(offB)
  a.emit(null)
  assert.equal(snapshot(),b.current())
  offA()
  offA()
  assert.equal(a.listeners.size,0)
  b.emit(b.current())
  assert.deepEqual(seen,['a','b'])
  offB()
  assert.equal(b.listeners.size,0)
  assert.deepEqual(seen,['a','b',null])
})

test('最新入口退出时重新读取仍在的书架，已退出的入口不能再更新',t=>{
  const a=source({id:'a'}),b=source(null)
  const {seen}=observe(t)
  t.after(trackShelf(a))
  const offB=trackShelf(b)
  t.after(offB)
  assert.equal(snapshot(),null)
  a.emit({id:'c'})
  assert.equal(snapshot(),null)
  offB()
  b.emit({id:'b'})
  assert.equal(snapshot(),a.current())
  assert.deepEqual(seen,['a',null,'c'])
})

test('同一书架重复接入，任一入口先退出都不重复通知或提前解绑',t=>{
  const shelf=source(null)
  const {seen}=observe(t)
  for(const newestFirst of [false,true]){
    const first=trackShelf(shelf),second=trackShelf(shelf)
    t.after(first)
    t.after(second)
    shelf.emit({id:'a'})
    const [leave,last]=newestFirst?[second,first]:[first,second]
    leave()
    shelf.emit({id:'b'})
    last()
    assert.equal(shelf.listeners.size,0)
    assert.equal(snapshot(),null)
  }
  // Detaching leaves b running. The next attachment must restore it once.
  assert.deepEqual(seen,['a','b',null,'b','a','b',null])
})

test('同伴读取按接入实例解绑，复用同一个函数也不会误删新连接',t=>{
  const {seen}=observe(t)
  let rows=[{id:'one'}]
  const read=()=>rows
  assert.deepEqual(getPeers(),[])
  const first=connectPeers(read)
  t.after(first)
  const second=connectPeers(read)
  t.after(second)
  first()
  assert.equal(getPeers(),rows)
  rows=[{id:'two'}]
  first()
  assert.equal(getPeers(),rows)
  second()
  assert.deepEqual(getPeers(),[])
  assert.deepEqual(seen,[])
})

test('同伴新入口退出后可读到仍在线的旧入口',t=>{
  const a=[{id:'a'}],b=[{id:'b'}]
  const leave=connectPeers(()=>a)
  t.after(leave)
  const next=connectPeers(()=>b)
  t.after(next)
  assert.equal(getPeers(),b)
  next()
  assert.equal(getPeers(),a)
  leave()
  assert.deepEqual(getPeers(),[])
})

test('旧清理函数不能取消同一回调的新订阅',t=>{
  const seen=[]
  const update=()=>seen.push(snapshot())
  const remove=subscribe(update)
  remove()
  t.after(subscribe(update))
  remove()
  const item={id:'flower'}
  t.after(trackShelf(source(item)))
  assert.deepEqual(seen,[item])
})
