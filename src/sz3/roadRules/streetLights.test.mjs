import test from 'node:test'
import assert from 'node:assert/strict'
import {makeRoadJudge} from './sensor.js'
import {streetStops} from './streetLights.js'
import {updateAssist} from '../motoring/assist.js'
import {steering} from '../touch/input.js'
import {createVehicleState,stepVehicle} from '../../drive/physics.js'
import {STREET_PERIOD} from '../avenue/streetApproaches.js'

const clock=(s,phase)=>(STREET_PERIOD-s.offset+phase)*1000
function frame(s,from,to,phase,side=0) {
  return {
    x:s.x-to*s.fx-s.fz*side,z:s.z-to*s.fz+s.fx*side,
    prevX:s.x-from*s.fx-s.fz*side,prevZ:s.z-from*s.fz+s.fx*side,
    yaw:Math.atan2(s.fx,s.fz),speed:8,dt:.05,now:clock(s,phase),
  }
}
const central=streetStops.find(s=>s.primary && s.name.includes('金田路') && s.name.includes('福华路'))

test('all ordinary approaches report distance and red crossings at three lateral positions in six phases', t => {
  const judge=makeRoadJudge()
  let checks=0
  for (const s of streetStops) for (const phase of [3,24.5,27.5,30,39.5,41.5]) {
    const red=s.primary ? phase>=27 : phase<28 || phase>=41
    for (const side of [0,-.4*s.length,.4*s.length]) {
      judge.reset()
      const before=judge.step(frame(s,.41,.4,phase,side))
      const after=judge.step(frame(s,.04,-.04,phase,side))
      assert.ok(Math.abs(before.signalDistanceM-2)<1e-6,s.name)
      assert.equal(before.redAhead,red,s.name)
      assert.equal(before.barrier,null,s.name)
      assert.equal(after.barrier,null,s.name)
      assert.deepEqual(before.events,[],s.name)
      assert.deepEqual(after.events,red ? ['red'] : [],s.name)
      checks++
    }
  }
  assert.ok(checks>0)
  t.diagnostic(streetStops.length+' active directions, '+checks+' complete approach and crossing checks')
})

test('an actual red crossing latches once, zero corrections, rollback, teleports and adjacent lanes do not count', () => {
  const j=makeRoadJudge(),s=central
  const cross=frame(s,.04,-.04,30)
  for (const q of [
    {...cross,speed:0},{...cross,dt:0},{...cross,speed:-2},{...cross,now:NaN},
    {...cross,yaw:cross.yaw+Math.PI},frame(s,-.02,.04,30),frame(s,13,-.05,30),
    frame(s,.04,-.04,30,s.length/2+.02),frame(s,.04,-.04,30,-s.length/2-.02),
  ]) {
    j.reset()
    assert.ok(!j.step(q).events.includes('red'))
  }
  j.reset()
  const stopped=j.step({...frame(s,1,1,30),speed:0})
  assert.ok(stopped.redAhead && Math.abs(stopped.signalDistanceM-5)<1e-6)
  assert.deepEqual(j.step(cross).events,['red'])
  j.step({...frame(s,-.04,.04,30),speed:-1})
  assert.deepEqual(j.step(cross).events,[])
  j.reset()
  assert.deepEqual(j.step(cross).events,['red'])
})

test('red is sampled at the actual crossing inside a long frame, not at its end', () => {
  const j=makeRoadJudge(),s=central
  assert.deepEqual(j.step({...frame(s,.04,-.04,27.03),dt:.1}).events,[])
  assert.deepEqual(j.step({...frame(s,.04,-.04,42.03),dt:.1}).events,['red'])
})

test('one-hand held crawl stops its bumper at a red ordinary street light, then moves only on green', () => {
  const s=central,j=makeRoadJudge(),dt=1/60
  const start=frame(s,1.3,1.3,28),v=createVehicleState({id:'city-hatch'},'car',start.x*5,start.z*5,start.yaw)
  Object.assign(v,{bound:5000,driving:true,groundY:.061})
  const previous={...steering}
  updateAssist(null)
  try {
    steering.assist=steering.active=true
    let r=j.step({...start,speed:0})
    assert.equal(r.limitKmh,0)
    let stopped=false,passed=false
    for (let i=1;i<=60*20;i++) {
      const prevX=v.x/5,prevZ=v.z/5
      steering.axis=i%2 ? .03 : -.03
      updateAssist(v,dt,r,{})
      stepVehicle(v,dt,[])
      const now=start.now+dt*i*1000
      r=j.step({x:v.x/5,z:v.z/5,prevX,prevZ,yaw:v.yaw,speed:v.speed,dt,now})
      assert.ok(!r.events.includes('red'))
      const ahead=s.distance(v.x/5,v.z/5)*5
      if (s.color(now/1000)==='red') {
        assert.ok(ahead>v.spec.length/2)
        if (i>300 && ahead<4 && !v.speed && v.hold) stopped=true
      } else if (ahead<0) {
        passed=true
        break
      }
    }
    assert.ok(stopped && passed)
  } finally {
    Object.assign(steering,previous)
    updateAssist(null)
  }
})
