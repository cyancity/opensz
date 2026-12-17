import test from 'node:test'
import assert from 'node:assert/strict'
import {drive} from '../../drive/store.js'
import {getState,sz,set} from '../store.js'
import {stopById} from '../life/contracts.js'
import {autopilot} from '../script/autopilot.js'
import {motion} from '../contact.js'
import {serviceVehicle} from '../carCondition.js'
import {saveKey} from '../life/profiles.js'
import {pedestrianGround} from '../avenue/walkSafety.js'
import {registerBox} from '../collision/world.js'
import {confirmRescue,quoteRescue,rescueStatus} from './rescue.js'

const SPAWN=stopById('avenue').pos
const data=new Map()
const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true})
test.after(()=>{
  if(previous)Object.defineProperty(globalThis,'localStorage',previous)
  else delete globalThis.localStorage
})
function begin(condition=0,money=200,pos=SPAWN){
  data.clear()
  Object.assign(sz,{pos:[...pos],viewYaw:-1.05,calledVehicle:null,requestCar:null})
  Object.assign(autopilot,{active:false,teleportTo:null})
  Object.assign(motion,{air:false,queued:false,respawn:0,stun:0})
  const v={id:'city-hatch',kind:'car',model:{name:'private-text'},condition,handbrake:true,
    x:sz.pos[0]*5+2,z:sz.pos[1]*5,yaw:0,vx:0,vz:0,speed:0,yawRate:0,limp:true,nextDamage:12,impact:1}
  serviceVehicle(v,performance.now(),false)
  Object.assign(drive,{mode:'walk',vehicle:null,vehicles:[v],photoActive:false})
  set({panel:'phone',money,spent:0,earned:0,day:2,ledger:[],job:null,task:null,ride:null,delivery:null,route:null,hp:100})
  return v
}

test('故障车拖至附近，报价不扣款，连点或另一报价只记一笔',async()=>{
  const v=begin(),before=[v.x,v.z]
  const ticket=quoteRescue('tow'),second=quoteRescue('shop')
  assert.ok(ticket.ok,ticket.message)
  assert.ok(second.ok,second.message)
  assert.equal(ticket.price,80)
  assert.equal(getState().money,200)
  assert.doesNotMatch(JSON.stringify(ticket),/private-text|city-hatch/)
  assert.equal((await confirmRescue({...ticket,price:1})).ok,false)
  assert.ok((await confirmRescue(ticket)).ok)
  assert.equal((await confirmRescue(ticket)).ok,false)
  assert.equal((await confirmRescue(second)).ok,false)
  assert.deepEqual(sz.pos,SPAWN)
  assert.equal(autopilot.teleportTo,null)
  assert.notDeepEqual([v.x,v.z],before)
  assert.equal(sz.calledVehicle,v)
  assert.deepEqual([v.condition,v.repairAt,v.limp,v.handbrake,v.nextDamage,v.impact],[100,0,false,false,0,0])
  const {money,spent,earned,ledger}=JSON.parse(data.get(saveKey))
  assert.deepEqual([money,spent,earned,ledger.length,ledger[0].amount],[120,80,0,1,-80])
})

test('受损车到修理厂，步行点与车位分开并同步保存，恰好够付',async()=>{
  const v=begin(50,75,stopById('square').pos)
  assert.ok(Math.hypot(v.x-SPAWN[0]*5,v.z-SPAWN[1]*5)>100)
  const ticket=quoteRescue('shop')
  assert.ok(ticket.ok,ticket.message)
  assert.equal(ticket.price,75)
  assert.ok((await confirmRescue(ticket)).ok)
  assert.equal(getState().money,0)
  assert.equal(drive.mode,'walk')
  assert.equal(drive.vehicle,null)
  assert.ok(pedestrianGround(...sz.pos))
  assert.ok(Math.hypot(v.x/5-SPAWN[0],v.z/5-SPAWN[1])<4)
  const meters=Math.hypot(v.x-sz.pos[0]*5,v.z-sz.pos[1]*5)
  assert.ok(meters>1.35&&meters<8)
  assert.deepEqual(autopilot.teleportTo,sz.pos)
  assert.deepEqual(JSON.parse(data.get(saveKey)).pos,sz.pos)
  assert.deepEqual([v.x,v.z,v.yaw],[v._px,v._pz,v._pyaw])
  assert.equal(v.condition,100)
})

test('余额不足和报价后余额下降均不改变车辆或检修时钟',async()=>{
  const v=begin(0,79)
  const original={...v}
  assert.equal(rescueStatus().tow,80)
  assert.match(quoteRescue('tow').message,/余额不足/)
  set({money:200})
  const ticket=quoteRescue('shop')
  set({money:1})
  assert.match((await confirmRescue(ticket)).message,/余额不足/)
  assert.deepEqual(v,original)
  assert.deepEqual(getState().ledger,[])
  assert.equal(getState().money,1)
})

test('无车、完好、异常车况、过远及位置无效均不报价',()=>{
  for(const patch of [{condition:100},{condition:-1},{condition:NaN},{x:NaN},{x:SPAWN[0]*5+8.1},
    {vx:1},{yawRate:.3},{speed:-1},{driving:true},{repairAt:0},{kind:'moto'}]){
    const v=begin()
    Object.assign(v,patch)
    assert.equal(quoteRescue('shop').ok,false)
  }
  drive.vehicles=[]
  assert.equal(rescueStatus().ok,false)
  begin()
  sz.pos=[Infinity,SPAWN[1]]
  assert.equal(rescueStatus().ok,false)
})

