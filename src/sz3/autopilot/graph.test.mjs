import test from 'node:test'
import assert from 'node:assert/strict'
import { planDrive, driveSignal } from './graph.js'
import { trialBays, ownedBay } from '../avenue/parkingBays.js'
import { parkingNear } from '../avenue/parking.js'
import { TRANSIT } from '../life/contracts.js'
import { makeRoadJudge } from '../roadRules/sensor.js'
import { sweepAt, registerBox } from '../collision/world.js'
import { laneAt, medianBarrier, junctionAt, roadZ, STOPS, signalAt } from '../avenue/axis.js'
import { fuhuaLane } from '../avenue/fuhuaTraffic.js'
import { junctions, roadSignals, fuhuaSignal, medianZ } from '../geo/CoreStreets/layout.js'
import { signalArms } from '../avenue/trafficSignals.js'

const station=id=>TRANSIT.find(t=>t.id===id)
const goal=id=>{
  const [x,z]=station(id).pos
  return {x,z}
}
const plan=(car,to)=>planDrive({x:car.x,z:car.z,heading:car.yaw},to)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const judge=makeRoadJudge()

// 沿途模拟车身前、中、后三个截面的扫掠，并将每段交给驾驶所用的交规判定。
// 固定相位下允许观测到红灯事件，但任何越线都必须有对应的停车点。
function check(car,to,tolerance=11) {
  const route=plan(car,to)
  assert.ok(route,JSON.stringify([car.x,car.z,to]))
  const {points,distance}=route
  assert.ok(points.length>=2 && distance>0)
  assert.ok(dist(points[0],car)<1e-5)
  assert.equal(points[0].s,0)
  assert.ok(dist(points.at(-1),to)<=tolerance)
  judge.reset()
  let yaw=car.yaw,meters=0
  for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i]
    const step=dist(a,b)
    assert.ok(step>0 && step<1)
    meters+=step*5
    assert.ok(Math.abs(b.s-meters)<1e-6)
    assert.ok([30,40,60].includes(b.limit))
    assert.ok(b.turn===undefined || Math.abs(b.turn)===1)
    assert.ok(!medianBarrier(b.x,b.z))
    const heading=Math.atan2(b.x-a.x,b.z-a.z)
    assert.ok(Math.cos(heading-yaw)>.94,'路径出现折角')
    for(const k of [-.275,0,.275]) {
      const x=a.x+k*Math.sin(yaw),z=a.z+k*Math.cos(yaw)
      assert.equal(sweepAt(x,z,b.x+k*Math.sin(heading),b.z+k*Math.cos(heading),.19),1)
    }
    yaw=heading
    const result=judge.step({x:b.x,z:b.z,prevX:a.x,prevZ:a.z,yaw,speed:4,dt:step*5/4,now:30000})
    assert.equal(result.barrier,null)
    if(result.limitKmh)assert.ok(b.limit<=result.limitKmh)
    for(const e of result.events) {
      assert.equal(e,'red')
      assert.ok(a.signal || b.signal)
    }
  }
  assert.equal(distance,meters)
  return points
}

test('试驾与自有车位到福田站、市民广场、会展中心、香蜜湖',()=>{
  for(const car of [...trialBays.slice(0,5),ownedBay]) {
    const points=check(car,goal('avenue'))
    assert.ok(points.some(p=>p.turn===-1))
    assert.ok(points.some(p=>p.signal?.arm && p.signal.stop.name==='益田路'))
    for(const other of trialBays)if(other!==car)
      assert.ok(points.every(p=>dist(p,other)>.93),'起步需绕开相邻试驾车')
    check(car,goal('expo'))
  }
  for(const car of [trialBays[0],trialBays[2]]) {
    check(car,goal('square'))
    check(car,goal('lake'))
    check(car,goal('park'),20)
    check(car,goal('home'),22)
  }
})

test('深南站点实际召车位经绿篱缺口驶入主线',()=>{
  for(const id of ['avenue','square','lake']) {
    const {pos,yaw}=station(id)
    const car=parkingNear(pos,yaw)
    assert.ok(car)
    const points=check(car,goal('expo'))
    assert.equal(points[0].turn,-1)
    assert.ok(points.some(p=>p.turn===1))
  }
})

