import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHands,focusGesture,pocket,product} from './state.js'
import {getState,sz,set} from '../store.js'
import {LOC_MAP,nearestLocation} from '../locations.js'
import {catalogue,checkout} from './checkout.js'
import {stopById} from '../life/contracts.js'

const cafe='cafe',fast='shop_mcdonalds',tea='shop_milktea'
const cup=catalogue(LOC_MAP[tea])[0]
const meal=catalogue(LOC_MAP[fast])[0]
const begin=(id,balance=200)=>{
  sz.pos=[...LOC_MAP[id].pos]
  set({panel:id,near:id,money:balance,day:2,hp:67,ledger:[],job:null,task:null,ride:null,satiety:44,stamina:40,mood:60})
}

test('同一次选购连点只结算一次。动画不再扣款或叠加治疗',()=>{
  begin(tea)
  assert.equal(checkout(tea,cup.id),true)
  assert.equal(checkout(tea,cup.id),false)
  const after=getState()
  assert.deepEqual([after.money,after.satiety,after.hp,after.mood,after.panel,after.ledger.length],[182,54,72,80,null,1])
  assert.deepEqual([pocket.pose.item,pocket.pose.name,pocket.pose.action],['tea',cup.name,'receive'])
  assert.equal(pocket.receipt.healed,5)
  for(let i=0;i<3;i++){
    assert.ok(pocket.use('sip',pocket.pose.start+2000))
    assert.ok(pocket.use('shake',pocket.pose.start+2000))
  }
  assert.equal(getState(),after)
})
test('低余额、串店、旧面板、过期位置和伪造商品都不能扣费',()=>{
  begin(fast,1)
  assert.equal(checkout(fast,meal.id),false)
  assert.equal(getState().money,1)
  begin(fast)
  for(const [id,item] of [[fast,cup.id],[tea,cup.id],[fast,'free'],['home_apt','sleep'],['constructor','x']]){
    assert.equal(checkout(id,item),false)
  }
  sz.pos=LOC_MAP[tea].pos.slice()
  assert.equal(checkout(fast,meal.id),false)
  set({panel:tea})
  assert.equal(checkout(tea,cup.id),false)
  const s=getState()
  assert.deepEqual([s.money,s.hp,s.ledger.length],[200,67,0])
})
test('手冲咖啡走咖啡座原有扣款与入座资格，衣服仍然换色并装袋',()=>{
  begin(cafe)
  assert.equal(checkout(cafe,'coffee'),true)
  assert.equal(checkout(cafe,'coffee'),false)
  const previous=pocket.receipt
  assert.equal(pocket.pose.item,'coffee')
  assert.equal(getState().cafePassDay,2)
  assert.equal(getState().money,200-LOC_MAP.cafe.coffee.price)
  begin('shop_mall')
  assert.equal(checkout('shop_mall','cloth_red'),true)
  pocket.expire(previous)
  assert.equal(pocket.receipt.name,'红色T恤')
  assert.equal(pocket.pose.item,'bag')
  assert.equal(getState().cloth,'#d94f3d')
  assert.equal(getState().money,80)
})
test('拿出手机再放下保留原来手中的东西及收纳状态',()=>{
  const h=createHands()
  const pose=h.pose
  let count=0
  const off=h.subscribe(()=>count++)
  assert.equal(h.use('sip',0),false)
  h.receive(cup,{},0)
  assert.equal(h.use('sip',10),false)
  assert.equal(h.use('shake',781),true)
  assert.equal(h.use('sip',990),false)
  h.use('phone',1000)
  assert.equal(pose.item,'phone')
  assert.equal(h.use('photo',1010),true)
  h.hide(true)
  assert.equal(h.use('sip',1050),false)
  h.hide(false)
  h.closePhone(1700)
  assert.equal(pose.item,'tea')
  h.stow(1750)
  h.use('phone',1800)
  h.closePhone(2300)
  assert.equal(pose.item,null)
  h.take(2500)
  assert.equal(pose.item,'tea')
  h.receive(meal,{},2600)
  assert.equal(pose.item,'bag')
  assert.equal(h.use('sip',4600),false)
  assert.equal(h.use('shake',4600),false)
  assert.ok(h.use('lift',4600))
  assert.equal(h.pose,pose)
  assert.equal(count,h.snapshot())
  off()
  h.stow(5000)
  assert.equal(h.snapshot(),count+1)
})
test('两处试玩地标使用各自的门前坐标，饮料与提袋动作分开',()=>{
  for(const [shortcut,id] of [['mcdonalds',fast],['nayuki',tea]]){
    const place=stopById(shortcut)
    assert.equal(nearestLocation(...place.pos,3.5**2),id)
    assert.equal(place.yaw,LOC_MAP[id].front.yaw)
  }
  for(const id of ['cola_m','water','soy','naicha','coldbrew'])assert.equal(product({id}).item,'tea')
  assert.equal(product(meal).item,'bag')
})
test('第三人称拿取侧身会在行走、切镜头、动画结束后复原',()=>{
  const f={mix:0,start:-1,turn:0},h=createHands()
  h.receive(cup,{},0)
  h.use('sip',900)
  const frame=(t,allow)=>focusGesture(f,1/60,t,0,Math.PI,allow,h.pose)
  for(let n=0;n<30;n++)frame(900+1000*n/60,true)
  assert.ok(f.mix>.9&&f.turn<0)
  for(let n=0;n<30;n++)frame(1400+1000*n/60,false)
  assert.equal(f.mix,0)
  assert.equal(frame(3000,true),0)
})