test('付款重查上下车、现场工作、移动、换车、车损、碰撞和手机状态',async()=>{
  for(const change of [
    v=>Object.assign(drive,{mode:'drive',vehicle:v}),v=>{drive.vehicle=v},
    ()=>{motion.air=true},()=>{motion.stun=1},()=>{motion.respawn=1},
    ()=>set({panel:null}),()=>set({job:{}}),()=>set({delivery:{}}),()=>set({ride:{}}),
    ()=>set({task:{until:123}}),()=>{autopilot.teleportTo=[...SPAWN]},
    ()=>{sz.pos[0]+=.1},v=>{v.x+=.1},v=>{v.condition=10},v=>{v.vz=-.5},
    v=>{drive.vehicles=[{...v}]},v=>{drive.vehicles.push({...v})},
    v=>{v.repairAt+=.01},v=>{v.id='city-crossover'},
  ]){
    const v=begin()
    const ticket=quoteRescue('shop')
    assert.ok(ticket.ok,ticket.message)
    change(v)
    const original={...v}
    assert.equal((await confirmRescue(ticket)).ok,false,String(change))
    assert.deepEqual(v,original)
    assert.equal(getState().money,200)
    assert.deepEqual(getState().ledger,[])
  }
})

test('免费检修已完成、到期未刷帧或取消时，旧订单不能扣款',async()=>{
  const v=begin(30)
  const cancelled=quoteRescue('tow')
  assert.equal((await confirmRescue(cancelled,AbortSignal.abort())).ok,false)
  const ticket=quoteRescue('shop')
  assert.ok(ticket.ok)
  serviceVehicle(v,v.repairAt,false)
  assert.equal((await confirmRescue(ticket)).ok,false)
  assert.equal(v.condition,100)
  v.condition=0
  v.repairAt=performance.now()-1
  assert.equal(quoteRescue('tow').ok,false)
  assert.equal(getState().spent,0)
})

test('报价后接车区被封闭，禁止收费或回退到不安全位置',async()=>{
  const v=begin(30,200,stopById('square').pos)
  const ticket=quoteRescue('shop')
  assert.ok(ticket.ok,ticket.message)
  const remove=registerBox({x:SPAWN[0],z:SPAWN[1],w:12,d:12,height:2})
  try{
    assert.match((await confirmRescue(ticket)).message,/安全空位/)
    assert.equal(getState().spent,0)
    assert.equal(autopilot.teleportTo,null)
    assert.equal(v.condition,30)
  }finally{remove()}
})

test('另一窗口同档同车在同一检修期内已经付款，换服务也不重扣',async()=>{
  const v=begin(),copy={...v}
  assert.ok((await confirmRescue(quoteRescue('tow'))).ok)
  drive.vehicles=[copy]
  const next=quoteRescue('shop')
  assert.ok(next.ok,next.message)
  assert.match((await confirmRescue(next)).message,/已结算/)
  assert.equal(getState().money,120)
  assert.equal(getState().ledger.length,1)
  assert.equal(copy.condition,0)
})

test('存档已有新交易时拒绝用旧余额覆盖',async()=>{
  const v=begin()
  const ticket=quoteRescue('tow')
  const saved=JSON.parse(data.get(saveKey))
  data.set(saveKey,JSON.stringify({...saved,money:1}))
  assert.match((await confirmRescue(ticket)).message,/钱包已变动/)
  assert.equal(JSON.parse(data.get(saveKey)).money,1)
  assert.equal(v.condition,0)
})

test('无法写入防重记录时保留免费检修，不修改钱包或搬车',async()=>{
  const v=begin(),original={...v}
  const ticket=quoteRescue('shop')
  const write=storage.setItem
  storage.setItem=()=>{throw Error('storage unavailable')}
  try{
    assert.match((await confirmRescue(ticket)).message,/存档/)
    assert.deepEqual(v,original)
    assert.deepEqual(getState().ledger,[])
    assert.equal(getState().money,200)
  }finally{storage.setItem=write}
})

test('街车别名独立结算，不共享另一辆同车型车的检修记录',async()=>{
  const v=begin()
  const other={...v,id:'trial-mintian'}
  assert.ok((await confirmRescue(quoteRescue('tow'))).ok)
  drive.vehicles=[other]
  const ticket=quoteRescue('tow')
  assert.equal(ticket.name,'城市两厢')
  assert.ok((await confirmRescue(ticket)).ok)
  assert.equal(getState().money,40)
  assert.equal(getState().spent,160)
  assert.equal(other.condition,100)
})

test('处罚生效后旧报价不可用于转移玩家',async()=>{
  const v=begin()
  const ticket=quoteRescue('shop'),law=getState().law
  try{
    set({law:{...law,reason:'pedestrian',lockedUntil:Date.now()+60000}})
    assert.equal((await confirmRescue(ticket)).ok,false)
    assert.equal(getState().spent,0)
    assert.equal(autopilot.teleportTo,null)
    assert.equal(v.condition,0)
  }finally{set({law,money:200})}
})
