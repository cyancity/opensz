import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceContact,damageFor,hitPlayer,jump,motion,resetMotion} from './contact.js'
import {getState,set,buy} from './store.js'
import {drive} from '../drive/store.js'
const crash={vx:20,vz:0,speed:20}
test('driving suspension preserves on-foot jumps and ordinary pedestrian physics',()=>{
  const {hp,law}=getState()
  resetMotion()
  const grace=motion.invulnerable
  motion.invulnerable=0
  try{
    set({hp:100,law:{...law,count:3,reason:'pedestrian',lockedUntil:Date.now()+300000}})
    jump(1,2)
    assert.equal(motion.queued,true)
    assert.equal(hitPlayer(crash),true)
    assert.equal(getState().hp,75)
    assert.equal(motion.air,true)
    assert.ok(motion.stun>0)
  }finally{resetMotion();motion.invulnerable=grace;set({hp,law})}
})
test('满血至少能承受四次独立重撞，同一撞击不会叠加扣血',()=>{
  set({hp:100})
  for(const hp of [75,50,25,0]){
    assert.equal(hitPlayer(crash),true)
    assert.equal(hitPlayer(crash),false)
    assert.equal(getState().hp,hp)
    assert.equal(motion.respawn>0,hp===0)
    advanceContact(2)
  }
  advanceContact(3)
  assert.equal(getState().hp,100)
  assert.equal(damageFor(Infinity),0)
  assert.equal(damageFor(200),25)
  assert.equal(damageFor(.6),0)
})
test('擦碰按接近速度扣血，车内仅车损',()=>{
  resetMotion()
  motion.invulnerable=0
  set({hp:100})
  hitPlayer({...crash,closing:3})
  const hp=getState().hp
  assert.ok(hp>75&&hp<100)
  drive.vehicle={condition:100}
  drive.mode='drive'
  try{
    hitPlayer({...crash,driving:true})
    assert.ok(drive.vehicle.condition<100)
    assert.equal(getState().hp,hp)
  }finally{drive.vehicle=null;drive.mode='walk'}
})
test('餐厅和便利店回血不超上限，钱不够不回血，满饱食也能恢复',()=>{
  set({hp:60,satiety:100,money:50})
  assert.ok(buy('shop_rest',{id:'lunch'}))
  assert.equal(getState().hp,84)
  assert.match(getState().toast.text,/生命 \+24/)
  assert.ok(buy('shop_store',{id:'fantuan'}))
  assert.equal(getState().hp,97)
  assert.ok(buy('shop_store',{id:'meal'}))
  assert.equal(getState().hp,100)
  assert.match(getState().toast.text,/生命 \+3$/)
  set({hp:40})
  assert.equal(buy('shop_rest',{id:'lunch'}),false)
  assert.equal(getState().hp,40)
})
