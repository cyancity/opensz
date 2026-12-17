import test from 'node:test'
import assert from 'node:assert/strict'
import {trafficNetwork} from './trafficNetwork.js'
import {createFuhuaFlow} from './fuhuaQueue.js'
import {advanceTraffic,createContacts,bindTraffic,blockedByTraffic,waitForCrossing} from './mobileCollision.js'
import {trafficPose,clearObstacles,approachCrossing,yieldCrossing,WALK_GAP} from './trafficFlow.js'
import {crossingCue} from './trafficSignals.js'
import {streetWalk} from './streetApproaches.js'

const road=createFuhuaFlow().road
const noCollision=h=>assert.fail('不应撞击 '+h.speed)

test('普通横道等灯时不阻塞，绿灯带路，已在横道内仍有通行权',()=>{
  const network=trafficNetwork(),off=bindTraffic(network)
  try{
    const {flow}=network.routes[2]
    for(const row of flow.lanes) row.cars=[]
    for(const stop of road.stops)for(const w of stop.walks){
      const {x,z,source}=w,{north,south}=crossingCue(road,w,x,z,0)
      for(const side of [-1,1]){
        const p=[x,side>0?north-.1:south+.1],q=[x,side>0?south+.1:north-.1]
        for(const phase of [0,1,12,22,23,24,27,28,39,40,41]){
          const time=42-stop.offset+phase
          flow.time=time
          clearObstacles(flow)
          const green=streetWalk(source,time)==='green'
          if(green) assert.equal(source.color(time),'red')
          assert.equal(waitForCrossing(p,q),!green)
          assert.equal(yieldCrossing(flow,...p),false)
          approachCrossing(flow,p,{path:[q],index:0})
          assert.ok(flow.lanes.every(row=>row.walks.length===(green?1:0)))
          clearObstacles(flow)
          assert.ok(yieldCrossing(flow,x,z))
          for(const row of flow.lanes){
            const u=row.walks[0],lane=road.laneAt(u,row.dir,row.lane)
            assert.equal(road.crossingAt(lane.x,lane.z),w)
            assert.ok(Math.abs((u-x)*w.dx+(lane.z-z)*w.dz)<1e-6)
          }
        }
      }
    }
  } finally {off()}
})

test('真实普通车流带路连续走完四条横道、正反八次，不撞、不困在路中',()=>{
  for(const stop of road.stops)for(const w of stop.walks)for(const d of [-1,1]){
    const network=trafficNetwork(),off=bindTraffic(network)
    try{
      const {flow,contacts}=network.routes[2]
      const {north,south}=crossingCue(road,w,w.x,w.z,0)
      const at=z=>w.x-(z-w.z)*w.dz/w.dx
      const start=d>0?north-.7:south+.7,end=d>0?south+.7:north-.7
      const p=[at(start),start],route={path:[[at(end),end]],index:0}
      for(let i=1;i<=1550 && (end-p[1])*d>0;i++){
        advanceTraffic(flow,contacts,i*.05,.05,p,null,[],noCollision,0,route)
        if(waitForCrossing(p,route.path[0])) continue
        p[1]+=.038*d
        p[0]=at(p[1])
      }
      assert.ok((end-p[1])*d<=0,stop.name+' '+d)
    } finally {off()}
  }
})

test('两端四处横道，NPC 占道会让行，离开后车辆恢复',()=>{
  for(const stop of road.stops)for(const w of stop.walks)for(const dir of [-1,1]){
    const flow=createFuhuaFlow(), contacts=createContacts()
    const row=flow.lanes.find(r=>r.dir===dir),[car,lead]=row.cars
    const x=road.crossingX(w,dir),p=road.laneAt(x,dir,0)
    flow.lanes=[row]
    row.cars=[car,lead]
    car.x=x-dir*6
    lead.x=x+dir*30
    const green=stop.sources[0].primary?1:28
    const begin=42-stop.offset+green
    for(let i=1;i<=240;i++){
      advanceTraffic(flow,contacts,begin+i*.05,.05,null,null,[],noCollision,0,null,i<=120?[p]:[])
      if(i===120){
        assert.ok(car.v<.001)
        assert.ok((x-car.x)*dir>=car.half+WALK_GAP-1e-5)
      }
    }
    assert.ok((car.x-x)*dir>0,stop.name+' '+dir)
  }
})

test('打开存档先避开车身，随后贴近真实车体可被撞击，乘客状态撤销本地碰撞',()=>{
  for(const dir of [-1,1]){
    const flow=createFuhuaFlow(),contacts=createContacts(),off=bindTraffic(flow)
    try{
      const row=flow.lanes.find(q=>q.dir===dir)
      const car=row.cars.find(c=>Math.abs(c.x)<18)
      const {x,z}=trafficPose(car,dir,0,{})
      assert.ok(blockedByTraffic(x,z))
      advanceTraffic(flow,contacts,.05,.05,[x,z],null,[],noCollision)
      assert.ok(!blockedByTraffic(x,z))
      const point=trafficPose(car,dir,0,{})
      assert.ok(blockedByTraffic(point.x,point.z))
      advanceTraffic(flow,contacts,.1,.05,null,null,[],noCollision)
      assert.equal(contacts.ready,false)
      const p=road.laneAt(car.x+dir*(car.half+.16),dir,0)
      const hits=[]
      advanceTraffic(flow,contacts,.2,.1,[p.x,p.z],null,[],h=>hits.push(h))
      assert.equal(hits.length,1)
      assert.ok(!hits[0].driving && hits[0].vx*dir>8 && car.v===0 && car.brake)
    } finally {off()}
  }
})
