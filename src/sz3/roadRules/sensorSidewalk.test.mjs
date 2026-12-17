import test from 'node:test'
import assert from 'node:assert/strict'
import { VEHICLE_SPECS } from '../../drive/powertrain.js'
import { createVehicleState } from '../../drive/physics.js'
import { EDGE, roadZ } from '../avenue/axis.js'
import { bindPedestrians, personRadius } from '../avatar/crowdMotion.js'
import { roadSession } from '../motoring/roadSession.js'
import { halfLength } from '../motoring/vehicleFootprint.js'
import { assessOffense, isRestricted } from '../order/law.js'
import { makeRoadJudge } from './sensor.js'

const spec=Object.values(VEHICLE_SPECS).find(p=>!p.bike)
const edge=roadZ(-97,1)+EDGE
const at=offset=>({x:-97,z:edge+offset})
const road={x:-105.36,z:130.08},foot={x:-105.06,z:130.28}

function move(judge,from,to,extra={}) {
  const s=Object.freeze({kind:'car',prevX:from.x,prevZ:from.z,...to,yaw:0,speed:4,dt:.1,...extra})
  const r=judge.step(s)
  assert.equal(r.barrier,null)
  return r
}

test('正向和倒车跨路缘均不截停，按实际落点判定限速和超速',()=>{
  for(const d of [1,-1]) {
    const j=makeRoadJudge()
    const car={spec,yaw:d===1?0:Math.PI,speed:d*22}
    const entered=move(j,at(-.8),at(.4),car)
    assert.equal(entered.limitKmh,0)
    assert.deepEqual(entered.events,['sidewalk'])
    assert.deepEqual(move(j,at(.4),at(.7),car).events,[])
    const back=move(j,at(.7),at(-.8),{...car,speed:-car.speed})
    assert.equal(back.limitKmh,60)
    assert.deepEqual(back.events,['speeding'])
  }
})

test('前轮骑缘不拦车，车心越线后停留和边界抖动只报一次，回到车道后可再报',()=>{
  const j=makeRoadJudge()
  const drive=(a,b)=>move(j,at(a),at(b),{spec,speed:a===b?0:1}).events
  assert.deepEqual(drive(-.8,-.1),[])
  assert.deepEqual(drive(-.1,.1),['sidewalk'])
  for(let i=0;i<80;i++) assert.deepEqual(drive(.1,.1),[])
  assert.deepEqual(drive(.1,-.05),[])
  assert.deepEqual(drive(-.05,.1),[])
  assert.deepEqual(drive(.1,-.8),[])
  for(let i=0;i<10;i++) assert.deepEqual(drive(-.8,-.8),[])
  assert.deepEqual(drive(-.8,.1),['sidewalk'])
})

test('静止纠偏、无效子步和重定位不报步行区，正常进入及重置后仍可报',()=>{
  for(const [a,b] of [[at(-.2),at(.2)],[road,foot]]) {
    const j=makeRoadJudge()
    for(const change of [{speed:0},{dt:0},{speed:NaN},{prevX:a.x+20}]) {
      assert.deepEqual(move(j,a,b,change).events,[])
    }
    assert.deepEqual(move(j,a,b).events,['sidewalk'])
    for(let i=0;i<80;i++) assert.deepEqual(move(j,b,b,{speed:0}).events,[])
    assert.deepEqual(move(j,b,a).events,[])
    assert.deepEqual(move(j,a,b).events,[])
    assert.deepEqual(move(j,b,a).events,[])
    for(let i=0;i<10;i++) assert.deepEqual(move(j,a,a,{speed:0}).events,[])
    assert.deepEqual(move(j,a,b).events,['sidewalk'])
    j.reset()
    assert.deepEqual(move(j,a,b).events,['sidewalk'])
  }
})

test('执法时段步行区单次罚款，不计入撞人处罚阶梯',()=>{
  const state={day:1,minute:600,money:1000}
  const now=1000000
  const [kind]=move(makeRoadJudge(),road,foot).events
  for(let i=1;i<=3;i++) {
    const ticket=assessOffense(state,kind,{},now+i)
    assert.equal(ticket.fine,20)
    assert.equal(ticket.law.count,i-1)
    assert.equal(ticket.law.ordinaryCount,0)
    state.law=ticket.law
    state.money-=ticket.fine
    assert.equal(isRestricted(state,now+i),false)
    const hit=assessOffense(state,'pedestrian',{},now+i)
    state.law=hit.law
    assert.equal(hit.law.count,i)
    assert.equal(hit.fine>0,i===2)
    assert.equal(isRestricted(state,now+i),i===3)
  }
})

test('同一步越缘并撞到行人，驾驶层只结算一次撞人',t=>{
  const v=createVehicleState(spec,'car',-97*5,(edge-.1)*5,0)
  const person={placed:true,x:-97,z:edge+halfLength(v)/5+personRadius+.04,down:0}
  t.after(bindPedestrians({active:1,walkers:[person]}))
  const hits=[],offenses=[]
  const session=roadSession(hit=>hits.push(hit.kind),kind=>offenses.push(kind))
  Object.assign(v,{driving:true,_px:v.x,_pz:v.z,_pyaw:0,speed:10,vz:10})
  session.switchTo(v)
  v.z+=1
  session.advance(v,.1,{day:1,minute:600},1000)
  assert.equal(session.sample.barrier,null)
  assert.deepEqual(session.sample.events,['sidewalk'])
  assert.deepEqual(hits,['pedestrian'])
  assert.deepEqual(offenses,['pedestrian'])
  assert.ok(person.down>0 && v.speed<10)
})

test('福田站实车会话仅低路缘越线受罚，步道上的高站台挡车不重复开罚',()=>{
  const z=roadZ(-97,1)
  for(const [from,to,blocked] of [[EDGE-.1,EDGE+.1,false],[2.45,2.65,true]]){
    const v=createVehicleState(VEHICLE_SPECS['city-hatch'],'car',-97*5,(z+from)*5,0)
    const state={day:1,minute:600,money:200}
    const hits=[],outcomes=[]
    const session=roadSession(hit=>hits.push(hit.kind),(kind,details)=>{
      const result=assessOffense(state,kind,details,1000000)
      outcomes.push(result)
    })
    Object.assign(v,{driving:true,_px:v.x,_pz:v.z,_pyaw:0,speed:10,vz:10})
    session.switchTo(v)
    v.z+=(to-from)*5
    session.advance(v,.1,state,1000)
    assert.equal(!!session.sample.barrier,blocked)
    assert.deepEqual(session.sample.events,['sidewalk'])
    assert.equal(outcomes.length,1)
    const [ticket]=outcomes
    if(blocked){
      assert.deepEqual(hits,['curb'])
      assert.equal(ticket.law,undefined)
      assert.equal(ticket.fine,undefined)
      assert.match(ticket.message,/仅提醒/)
    }else{
      assert.deepEqual(hits,[])
      assert.equal(ticket.fine,20)
      assert.equal(ticket.law.count,0)
      assert.equal(ticket.law.ordinaryCount,0)
      assert.equal(v.speed,10)
      assert.ok(v.z/5>edge)
      assert.equal(isRestricted(ticket),false)
    }
  }
})
