import test from 'node:test'
import assert from 'node:assert/strict'
import { laneAt, STOPS, signalAt } from '../avenue/axis.js'
import { fuhuaLane } from '../avenue/fuhuaTraffic.js'
import { roadSignals, fuhuaSignal, arms, armPoint } from '../geo/CoreStreets/layout.js'
import { ALL_ROADS } from '../streetData.js'
import { makeRoadJudge } from './sensor.js'

function sample(p,extra={}) {
  return {prevX:p.x,prevZ:p.z,...p,speed:9,dt:.1,minute:600,day:6,now:5000,
    nearPeople:false,drift:false,...extra}
}
function repeat(j,s,n=10) {
  const events=[]
  for (let i=0;i<n;i++) events.push(...j.step({...s,now:s.now+i*s.dt*1000}).events)
  return events
}

// Moving violations need a trajectory. Rotating a stationary car (or
// restoring an old nonzero speed sample) cannot establish travel direction.
function travel(j,s,n=10) {
  const events=[]
  const dx=Math.sin(s.yaw)*s.speed*s.dt/5, dz=Math.cos(s.yaw)*s.speed*s.dt/5
  for(let i=0;i<n;i++) {
    events.push(...j.step({...s,prevX:s.x+i*dx,prevZ:s.z+i*dz,
      x:s.x+(i+1)*dx,z:s.z+(i+1)*dz,now:s.now+i*s.dt*1000}).events)
  }
  return events
}

test('两条主线双向限速严格超过 120% 才报，跨日及小幅抖动不重报',()=>{
  for (const [lane,x,limit] of [[laneAt,-120,60],[fuhuaLane,0,40]]) {
    for (const d of [-1,1]) {
      const j=makeRoadJudge(),s=sample(lane(x,d,1),{speed:limit*1.2/3.6})
      assert.equal(j.step(s).limitKmh,limit)
      assert.deepEqual(j.step(s).events,[])
      const fast={...s,speed:s.speed+.01}
      assert.deepEqual(repeat(j,fast),['speeding'])
      j.step(s)
      assert.deepEqual(repeat(j,{...fast,day:1,minute:1020}),[])
      repeat(j,s)
      assert.deepEqual(j.step(fast).events,['speeding'])
      j.reset()
      assert.deepEqual(j.step(fast).events,['speeding'])
    }
  }
})

test('逆行按行进方向持续计时，短时转向、慢倒、路口及车头反向倒回不报',()=>{
  for (const d of [-1,1]) for (const p of [laneAt(-120,d,2),fuhuaLane(0,d,1)]) {
    const j=makeRoadJudge(),s=sample(p),wrong={...s,yaw:s.yaw+Math.PI}
    assert.deepEqual(repeat(j,wrong),[])
    assert.deepEqual(travel(j,wrong,5),[])
    assert.deepEqual(repeat(j,s),[])
    assert.deepEqual(travel(j,{...s,speed:-2}),[])
    assert.deepEqual(travel(j,{...wrong,speed:-5}),[])
    assert.deepEqual(travel(j,{...wrong,speed:5,dt:.05},36),['wrongWay'])
    j.reset()
    assert.deepEqual(travel(j,{...s,speed:-6}),['wrongWay'])
  }
  for (const p of [laneAt(STOPS[4].x,1,2),fuhuaLane(roadSignals[0].x,1,1)]) {
    assert.deepEqual(travel(makeRoadJudge(),sample(p,{yaw:p.yaw+Math.PI,speed:4})),[])
  }
})

test('精修支路单双向按地图行驶，普通单行段无虚构限速',()=>{
  for (const d of [-1,1]) for (const j of arms(d)) {
    for (const off of [-2,2]) {
      const [x,z]=armPoint(j,d,16,off).map(n=>n/5)
      const direction=j.direction || -Math.sign(off)
      const good=sample({x,z,yaw:direction>0?0:Math.PI},{speed:6})
      const judge=makeRoadJudge()
      assert.equal(judge.step(good).limitKmh,30)
      assert.deepEqual(repeat(judge,good),[])
      assert.deepEqual(repeat(judge,{...good,yaw:good.yaw+Math.PI}),[])
      assert.deepEqual(travel(judge,{...good,yaw:good.yaw+Math.PI}),['wrongWay'])
    }
  }
  const line=ALL_ROADS.find(r=>r.oneway && r.name==='滨河皇岗立交' && r.pts.some(p=>p[0]===270.42))
  const i=line.pts.findIndex(p=>p[0]===270.42)
  const [a,b]=line.pts[i], [u,v]=line.pts[i+1]
  const s=sample({x:(a+u)/2,z:(b+v)/2,yaw:Math.atan2(u-a,v-b)},{speed:45})
  const j=makeRoadJudge()
  assert.equal(j.step(s).limitKmh,0)
  assert.deepEqual(repeat(j,s),[])
  assert.deepEqual(repeat(j,{...s,yaw:s.yaw+Math.PI}),[])
  assert.deepEqual(travel(j,{...s,yaw:s.yaw+Math.PI,speed:5}),['wrongWay'])
})

