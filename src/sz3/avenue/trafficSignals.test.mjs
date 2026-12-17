import test from 'node:test'
import assert from 'node:assert/strict'
import { trafficNetwork } from './trafficNetwork.js'
import { stepFlow, STOP_GAP, WALK_GAP, approachCrossing, clearObstacles, yieldCrossing } from './trafficFlow.js'
import { advanceTraffic, bindTraffic, createContacts, waitForCrossing } from './mobileCollision.js'
import { avenue, fuhua, crossingCue, signalArms, signalSnapshot } from './trafficSignals.js'
import { stopLine, phaseSeconds, walkColor, armColor } from './signalTiming.js'
import { crossings, medianZ } from '../geo/CoreStreets/layout.js'
import { makeRoadJudge } from '../roadRules/sensor.js'

const config=flow=>flow.road.id==='shennan'?avenue:fuhua
const at=(flow,stop,phase)=>config(flow).period-stop.offset+phase

test('DEV 快照覆盖全部入口并返回独立的米制读数',()=>{
  const network=trafficNetwork()
  const rows=network.corridors.flatMap(({flow})=>signalSnapshot(flow))
  assert.equal(rows.length,18)
  assert.equal(rows.filter(r=>r.arm).length,14)
  for(const row of rows) {
    assert.ok(Number.isFinite(row.gapM) && row.gapM>=0)
    assert.ok(row.kmh>0)
    if(row.motor!=='red') assert.equal(row.walk,'red')
  }
  rows[0].stop=''
  assert.ok(signalSnapshot(network.corridors[0].flow)[0].stop)
})

test('九个路口逐车道实跑四轮，按车头越过实线验绿灯，红灯有停车队列',()=>{
  let checked=0
  for(const {flow} of trafficNetwork().corridors) {
    const {stops,period}=config(flow)
    const stats=flow.lanes.map(({dir,lane})=>stops.map(stop=>({
      stop,line:stopLine(stop,dir),key:stop.name+'/'+dir+'/'+lane,pass:0,wait:0,
    })))
    const dt=.05
    for(let i=1;i<=period*80;i++) {
      const time=i*dt
      stepFlow(flow,time,dt)
      for(let r=0;r<flow.lanes.length;r++) {
        const {cars,dir}=flow.lanes[r]
        for(const car of cars) {
          if(Math.abs(car.x-car.frameX)>1) continue
          for(const s of stats[r]) {
            const gap=(s.line-car.x)*dir-car.half
            if(gap>1 || gap< -1) continue
            if(Math.abs(gap-STOP_GAP)<.001 && car.v<.001 && flow.signalAt(s.stop,time)==='red') s.wait++
            const old=(s.line-car.frameX)*dir-car.half
            if(old>=0 && gap<0) {
              const when=time+dt*gap/(old-gap)
              assert.equal(flow.signalAt(s.stop,when),'green',s.key+' @ '+when)
              s.pass++
            }
          }
        }
      }
    }
    for(const s of stats.flat()) {
      assert.ok(s.pass>0 && s.wait>0,s.key+' pass='+s.pass+' wait='+s.wait)
      checked++
    }
  }
  assert.equal(checked,68)
})

test('九个路口双向，预留距离内遇黄红不越线，已入路口继续清空，绿灯恢复',()=>{
  for(const {flow} of trafficNetwork().corridors) {
    const rows=flow.lanes.filter(r=>r.lane===0)
    for(const row of rows) {
      const {dir,cars}=row
      const [car,lead]=cars
      flow.lanes=[row]
      row.cars=[car,lead]
      for(const {stop} of flow.lights) {
        const line=stopLine(stop,dir)
        for(const phase of [25,30,5]) for(const gap of [.08,-.08]) {
          car.x=line-dir*(car.half+gap)
          lead.x=line+dir*14
          car.v=2
          const start=car.x
          stepFlow(flow,at(flow,stop,phase),.31)
          if(phase>=25 && gap>0) {
            assert.equal(car.x,start,stop.name)
            assert.equal(car.v,0)
          } else assert.ok((car.x-start)*dir>0,stop.name)
        }
      }
    }
  }
})

test('18 条主横道两端按灯起步，候灯不锁车，行人未走完时变灯仍让行',()=>{
  const network=trafficNetwork(), release=bindTraffic(network)
  let checked=0
  try {
    for(const {flow} of network.corridors) {
      const {road}=flow
      for(const row of flow.lanes) row.cars=[]
      for(const {stop} of flow.lights) for(const sign of [-1,1]) {
        const walk=road.id==='shennan'?stop.x+sign*(stop.half-.57):
          crossings.find(c=>Math.abs(c.atOffset(0)/5-stopLine(stop,-sign))<2.2)
        assert.ok(walk,stop.name)
        const x=typeof walk==='number'?walk:walk.atOffset(0)/5
        const {north,south}=crossingCue(road,walk,x,0,0)
        for(const d of [-1,1]) {
          const begin=d>0?north-.1:south+.1, end=d>0?south+.1:north-.1
          const pos=[road.crossingX(walk,-d,2),begin],target=[road.crossingX(walk,d,2),end]
          const route={path:[target],index:0}
          for(const phase of [10,25,27.5,29,config(flow).period-1]) {
            clearObstacles(flow)
            flow.time=at(flow,stop,phase)
            const curb=[pos[0],begin+d*.04]
            assert.equal(waitForCrossing(pos,curb),false)
            approachCrossing(flow,pos,{path:[curb],index:0})
            assert.ok(flow.lanes.every(r=>r.walks.length===0))
            assert.equal(waitForCrossing(pos,target),phase!==29,stop.name)
            approachCrossing(flow,pos,route)
            assert.ok(flow.lanes.every(r=>r.walks.length===(phase===29?1:0)),stop.name)
          }
          const middle=[x,(north+south)/2]
          flow.time=at(flow,stop,3)
          assert.equal(waitForCrossing(middle,target),false)
          assert.ok(yieldCrossing(flow,...middle))
          assert.ok(flow.lanes.every(r=>r.walks[0]===road.crossingX(walk,r.dir,r.lane)))
          checked++
        }
      }
    }
  } finally { release() }
  assert.equal(checked,36)
})

