import test from 'node:test'
import assert from 'node:assert/strict'
import {streetRig,dt} from '../qualityProbe/tests/streetRig.mjs'
import {createLanes} from './lanes.js'
import {planDrive,driveSignal} from './graph.js'
import {createFollower} from './follow.js'
import {clearance} from './clearance.js'
import {streetStops,crossingFraction} from '../roadRules/streetLights.js'
import {STREET_PERIOD} from '../avenue/streetApproaches.js'
import {trafficNetwork} from '../avenue/trafficNetwork.js'

function throughRoutes() {
  const plans=[]
  for (const l of createLanes()) for (const stop of streetStops) {
    const t=l.project(stop)
    if (t<l.min || t>l.max || (l.h?stop.fx:stop.fz)*l.d < .85) continue
    const a=l.at(t-2),b=l.at(t+2)
    if (crossingFraction(stop,a.x,a.z,b.x,b.z)===null) continue
    const start=l.at(t-9),end=l.at(t+16)
    start.heading=Math.atan2(a.x-start.x,a.z-start.z)
    const route=planDrive(start,end)
    plans.push({start,route,stop,l})
  }
  return plans
}

test('Fuhua Road crosses both ordinary junctions in every direction, including split Yitian', () => {
  const list=throughRoutes()
  for (const street of ['金田路','益田路']) {
    const arms=list.filter(p=>p.stop.name.includes(street) && p.stop.name.includes('福华路'))
    assert.equal(arms.length,4)
    for (const {route,stop,l} of arms) {
      const marks=route.points.filter(p=>p.signal)
      assert.equal(marks.length,1)
      const point=marks[0]
      assert.equal(point.signal.main,'street')
      assert.equal(point.signal.stop,stop)
      assert.ok(Math.abs(stop.distance(point.x,point.z))<1e-7)
      assert.ok(stop.contains(point.x,point.z))
      assert.ok(l.gaps.some(([x,r])=>Math.abs(x-l.project(point))<r))
      const copy=structuredClone(point.signal)
      for (let t=0;t<STREET_PERIOD;t+=.5) {
        assert.equal(driveSignal(point.signal,t),stop.color(t))
        assert.equal(driveSignal(copy,t),stop.color(t))
      }
    }
  }
})

test('actual follower and street session stop short, hold, move on green and finish without an offence', async t => {
  const rig=await streetRig(t)
  for (const {start,route,stop,l} of throughRoutes()) {
    const phase=stop.primary ? 28 : 13
    const skip=(phase-stop.offset-performance.now()/1000+STREET_PERIOD*100)%STREET_PERIOD
    const spawn={...start,yaw:start.heading}
    rig.park(rig.place(spawn),skip*1000)
    const v=rig.place(spawn)
    v.autoDriving=true
    const sense={signal:driveSignal,clearance}
    const follower=createFollower(route)
    let wait=0,crossed=false,done=false
    const message=stop.name+' '+l.name+' '+l.d
    for (let n=0;n<60*48;n++) {
      const time=performance.now()/1000, out=follower.step(v,dt,time,sense)
      if (out.status==='arrived') {done=true;break}
      assert.notEqual(out.status,'lost',message)
      const r=rig.step(out.controls)
      const d=stop.distance(v.x/5,v.z/5)*5
      if (out.status==='red' && !v.speed && d<6) {
        const now=performance.now()/1000
        assert.ok(d>v.spec.length/2,message+' nose over line')
        assert.equal(r?.redAhead,stop.color(now)==='red',message+' '+JSON.stringify({d,now,r}))
        assert.ok(Math.abs(d-r.signalDistanceM)<1e-5,message)
        if (r.redAhead) wait++
      }
      if (!crossed && d<0) {
        assert.equal(stop.color(time),'green',message)
        crossed=true
      }
    }
    assert.ok(wait>30 && crossed && done,message+' '+JSON.stringify({wait,crossed,done}))
    assert.equal(v.condition,100)
    assert.equal(rig.state().money,1000)
    assert.equal(rig.impacts.length,0)
  }
})

test('the two simulated traffic corridors never cross an independent ordinary stop line', () => {
  const {corridors}=trafficNetwork()
  for (const {flow} of corridors) {
    const {road}=flow
    let samples=0
    for (const s of streetStops) for (let i=-4;i<=4;i++) {
      const x=s.x-s.fz*s.length*i/8, z=s.z+s.fx*s.length*i/8
      if (x<road.west || x>road.east) continue
      for (const {lane,dir} of flow.lanes) {
        const p=road.laneAt(x,dir,lane)
        assert.ok(Math.abs(z-p.z)>1,road.id+' '+s.name)
        samples++
      }
    }
    assert.ok(samples>0)
  }
})
