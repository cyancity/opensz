import test from 'node:test'
import assert from 'node:assert/strict'
import { saveKey } from '../life/profiles.js'
import { LOC_MAP } from '../locations.js'
import { assessOffense, DECAY_MS, isRestricted, mergeLaw, restoreLaw } from './law.js'

const start=1_800_000_000_000
const charge=(law,kind,at)=>assessOffense({law,money:200,day:1,minute:540},kind,{},at).law

test('同槽优先保留较长的有效限制，到期按真实事件递减，不把历史最大次数永久写回',()=>{
  let law=restoreLaw(null,start)
  for(let i=1;i<=4;i++)law=charge(law,'pedestrian',start+i)
  const longer=law
  const short=charge(charge(null,'pedestrian',start+10),'flee',start+11)
  assert.ok(isRestricted({law:short},start+15))
  assert.ok(longer.lockedUntil>short.lockedUntil)
  assert.deepEqual(mergeLaw(short,{law:longer},start+15),longer)
  assert.equal(mergeLaw(longer,{law:short},start+15),longer)
  const expired=mergeLaw(longer,{law:longer},longer.lockedUntil)
  assert.deepEqual([expired.lockedUntil,expired.reason,expired.count],[0,null,4])
  const later=start+DECAY_MS*2+50
  const newer=charge(null,'facility',later)
  assert.equal(mergeLaw(newer,{law:longer},later),newer)
  assert.deepEqual(mergeLaw(longer,{law:newer},later),newer)
  const after=mergeLaw(expired,{law:longer},later)
  assert.deepEqual([after.count,after.decayFrom],[2,start+4+2*DECAY_MS])
  assert.equal(mergeLaw(after,{law:longer},later),after)
  const first=charge(null,'red',start),second=charge(first,'pedestrian',start)
  assert.deepEqual(mergeLaw(first,{law:second},start),second)
})

function replace(t,key,value){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,writable:true,value})
  t.after(()=>{
    if(descriptor)Object.defineProperty(globalThis,key,descriptor)
    else delete globalThis[key]
  })
}

test('跨页正常购物、事件未送达前保存、旧事件重放与另一角色的限制互不覆盖',async t=>{
  let now=start
  t.mock.method(Date,'now',()=>now)
  const data=new Map(),read=()=>JSON.parse(data.get(saveKey))
  replace(t,'localStorage',{getItem:key=>data.get(key)??null,setItem:(k,v)=>data.set(k,v)})
  replace(t,'document',new EventTarget())
  const first=new EventTarget(),other=new EventTarget()
  replace(t,'window',first)
  const page=await import('../store.js')
  globalThis.window=other
  const shop=await import('../store.js?shopping')
  const delayed=await import('../store.js?background')
  const {recordOffense}=await import('./authority.js')
  const {navigate}=await import('../life/navigation.js')
  const send=(key,newValue)=>other.dispatchEvent(Object.assign(new Event('storage'),{key,newValue,storageArea:localStorage}))
  try{
    // 另一页的普通警告尚未送达，首次撞人仍应单独警告。
    const warning=charge(null,'red',now)
    shop.set({law:warning,money:200})
    const old=data.get(saveKey)
    now++
    recordOffense('pedestrian')
    assert.equal(page.getState().law.count,1)
    assert.equal(page.getState().law.ordinaryCount,1)
    assert.equal(page.getState().money,200)
    assert.ok(!isRestricted(page.getState()))
    now++
    recordOffense('pedestrian')
    assert.equal(page.getState().law.count,2)
    assert.equal(page.getState().money,150)
    now++
    recordOffense('pedestrian')
    const law=page.getState().law,encoded=data.get(saveKey)
    assert.deepEqual(law.history.map(h=>h.kind),['pedestrian','pedestrian','pedestrian','red'])
    assert.ok(isRestricted(page.getState()))
    const otherKey=saveKey+':another'
    data.set(otherKey,encoded)
    send(otherKey,encoded)
    assert.ok(!isRestricted(shop.getState()))
    // Neither event has reached this page. Saving must still notice the active restriction.
    delayed.saveNow()
    assert.deepEqual(delayed.getState().law,law)
    assert.deepEqual(read().law,law)
    assert.equal(read().money,150)
    assert.equal(read().spent,50)
    assert.equal(read().ledger[0].amount,-50)
    send(saveKey,encoded)
    assert.deepEqual(shop.getState().law,law)
    const store=LOC_MAP.shop_store
    assert.ok(shop.buy(store.id,store.goods[0]))
    assert.equal(read().money,150-store.goods[0].price)
    assert.deepEqual(read().law,law)
    send(saveKey,old)
    assert.deepEqual(shop.getState().law,law)
    assert.equal(shop.getState().money,150-store.goods[0].price)
    assert.equal(shop.getState().ledger[1].amount,-50)
    // Simulate an old document winning the write race after both read.
    data.set(saveKey,old)
    send(saveKey,old)
    assert.equal(read().money,150-store.goods[0].price)
    assert.deepEqual(read().law,law)
    assert.equal(data.get(otherKey),encoded)
    const [x,z]=page.sz.pos,target={name:'附近',pos:[x+1,z]}
    const pin={kind:'pin',name:'原标记',pos:[x,z]}
    page.set({panel:'metro',pin})
    assert.ok(isRestricted(page.getState()))
    navigate(target)
    assert.equal(page.getState().route?.target,target)
    assert.equal(page.getState().panel,null)
    assert.ok(isRestricted(page.getState()))
    page.set({route:null})
    first.dispatchEvent(new Event('pagehide'))
    now=law.lockedUntil-1
    const reopened=await import('../store.js?reopened')
    assert.ok(isRestricted(reopened.getState()))
    assert.equal(reopened.getState().law.lockedUntil,law.lockedUntil)
    assert.equal(reopened.getState().money,150-store.goods[0].price)
    now=law.lockedUntil
    assert.ok(!isRestricted(reopened.getState()))
    first.dispatchEvent(new Event('pageshow'))
    assert.ok(!isRestricted(page.getState()))
    navigate(target)
    assert.equal(page.getState().route?.target,target)
    page.saveNow()
    assert.equal(read().law.lockedUntil,0)
    assert.equal(read().law.reason,null)
    assert.equal(read().law.count,3)
    assert.equal(read().law.ordinaryCount,1)
  }finally{
    page.saveNow()
    shop.saveNow()
    delayed.saveNow()
  }
})
