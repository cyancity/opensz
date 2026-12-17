import test from 'node:test'
import assert from 'node:assert/strict'
import {createVehicleState,advanceVehicleFrame} from '../../drive/physics.js'
import {laneAt} from '../avenue/axis.js'
import {fuhuaLane} from '../avenue/fuhuaTraffic.js'
import {avenue,fuhua,signalArms} from '../avenue/trafficSignals.js'
import {stopLine} from '../avenue/signalTiming.js'
import {armPoint,arms} from '../geo/CoreStreets/layout.js'
import {ALL_ROADS} from '../streetData.js'
import {makeRoadJudge} from './sensor.js'

const roads=[[avenue,laneAt,-120],[fuhua,fuhuaLane,0]]
const dt=.05
function frame(a,b,speed,extra={}) {
  return {prevX:a.x,prevZ:a.z,...b,speed,dt,...extra}
}

function checkLine(point,now) {
  const judge=makeRoadJudge()
  const a=point(-.001),b=point(.001)
  const correction=frame(a,b,0,{now})
  const approach=judge.step(frame(a,a,0,{now}))
  assert.equal(approach.redAhead,true)
  assert.ok(Math.abs(approach.signalDistanceM-.001)<1e-7)
  for(const speed of [0,-2,NaN,undefined]) {
    assert.deepEqual(judge.step({...correction,speed}).events,[])
    assert.deepEqual(judge.step(frame(b,a,0,{now})).events,[])
  }
  // 同一段位移也可能来自真实低速起步，不能用固定的每帧距离截断。
  const crawl={...correction,speed:.002/dt}
  assert.deepEqual(judge.step(crawl).events,['red'])
  assert.deepEqual(judge.step(crawl).events,[])
}

test('主路双向停车仍能测距，零速跨线不报、不锁灯，慢行越线只报一次',()=>{
  for(const [road,lane] of roads) for(const stop of road.stops) for(const dir of [-1,1]) {
    const line=stopLine(stop,dir)
    checkLine(m=>lane(line+dir*m/5,dir,1),(road.period+30-stop.offset)*1000)
  }
})

test('支路按停止线法向移动，停车修正不影响之后的真实越线',()=>{
  for(const arm of signalArms) {
    const {dir,ux,uz,length}=arm
    const point=m=>({x:arm.x+ux*length/2-dir*uz*m/5,z:arm.z+uz*length/2+dir*ux*m/5,
      yaw:Math.atan2(-dir*uz,dir*ux)})
    checkLine(point,(arm.period+10-arm.stop.offset)*1000)
  }
})

test('模拟器解穿透与真实行驶都能跨线，只有实际驶过红灯才上报',()=>{
  const stop=avenue.stops[4],line=stopLine(stop,1)
  const a=laneAt(line-.001/5,1,1)
  const clock=(avenue.period+30-stop.offset)*1000
  const obstacle={contact:()=>({nx:1,nz:0,depth:.002})}
  for(const speed of [0,5]) {
    const v=createVehicleState({id:'car'},'car',a.x*5,a.z*5,a.yaw)
    v.bound=2000
    v.driving=true
    v.speed=speed
    const judge=makeRoadJudge()
    const events=[]
    advanceVehicleFrame(v,.02,speed ? [] : [obstacle],(car,step,now)=>{
      const b={x:car.x/5,z:car.z/5,yaw:car.yaw}
      assert.ok(b.x>line)
      events.push(...judge.step(frame(a,b,car.speed,{dt:step,now})).events)
    },clock)
    assert.ok(v.x/5>line)
    assert.deepEqual(events,speed ? ['red'] : [])
  }
})

// 每次采样都从上一步终点出发。travel 为道路方向的有符号速度，独立于仪表与车头。
function trace(point,travel,speed,{count=24,flip=false,drift=false,judge=makeRoadJudge()}={}) {
  const hits=[]
  let a=point(0)
  for(let i=1;i<=count;i++) {
    const b=point(travel*i*dt)
    const s=frame(a,b,speed,{yaw:b.yaw+(flip?Math.PI:0),drift})
    if(judge.step(s).events.includes('wrongWay')) hits.push(i)
    a=b
  }
  return hits
}