test('两条道路的 NPC 避让在横道内停留的行人，离开后恢复通行',()=>{
  for(const {flow} of trafficNetwork().corridors) {
    const {road}=flow, {stop}=flow.lights[0]
    const row=flow.lanes[0], [car,lead]=row.cars
    flow.lanes=[row]
    row.cars=[car,lead]
    const x=road.id==='shennan'?stop.x+stop.half-.57:crossings[1].atOffset(0)/5
    const z=road.laneAt(x,row.dir,row.lane).z
    const u=road.crossingX(road.crossingAt(x,z),row.dir,row.lane)
    car.x=u+6
    lead.x=u-20
    car.v=2
    for(let k=1;k<=240;k++) {
      clearObstacles(flow)
      if(k<=160) yieldCrossing(flow,x,z)
      stepFlow(flow,at(flow,stop,1+k*.05),.05)
      if(k===160) {
        assert.ok(Math.abs(car.x-u-car.half-WALK_GAP)<.001)
        assert.ok(car.v<.001)
      }
    }
    assert.ok(car.x<u)
  }
})

test('36 个方向带路过街，含中心五路折线，不被近场实车流撞击或堵死',()=>{
  for(const {flow} of trafficNetwork().corridors) {
    const {road}=flow, core=road.id==='fuhua'
    const unbind=bindTraffic(flow)
    const initial=flow.lanes.map(row=>row.cars)
    try {
      for(const {stop} of flow.lights) for(const sign of [-1,1]) for(const d of [-1,1]) {
        const walk=core?crossings.find(c=>Math.abs(c.atOffset(0)/5-stopLine(stop,-sign))<2.2)
          :stop.x+sign*(stop.half-.57)
        const x=core?walk.atOffset(0)/5:walk
        const {north,south}=crossingCue(road,walk,x,0,0)
        const xAt=z=>core?walk.atOffset(5*z-medianZ(x*5))/5:x
        const begin=d>0?north-.7:south+.7, end=d>0?south+.7:north-.7
        const player=[xAt(begin),begin], route={path:[[xAt(end),end]],index:0}
        const contacts=createContacts()
        flow.lanes.forEach((row,i)=>{
          row.cars=initial[i].filter(car=>Math.abs(car.x-x)<45).map(car=>({...car}))
        })
        for(let i=1;i<=1150;i++) {
          advanceTraffic(flow,contacts,i*.05,.05,player,null,[],()=>assert.fail(stop.name),0,route)
          if(waitForCrossing(player,route.path[0])) continue
          player[1]+=.045*d
          player[0]=xAt(player[1])
          if((player[1]-end)*d>0) break
        }
        assert.ok((player[1]-end)*d>=0,stop.name)
      }
    } finally { unbind() }
  }
})

test('所有支路与主路相位互斥，支路按实际停止线测距、判红及去重',()=>{
  assert.equal(signalArms.length,14)
  for(const arm of signalArms) {
    const {stop,period,dir}=arm
    const judge=makeRoadJudge()
    for(let t=0;t<period;t+=.25) {
      const p=phaseSeconds(stop,t,period)
      if((period===42?avenue:fuhua).color(stop,t)!=='red') {
        assert.equal(armColor(p,period),'red')
        assert.equal(walkColor(p,period),'red')
      }
    }
    const x=arm.x+arm.ux*arm.length*.5,z=arm.z+arm.uz*arm.length*.5
    for(const phase of [10,29,period-2]) {
      judge.reset()
      const s={x,prevX:x,z:z-dir*.2,prevZ:z-dir*.2,yaw:dir>0?0:Math.PI,
        dt:.1,speed:6,now:(period-stop.offset+phase)*1000}
      const approach=judge.step(s)
      assert.ok(Math.abs(approach.signalDistanceM-arm.ux)<1e-6,stop.name)
      assert.equal(approach.redAhead,phase===10)
      const cross={...s,z:z+dir*.2}
      assert.deepEqual(judge.step(cross).events,phase===10?['red']:[],stop.name)
      assert.deepEqual(judge.step(cross).events,[])
      judge.reset()
      assert.deepEqual(judge.step({...cross,speed:-2}).events,[])
    }
  }
})
