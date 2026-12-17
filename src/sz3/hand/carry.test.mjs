import {test} from 'node:test'
import assert from 'node:assert/strict'
import {LOC_MAP} from '../locations.js'
import {getState,set,sz} from '../store.js'
import {createHands,mainAction,pocket} from './state.js'
import {checkout} from './checkout.js'
import {LEFT,RIGHT,MEAL,SEATED,gripMask} from './handMask.js'
import {cleanPose,publicPose} from './publicPose.js'

const meal=LOC_MAP.shop_rest.goods.find(g=>g.id==='zhujiao')
const tea=LOC_MAP.shop_milktea.goods.find(g=>g.id==='naicha')
const lemon=LOC_MAP.shop_milktea.goods.find(g=>g.id==='lemon')
const bag=i=>({id:'tote'+i,name:'包裹 '+i})
const empty={gesture:null,bags:0,right:null,action:null}

test('左手最多提五袋，右手单独换杯，切换、收起、手机和取景都不丢失已选物品',()=>{
  const h=createHands(),p=h.pose
  for(let i=1;i<=6;i++){
    h.receive(bag(i),{},i)
    assert.equal(h.bags.length,Math.min(i,5))
    assert.equal(h.receipt.packed,i>5)
    assert.equal(h.bags,p.left.pack)
  }
  assert.deepEqual(h.bags.map(x=>x.name),[2,3,4,5,6].map(i=>bag(i).name))
  const pack=h.bags
  h.receive(lemon,{},10)
  assert.equal(p.left.pack,pack)
  assert.equal(p.left.action,null)
  assert.equal(p.right.variant,'lemon')
  assert.equal(mainAction(h.carried),'sip')
  assert.ok(h.use('sip',900))
  assert.equal(h.cycle(901),false)
  h.receive(tea,{},3000)
  assert.ok(h.use('shake',4000))
  assert.equal(p.right.action,'shake')
  assert.equal(p.left.action,null)
  const seen=new Set()
  for(let i=0;i<6;i++){
    seen.add(h.carried)
    assert.ok(h.cycle(5000+i))
  }
  assert.equal(seen.size,6)
  const current=h.carried
  h.use('phone',6100)
  assert.equal(p.left.pack,pack)
  assert.equal(p.right.item,'phone')
  assert.equal(h.cycle(7000),false)
  h.use('photo',7100)
  h.hide(true)
  assert.equal(gripMask(p,null,7200),0)
  h.hide(false)
  h.closePhone(8000)
  assert.equal(h.carried,current)
  assert.equal(p.left.pack,pack)
  assert.equal(p.right.variant,'tea')
  h.stow(9000)
  h.use('phone',10000)
  assert.equal(p.left,null)
  h.closePhone(11000)
  assert.deepEqual([p.left,p.right],[null,null])
  h.take(12000)
  assert.equal(p.left.pack,pack)
  assert.equal(p.right.variant,'tea')
  assert.equal(h.pose,p)
})

test('猪脚饭、柠檬茶沿用店内标价和原恢复规则。重复点击、同步回调和吃喝动画不会二次扣款或治疗',t=>{
  assert.ok(meal&&lemon)
  set({money:200,hp:50,ledger:[],satiety:12,stamina:32,mood:30,ride:null,job:null,task:null})
  let recursive=false,paidAgain=false,id,item
  t.after(pocket.subscribe(()=>{
    if(recursive)return
    recursive=true
    paidAgain=checkout(id,item.id)
  }))
  for(const [place,good,action] of [['shop_rest',meal,'eat'],['shop_milktea',lemon,'sip']]){
    id=place;item=good
    sz.pos=[...LOC_MAP[id].pos]
    set({panel:id,near:id})
    const before=getState()
    recursive=false
    assert.equal(checkout(id,good.id),true)
    assert.ok(recursive&&!paidAgain)
    assert.equal(checkout(id,good.id),false)
    const after=getState()
    assert.equal(after.money,before.money-good.price)
    assert.equal(after.hp,before.hp+Math.ceil(good.satiety/2))
    assert.equal(after.ledger.length,before.ledger.length+1)
    for(const k of ['satiety','stamina','mood'])assert.equal(after[k],before[k]+(good[k]??0))
    assert.equal(mainAction(pocket.carried),action)
    assert.equal(pocket.use(action,pocket.pose.start+10),false)
    for(let i=0;i<3;i++)assert.equal(pocket.use(action,pocket.pose.start+3000),true)
    assert.equal(getState(),after)
  }
  assert.equal(pocket.pose.left.variant,'meal')
  assert.equal(pocket.pose.right.variant,'lemon')
})