test('两条主路两向按位移判逆行，原地转头、顺向滑移不报，逆向滑移满 0.75 秒报一次',()=>{
  for(const [,lane,x] of roads) for(const dir of [-1,1]) {
    const point=m=>lane(x+dir*m/5,dir,1)
    assert.deepEqual(trace(point,0,5,{flip:true}),[])
    assert.deepEqual(trace(point,5,5,{flip:true,drift:true}),[])
    assert.deepEqual(trace(point,-5,5,{drift:true}),[15])
    assert.deepEqual(trace(point,-5,5,{flip:true}),[15])
    assert.deepEqual(trace(point,-5,0,{flip:true}),[])
    assert.deepEqual(trace(point,5,-5,{flip:true}),[])
    assert.deepEqual(trace(point,-2,-2),[])
    assert.deepEqual(trace(point,-5,-5,{count:14}),[])
    assert.deepEqual(trace(point,-5,-5),[15])
  }
})

test('漂移时用道路纵向分量过滤斜向慢移及横穿',()=>{
  const {x,z,yaw}=laneAt(-120,1,2)
  const u=Math.sin(yaw),v=Math.cos(yaw)
  for(const [along,side] of [[2.6,2.1],[3.2,4.5]]) {
    const speed=Math.hypot(along,side)
    const point=m=>({x:x+m*(along*u+side*v)/(5*speed),z:z+m*(along*v-side*u)/(5*speed),yaw})
    assert.deepEqual(trace(point,-speed,speed,{flip:true,drift:true,count:16}),[])
  }
})

test('路口不累计逆行，两段短倒车被停车隔开时不合并',()=>{
  for(const [road,lane,x] of roads) for(const dir of [-1,1]) {
    const stop=road.stops.at(-1)
    assert.deepEqual(trace(m=>lane(stop.x+dir*m/5,dir,1),-5,5,{flip:true}),[])
    const point=m=>lane(x+dir*m/5,dir,1)
    const judge=makeRoadJudge()
    assert.deepEqual(trace(point,-5,-5,{count:14,judge}),[])
    const end=point(-3.5)
    assert.deepEqual(judge.step(frame(end,end,0)).events,[])
    assert.deepEqual(trace(m=>point(m-3.5),-5,-5,{count:15,judge}),[15])
  }
})

test('支路按各自车道切线识别逆向位移',()=>{
  for(const d of [-1,1]) for(const arm of arms(d)) for(const off of [-2,2]) {
    const dir=arm.direction || -Math.sign(off)
    const point=m=>{
      const [x,z]=armPoint(arm,d,16+m*d*dir,off)
      return {x:x/5,z:z/5,yaw:dir>0?0:Math.PI}
    }
    assert.deepEqual(trace(point,5,5,{flip:true,count:16}),[])
    assert.deepEqual(trace(point,-5,5,{count:16}),[15])
  }
})

test('普通单行段沿地图切线移动，原地改朝向不报',()=>{
  const road=ALL_ROADS.find(r=>r.oneway && r.name==='滨河皇岗立交' && r.pts.some(p=>p[0]===270.42))
  const i=road.pts.findIndex(p=>p[0]===270.42)
  const [a,b]=road.pts[i],[u,v]=road.pts[i+1]
  const yaw=Math.atan2(u-a,v-b)
  const point=m=>({x:(a+u)/2+Math.sin(yaw)*m/5,z:(b+v)/2+Math.cos(yaw)*m/5,yaw})
  assert.deepEqual(trace(point,0,5,{flip:true}),[])
  assert.deepEqual(trace(point,5,5),[])
  assert.deepEqual(trace(point,-5,5,{flip:true}),[15])
})

test('按模拟器长帧子步采样，正常滑行与逆向滑行独立计时',()=>{
  const judge=makeRoadJudge()
  for(const dir of [1,-1]) {
    judge.reset()
    const p=laneAt(-120,1,2)
    const v=createVehicleState({id:'car'},'car',p.x*5,p.z*5,p.yaw+(dir<0?Math.PI:0))
    v.bound=2000
    v.driving=true
    v.speed=8
    let a=p,elapsed=0
    const hits=[]
    for(let i=1;i<=8;i++) advanceVehicleFrame(v,.15,[],(car,step,now)=>{
      const b={x:car.x/5,z:car.z/5,yaw:car.yaw}
      elapsed+=step
      const result=judge.step(frame(a,b,car.speed,{dt:step,now}))
      if(result.events.includes('wrongWay')) hits.push(Math.round(elapsed*1000))
      a=b
    },i*150)
    assert.ok((a.x-p.x)*dir>1)
    assert.deepEqual(hits,dir>0?[]:[750])
  }
})
