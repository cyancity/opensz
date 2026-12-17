import test from 'node:test'
import assert from 'node:assert/strict'
import {fuhuaRoad as road} from './fuhuaRoad.js'
import {trafficNetwork} from './trafficNetwork.js'
import {trafficPose,QUEUE_GAP,STOP_GAP} from './trafficFlow.js'
import {bindTraffic,advanceTraffic,trafficLanes} from './mobileCollision.js'
import {streetStops,crossingFraction} from '../roadRules/streetLights.js'
import {driveSweep,sweepAt} from '../collision/world.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {Y} from '../geo/surfaceLevels.js'
import {fuhuaPaint} from '../geo/fuhuaPaint.js'
import {stopLine} from './signalTiming.js'

const pos=(x,dir,offset)=>{
  const p=road.laneAt(x,dir,0)
  p.z+=dir*offset/Math.abs(Math.sin(p.yaw))
  return p
}

test('普通福华路双向首尾连续且不接入桥面，每 25cm 扫掠真实车宽与绕行净空',t=>{
  assert.ok(road.east*5<700 && road.west*5> -944 && (road.east-road.west)*5>1600)
  let samples=0
  for(const dir of [-1,1])for(const offset of [-.824,-.5,0,.5,.824]){
    let prev=null
    const stopHits=new Set()
    for(let m=road.west*5;m<=road.east*5;m+=.25){
      const p=pos(m/5,dir,offset)
      assert.ok(Math.sin(p.yaw)*dir>.98)
      if(prev){
        assert.ok(Math.hypot(prev.x-p.x,prev.z-p.z)<.052)
        assert.equal(driveSweep(prev.x,prev.z,p.x,p.z,.22),1,'路面 '+m)
        assert.equal(sweepAt(prev.x,prev.z,p.x,p.z,.22,.39,.39),1,'车顶 '+m)
        for(const s of streetStops){
          if(Math.abs(s.x-p.x)>6 || Math.abs(s.z-p.z)>6)continue
          const a=dir>0?prev:p,b=dir>0?p:prev
          if(crossingFraction(s,a.x,a.z,b.x,b.z)!==null)stopHits.add(s)
        }
      }
      for(const w of [-.22,0,.22]) {
        const x=p.x+w*Math.cos(p.yaw),z=p.z-w*Math.sin(p.yaw)
        assert.equal(streetFloorAt(x,z),Y.major,'实铺路面 '+m)
      }
      samples++
      prev=p
    }
    assert.equal(stopHits.size,2)
    for(const stop of road.stops) {
      const face=stop.sources[dir>0?0:1]
      assert.ok(stopHits.has(face))
      const at=road.laneAt(stopLine(stop,dir),dir,0)
      assert.ok(face.contains(at.x,at.z) && Math.abs(face.distance(at.x,at.z))<1e-7)
    }
  }
  t.diagnostic(samples+' 个实车位姿，双向各横穿两条同向白线')
})

test('四处来向五组实画虚线，车身正好位于相邻的两道虚线中间',()=>{
  const {dashes}=fuhuaPaint()
  for(const stop of road.stops) for(const dir of [-1,1]){
    const x=stopLine(stop,dir),pairs=new Map()
    for(const q of dashes){
      if(Math.abs(Math.sin(q.yaw))<.98 || (x-q.x)*dir<=0 || Math.abs(q.x-x)>16) continue
      const diff=q.z-road.laneAt(q.x,dir,0).z
      if(Math.abs(diff)>.6)continue
      if(!pairs.has(q.x))pairs.set(q.x,[])
      pairs.get(q.x).push(diff)
    }
    assert.equal(pairs.size,5)
    for(const [a,b] of pairs.values()) {
      assert.ok(Math.abs(a+b)<1e-6)
      assert.ok(Math.abs(a)>.36)
    }
  }
})

test('保留原两条大道，普通福华路只增加两排，共用同一批碰撞与渲染车体',t=>{
  const network=trafficNetwork()
  t.after(bindTraffic(network))
  assert.deepEqual(network.corridors.map(c=>c.flow.road.id),['shennan','fuhua'])
  assert.equal(network.routes.length,3)
  assert.equal(network.lanes.length,16)
  const rows=network.routes[2].flow.lanes
  assert.deepEqual(rows.map(r=>[r.dir,r.lane]),[[-1,0],[1,0]])
  assert.equal(trafficLanes(),network.lanes)
  for(const [k,row] of rows.entries()){
    assert.equal(network.lanes[14+k],row)
    assert.equal(row.road,road)
    assert.equal(row.road.groundY,Y.major)
    assert.ok(row.cars.length>=16 && row.cars.length<=24)
    for(const c of row.cars) {
      assert.equal(c.road,road)
      assert.notEqual(c.kind,'bus')
      assert.deepEqual(trafficPose(c,row.dir,0,{}),road.laneAt(c.x,row.dir,0))
    }
  }
})

function front(c,pose,face) {
  return face.distance(pose.x+c.half*Math.sin(pose.yaw),pose.z+c.half*Math.cos(pose.yaw))
}

test('真实普通路口四条停止线，逐车头核对相位、排队和放行，含降频帧',t=>{
  const {flow,contacts}=trafficNetwork().routes[2]
  const lanes=flow.lanes
  const wait=[0,0,0,0],pass=[0,0,0,0]
  let min=Infinity,wraps=0
  const begin=performance.now()
  for(let step=1,time=0;time<300;step++){
    const dt=step%103===0?.2:step%2?.05:1/30
    time+=dt
    advanceTraffic(flow,contacts,time,dt,null,null,[],()=>assert.fail())
    for(const [k,{dir,cars}] of lanes.entries()){
      for(const [i,c] of cars.entries()){
        const lead=cars[(i+1)%cars.length]
        const gap=((lead.x-c.x)*dir+flow.span)%flow.span-c.half-lead.half
        min=Math.min(min,gap)
        if(Math.abs(c.x-c.frameX)>1){wraps++;continue}
        for(const [j,stop] of road.stops.entries()){
          const d=stopLine(stop,dir)
          if(Math.abs(c.x-d)>1.3)continue
          const face=stop.sources[dir>0?0:1]
          const gap=(d-c.x)*dir-c.half
          if(face.color(time)==='red' && c.v<.01 && Math.abs(gap-STOP_GAP)<.01)wait[k*2+j]++
          const a=front(c,trafficPose(c,dir,0,{},c.frameX),face)
          const b=front(c,trafficPose(c,dir,0,{}),face)
          if(a>=0 && b<0){
            const crossed=time+dt*b/(a-b)
            assert.equal(face.color(crossed),'green',face.name+' '+dir+' '+crossed)
            pass[k*2+j]++
          }
        }
      }
    }
  }
  assert.ok(wraps>40 && min>=QUEUE_GAP-1e-6)
  assert.ok(wait.every(n=>n>20) && pass.every(n=>n>20))
  t.diagnostic('300 秒车头越线 '+pass.join('/')+'，红灯静候 '+wait.join('/')+
    '，最小间距 '+(min*5).toFixed(2)+'m，含断言耗时 '+Math.round(performance.now()-begin)+'ms')
})