test('只有人群附近高速漂移上报，同一行为只记一次，实例独立',()=>{
  const a=makeRoadJudge(),b=makeRoadJudge()
  const s=sample(laneAt(-120,1,2),{speed:14,nearPeople:true,drift:true})
  for(const change of [{speed:6},{nearPeople:false},{drift:false}]) {
    assert.deepEqual(repeat(a,{...s,...change}),[])
  }
  assert.deepEqual(repeat(a,s,50),['drift'])
  assert.deepEqual(repeat(b,s),['drift'])
  repeat(a,{...s,drift:false})
  assert.deepEqual(a.step(s).events,['drift'])
})

test('九个有相位的节点，两向停止线、米制距离、非执法时段及越线去重',()=>{
  for (const [stops,lane,color,period] of [[STOPS,laneAt,signalAt,42],[roadSignals,fuhuaLane,fuhuaSignal,36]]) {
    for (const stop of stops) for (const d of [-1,1]) {
      const line=stop.x-d*stop.half
      const from=lane(line-d*.2,d,1),to=lane(line+d*.2,d,1)
      for (const phase of [12,25,30]) {
        const j=makeRoadJudge(),now=(period+phase-stop.offset)*1000
        const red=color(stop,now/1000)==='red'
        const s=sample(from,{now})
        const approach=j.step(s)
        assert.equal(approach.redAhead,red)
        assert.ok(Math.abs(approach.signalDistanceM-1)<1e-8)
        assert.deepEqual(approach.events,[])
        const stopped=j.step({...s,...lane(line,d,1),speed:0})
        assert.equal(stopped.signalDistanceM,0)
        assert.equal(stopped.redAhead,red)
        assert.deepEqual(stopped.events,[])
        const cross={...s,...to}
        assert.deepEqual(j.step(cross).events,red?['red']:[],stop.name)
        assert.deepEqual(j.step(cross).events,[])
        j.reset()
        assert.deepEqual(j.step({...cross,speed:-3}).events,[])
        assert.deepEqual(j.step({...cross,yaw:0}).events,[])
        assert.deepEqual(j.step({...cross,now:undefined}).events,[])
      }
    }
  }
})

test('黄转红按实际越线时刻判断，停在线上不算闯灯',()=>{
  const stop=STOPS[4],line=stop.x-stop.half
  const now=(42+27-stop.offset)*1000+25
  const j=makeRoadJudge()
  const s=sample(laneAt(line-.1,1,1),{now})
  assert.deepEqual(j.step({...s,...laneAt(line+.1,1,1)}).events,[])
  j.reset()
  assert.deepEqual(j.step({...s,...laneAt(line,1,1)}).events,[])
  assert.deepEqual(j.step({...s,prevX:line,...laneAt(line+.1,1,1),now:now+150}).events,['red'])
})

test('地图步行路仅报进入，未知路及大跨度重定位不触发虚假事件',()=>{
  const j=makeRoadJudge()
  const foot=sample({x:-105.06,z:130.28,yaw:1},{prevX:-105.36,prevZ:130.08})
  const entered=j.step(foot)
  assert.equal(entered.barrier,null)
  assert.deepEqual(entered.events,['sidewalk'])
  j.reset()
  assert.deepEqual(j.step({...foot,prevX:foot.x,prevZ:foot.z}).events,[])
  const unknown=sample({x:-1178,z:238,yaw:1},{speed:65})
  assert.deepEqual(j.step(unknown),{
    events:[],barrier:null,limitKmh:0,redAhead:false,signalDistanceM:Infinity,
  })
  const jump=sample(laneAt(-120,1,1),{prevX:0,prevZ:-45})
  assert.deepEqual(j.step(jump).events,[])
  assert.equal(j.step(jump).barrier,null)
})