test('低姿态让出袋子，挥手保留左手，吃饭暂借两手，动作结束后原物品回位',()=>{
  const h=createHands(),p=h.pose
  h.receive(tea,{},0)
  h.receive(meal,{},1)
  const left=p.left,right=p.right
  assert.equal(gripMask(p,null,900),LEFT|RIGHT)
  for(const g of [{id:'wave'},{id:'like'}])assert.equal(gripMask(p,g,900),LEFT)
  for(const g of [{id:'sit'},{id:'crouch'},{slide:.8}])assert.equal(gripMask(p,g,900),RIGHT)
  assert.ok(h.use('eat',900))
  assert.equal(gripMask(p,{id:'sit'},1500),LEFT|RIGHT|MEAL)
  assert.equal(h.use('lift',2000),false)
  assert.equal(gripMask(p,null,3201),LEFT|RIGHT)
  assert.equal(left.pack,p.left.pack)
  assert.equal(right.name,p.right.name)
  assert.ok(h.use('lift',3300))
  assert.equal(gripMask(p,{id:'sit'},3500),LEFT|RIGHT|SEATED)
})

test('右手摇杯快捷键在最后买饭时仍生效，不抢吃饭动作或手机，不挤掉左手包裹',()=>{
  const h=createHands()
  h.receive(tea,{},0)
  h.receive(meal,{},20)
  const pack=h.bags
  assert.equal(h.shakeDrink(200),false)
  assert.equal(h.use('eat',1000),true)
  assert.equal(h.shakeDrink(1100),false)
  assert.equal(h.shakeDrink(3400),true)
  assert.equal(h.pose.right.action,'shake')
  assert.equal(h.pose.left.action,null)
  assert.equal(h.pose.left.pack,pack)
  h.use('phone',3600)
  assert.equal(h.shakeDrink(5000),false)
  h.closePhone(5100)
  h.stow(6000)
  assert.equal(h.shakeDrink(7000),false)
})

test('可选公开动作白名单不传商品名、金额、个人信息或内部对象，未知和不匹配的枚举无效',()=>{
  const h=createHands(),p=h.pose
  h.receive({...meal,name:'private'}, {money:8123},0)
  h.receive(lemon,{},1000)
  assert.deepEqual(publicPose(p,null,1100),{...empty,bags:1,right:'lemon',action:'receive'})
  assert.deepEqual(publicPose(p,{id:'wave'},2000),{...empty,gesture:'wave',bags:1})
  assert.deepEqual(publicPose(p,{id:'heart'},2000),{...empty,gesture:'heart'})
  assert.deepEqual(publicPose(p,null,2000,false),empty)
  h.cycle(2200)
  h.use('eat',2300)
  assert.deepEqual(publicPose(p,{id:'sit'},3100),{...empty,gesture:'sit',action:'eat'})
  h.use('phone',5000)
  assert.deepEqual(publicPose(p,null,5200),{...empty,bags:1,right:'phone',action:'phone'})
  h.hide(true)
  assert.deepEqual(publicPose(p,null,5200),empty)
  assert.deepEqual(cleanPose({gesture:'__proto__',right:'constructor',bags:40,action:'sip',name:'private'}),empty)
  assert.deepEqual(cleanPose({gesture:{},right:'phone',bags:1.5,action:'shake'}),{...empty,right:'phone'})
})
