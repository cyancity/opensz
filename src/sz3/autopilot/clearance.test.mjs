import assert from 'node:assert/strict'
import test from 'node:test'
import { createVehicleState } from '../../drive/physics.js'
import { drive } from '../../drive/store.js'
import { BRIDGE_LIST } from '../../maps/streetGrid.js'
import { FUHUA } from '../avenue/fuhuaTraffic.js'
import { bindTraffic } from '../avenue/mobileCollision.js'
import { SHENNAN, TYPES } from '../avenue/trafficFlow.js'
import { trafficNetwork } from '../avenue/trafficNetwork.js'
import { bindPedestrians } from '../avatar/crowdMotion.js'
import { registerBox } from '../collision/world.js'
import { clearance } from './clearance.js'

const {laneAt}=SHENNAN

function close(actual, expected, tolerance=.015) {
  assert.ok(Math.abs(actual-expected)<tolerance, `${actual} vs ${expected}`)
}
function at(p,meters,side=0) {
  const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw)
  return {x:p.x+(meters*sn+side*cs)/5,z:p.z+(meters*cs-side*sn)/5,yaw:p.yaw}
}
function vehicle(p) {
  return createVehicleState({id:'city-crossover'},'car',p.x*5,p.z*5,p.yaw)
}
function lane(p,d=45) {
  return [{...p,s:0},{...at(p,d),s:d}]
}
function scene(t,p=laneAt(-696,1,1)) {
  const v=vehicle(p),points=lane(p)
  const pedestrians={walkers:[],active:0}, flow={lanes:[]}
  t.after(bindTraffic(flow))
  t.after(bindPedestrians(pedestrians))
  const old=drive.vehicles
  drive.vehicles=[v]
  t.after(()=>{drive.vehicles=old})
  function walker(d,side=0,y=.096) {
    const n={...at(p,d,side),placed:true,y}
    pedestrians.walkers.push(n)
    pedestrians.active++
    return n
  }
  function car(road,x,dir,index,kind='sedan') {
    const c={x,kind,half:TYPES[kind].length/10,scale:1,shift:0,turn:0,pull:0,road}
    flow.lanes.push({road,dir,lane:index,cars:[c]})
    return c
  }
  return {p,v,points,walker,car,gap:(range=45)=>clearance(v,points,0,range),nose:v.spec.length/2}
}

test('深南大道 x=-692 天桥下净空、桥上行人、未放置及后方行人',t=>{
  const {walker,gap}=scene(t)
  walker(20,0,1.7)
  walker(5).placed=false
  walker(-4)
  walker(15,1.3)
  assert.equal(gap(),Infinity)
})

test('行人按车头到圆周计米，按车心截前瞻，包含车角与零距离',t=>{
  const {v,p,points,walker,gap,nose}=scene(t)
  walker(29)
  const person=walker(15)
  assert.equal(gap(14.69),Infinity)
  close(gap(14.7),14.7-nose)
  Object.assign(person,at(p,15,1.22))
  close(gap(),15-Math.sqrt(.3**2-.28**2)-nose)
  Object.assign(v,{x:at(p,10).x*5,z:at(p,10).z*5})
  close(clearance(v,points,10,18),5-Math.sqrt(.3**2-.28**2)-nose)
  Object.assign(person,at(p,11))
  assert.equal(clearance(v,points,10,10),0)
})

test('深南大道相邻车流与对幅车不挡路，前车和横移来车按真实轮廓取最近',t=>{
  const {p,car,gap,nose}=scene(t)
  car(SHENNAN,p.x+3,1,2,'bus')
  const other=car(SHENNAN,p.x+2,-1,1)
  assert.equal(gap(),Infinity)
  const lead=car(SHENNAN,p.x+6,1,1)
  const ahead=laneAt(lead.x,1,1)
  close(gap(),Math.hypot(ahead.x-p.x,ahead.z-p.z)*5-2.36-nose,.12)
  const opposite=laneAt(other.x,-1,1)
  other.shift=(opposite.z-laneAt(other.x,1,1).z)*Math.abs(Math.sin(opposite.yaw))
  assert.ok(gap()>4 && gap()<7)
})

test('跟车仅取与最近净距相符的同向行驶车辆，前方行人、静车与邻道车不算',t=>{
  const {v,p,car,walker,points,gap}=scene(t)
  const info={}
  function check(expected,range=45){
    const distance=clearance(v,points,0,range,info)
    assert.equal(distance,gap(range))
    assert.equal(info.following,expected)
  }
  v.speed=13
  car(SHENNAN,p.x+3,1,2,'bus').v=2
  check(false)
  const lead=car(SHENNAN,p.x+6,1,1)
  check(false)
  lead.v=2
  check(true)
  check(false,4)
  check(true)
  walker(18)
  check(false)
  walker(1)
  check(false)
})

test('福华路西行相邻车不阻塞，静止车辆侵入本车道即让行',t=>{
  const {p,car,gap}=scene(t,FUHUA.laneAt(32,-1,1))
  const adjacent=car(FUHUA,p.x-4,-1,2)
  assert.equal(gap(30),Infinity)
  adjacent.shift=-.44
  assert.ok(gap(30)>13 && gap(30)<18)
})