test('主干双向全程沿同幅车道，逐一验证停止线和相位',()=>{
  for(const d of [-1,1]) {
    for(const [at,left,right,stops,color,limit] of [
      [laneAt,-1020,193,STOPS,signalAt,60],
      [fuhuaLane,-134,105,roadSignals,fuhuaSignal,40],
    ]) {
      const l=limit===60?2:1
      const car=at(d>0?left:right,d,l)
      const points=check(car,at(d>0?right:left,d,l+1),.12)
      const lines=points.filter(p=>p.signal)
      assert.equal(lines.length,stops.length)
      for(const p of points) {
        assert.equal(p.limit,limit)
        const base=limit===60?roadZ(p.x,d):medianZ(p.x*5)/5
        const offset=d*(p.z-base)
        assert.ok(limit===60?offset>=.35 && offset<1.2:offset>=1.38 && offset<=2.11)
      }
      for(const stop of stops) {
        const p=lines.find(p=>p.signal.stop.name===stop.name)
        assert.ok(Math.abs(p.x-(stop.x-d*stop.half))<1e-6)
        for(let t=0;t<45;t+=.5)assert.equal(driveSignal(p.signal,t),color(stop,t))
      }
    }
  }
})

test('中心四路只北行、中心五路只南行，支路信号与实际斜停止线一致',()=>{
  for(const j of junctions.filter(j=>j.through)) {
    const z=j.direction<0?-30:-73
    const car={x:j.xAt(z*5)/5,z,yaw:j.direction<0?Math.PI:0}
    assert.equal(plan({...car,yaw:car.yaw+Math.PI},goal('expo')),null)
    for(const d of [-1,1]) {
      const points=check(car,fuhuaLane(d*52,d,2))
      const p=points.find(a=>a.signal?.arm)
      const arm=signalArms.find(a=>a.stop.name===j.name)
      assert.ok(p && arm.contains(p.x,p.z))
      assert.ok(Math.abs(arm.distance(p.x,p.z))<1e-5)
      for(let t=0;t<45;t+=.5)assert.equal(driveSignal(p.signal,t),arm.color(t))
    }
  }
})

test('反向目的地只在中央开口调头，绿带外不跨幅',()=>{
  const points=check(laneAt(-116,1,2),laneAt(-171,-1,3))
  assert.ok(points.some(p=>p.turn===-1 && junctionAt(p.x)))
  for(const p of points)if(!junctionAt(p.x))
    assert.ok(Math.min(...[-1,1].map(d=>Math.abs(p.z-roadZ(p.x,d))))<1.6)
})

test('中心三路、六路只从福华三路北半幅右转，民田路双向均可接入',()=>{
  for(const j of junctions.filter(j=>!j.through)) {
    const car=fuhuaLane(j.x/5+18,-1,1)
    const points=check(car,{x:j.xAt(-335)/5,z:-67},.5)
    assert.ok(points.some(p=>p.turn===1))
    assert.ok(points.every(p=>p.z<medianZ(p.x*5)/5))
  }
  for(const car of [{x:-140.92,z:-66,yaw:Math.PI},{x:-141.92,z:-66,yaw:0}])
    check(car,goal('avenue'))
})

test('已经在停靠点无需绕行',()=>{
  const car=laneAt(-116,1,3)
  assert.equal(plan(car,car).distance,0)
})

test('未覆盖、倒向、缺少朝向或新增障碍均不直连',()=>{
  const car=laneAt(-930,1,2),to=laneAt(-870,1,3)
  assert.equal(planDrive({x:car.x,z:car.z},to),null)
  assert.equal(plan(car,goal('lift')),null)
  assert.equal(plan(trialBays.find(b=>b.id==='trial-mintian'),goal('expo')),null)
  assert.equal(driveSignal(null,0),null)
  assert.ok(plan(car,to))
  const remove=registerBox({x:-907,z:roadZ(-907,1),w:1,d:4})
  try { assert.equal(plan(car,to),null) } finally { remove() }
  assert.ok(plan(car,to))
})