test('短车按车型报告净距，物理车头已覆盖行人则为零，终点保留前悬',t=>{
  const {p,walker,points}=scene(t)
  const v=createVehicleState({id:'city-hatch'},'car',p.x*5,p.z*5,p.yaw)
  drive.vehicles=[v]
  const person=walker(16)
  close(clearance(v,lane(p,15),0,30),15.7-v.spec.length/2)
  assert.equal(clearance(v,points,0,15),Infinity)
  Object.assign(person,at(p,2.55))
  assert.equal(clearance(v,points,0,15),0)
  assert.equal(clearance(v,points,0,0),Infinity)
  assert.equal(clearance(v,points,45,15),Infinity)
})

test('在益田路口按折线走，排除弯外和对角线上的行人',t=>{
  const {p,v,walker,nose}=scene(t,laneAt(-76,1,1))
  const turn={...at(p,10),yaw:p.yaw+Math.PI/2}
  const points=[{...p,s:0},{...turn,s:10},{...at(turn,10),s:20}]
  walker(5,5)
  walker(17)
  assert.equal(clearance(v,points,0,20),Infinity)
  walker(10,7)
  close(clearance(v,points,0,20),17-.3-nose)
})

test('益田路口横穿来车按两车同时占用的时间判定，放行错时通过的车',t=>{
  const cross=laneAt(-73.9,1,1)
  const p={...cross,z:cross.z+3,yaw:Math.PI}
  const {v,car,gap}=scene(t,p)
  v.speed=10
  const other=car(SHENNAN,cross.x-3,1,1)
  other.v=.3
  assert.equal(gap(20),Infinity)
  other.v=2
  assert.equal(gap(8),Infinity)
  assert.ok(gap(20)>9 && gap(20)<15)
  other.v=5
  assert.equal(gap(20),Infinity)
})

test('临停车用当前米制坐标，排除自身并兼顾物理圆侧擦',t=>{
  const {p,gap,nose}=scene(t)
  const parked=vehicle(at(p,20,4))
  drive.vehicles.push(parked)
  assert.equal(gap(),Infinity)
  Object.assign(parked,vehicle(at(p,20,3.4)))
  close(gap(),20-Math.sqrt(3.7**2-3.4**2))
  Object.assign(parked,vehicle(at(p,20)))
  close(gap(),20-nose-parked.spec.length/2)
})

test('真实河桥中心可通行，转向护栏时测得净距',t=>{
  const bridge=BRIDGE_LIST.find(b=>b.x===-217.5 && b.z===-167.9)
  const {gap}=scene(t,bridge)
  assert.equal(gap(4),Infinity)
  // At the midpoint a directional kerb precedes the rail. Eight metres
  // along the span the first obstruction is the actual .12u wide rail.
  const p={...at(bridge,8),yaw:bridge.yaw+Math.PI/2}
  const v=vehicle(p)
  close(clearance(v,lane(p),0,25),Math.max(0,(bridge.w/2-.14)*5-v.spec.length/2))
  const curb={...bridge,yaw:p.yaw}
  assert.equal(clearance(vehicle(curb),lane(curb),0,25),0)
})

test('靠近实际车头的细杆不能被路线偏差遮掉，注销后立即清除',t=>{
  const {p,v,gap}=scene(t)
  const pos=at(p,0,1.2)
  v.x=pos.x*5; v.z=pos.z*5
  const remove=registerBox({...at(pos,3,.74),w:.01,d:.01})
  try { assert.ok(gap()<1.2) } finally { remove() }
  assert.equal(gap(),Infinity)
})

test('仅作开销采样，真实双走廊、400 行人、80 米窗口',t=>{
  const p=laneAt(-696,1,1), v=vehicle(p), points=[]
  for (let i=0;i<=20;i++) points.push({...at(p,i*4),s:i*4})
  const network=trafficNetwork()
  v.speed=16
  t.after(bindTraffic(network))
  const walkers=Array.from({length:400},(_,i)=>({...at(p,i-10,5),y:.125,placed:true}))
  t.after(bindPedestrians({walkers,active:walkers.length}))
  function measure(label) {
    const sample=()=>clearance(v,points,0,80)
    for (let i=0;i<12;i++) sample()
    const times=[]
    for (let i=0;i<80;i++) {
      const start=performance.now()
      const result=sample()
      times.push(performance.now()-start)
      assert.ok(result>=0)
    }
    times.sort((a,b)=>a-b)
    const count=network.lanes.reduce((n,l)=>n+l.cars.length,0)
    t.diagnostic(`${label}, ${count} cars, p50 ${times[39].toFixed(3)} ms, p95 ${times[75].toFixed(3)} ms`)
  }
  measure('20 segments')
  // Keep the full fleet but move the test lane's cars one lane over.
  network.lanes.find(l=>l.road===SHENNAN && l.lane===1 && l.dir===1).lane=2
  points.length=0
  for (let i=0;i<=80;i++) points.push({...at(p,i),s:i})
  assert.equal(clearance(v,points,0,80),Infinity)
  measure('80 clear segments')
})
