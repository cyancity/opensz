import test from 'node:test'
import assert from 'node:assert/strict'
import { createVehicleState, advanceVehicleFrame } from '../../drive/physics.js'
import { XMIN, XMAX, ZMIN, ZMAX } from '../../maps/streetGrid.js'
import { trialBays } from '../avenue/parkingBays.js'
import { laneAt } from '../avenue/axis.js'
import { advanceTraffic, bindTraffic, createContacts } from '../avenue/mobileCollision.js'
import { avenue } from '../avenue/trafficSignals.js'
import { createFlow, stepFlow, SHENNAN, TYPES } from '../avenue/trafficFlow.js'
import { clearance } from './clearance.js'
import { createFollower } from './follow.js'
import { planDrive, driveSignal } from './graph.js'

// Eastbound departure from the innermost lane. The capture records the
// player's pose, not the flow clock. Vary the phase of the entire corridor.
const start=laneAt(-646/5,1,0)
const route=planDrive({...start,heading:start.yaw},laneAt(146,1,3))

function departure(t,hz,warm) {
  const dt=1/hz, flow=createFlow(avenue.stops,avenue.color)
  const contacts=createContacts(), follow=createFollower(route)
  const v=createVehicleState(trialBays[0],'car',start.x*5,start.z*5,start.yaw)
  v.driving=true
  v.bound={xmin:(XMIN+4)*5,xmax:(XMAX-4)*5,zmin:(ZMIN+4)*5,zmax:(ZMAX-4)*5}
  t.after(bindTraffic(flow))
  for(let i=0;i<warm;i++) stepFlow(flow,i*dt,dt)
  let firstBrake, peak=0, impact=false
  for(let i=0;i<16*hz;i++) {
    const time=(warm+i)*dt
    const out=follow.step(v,dt,time,{clearance,signal:driveSignal})
    assert.notEqual(out.status,'lost')
    v.controls=out.controls
    if(v.controls.brake>0) firstBrake??={time:i*dt,pressure:v.controls.brake}
    advanceVehicleFrame(v,dt,[])
    advanceTraffic(flow,contacts,time,dt,null,v,[v],()=>{impact=true})
    if(impact || contacts.best.t<Infinity) {
      assert.fail(`${contacts.best.car.kind} contact at ${(i*dt).toFixed(2)}s, ${v.x.toFixed(2)}, ${v.z.toFixed(2)}, brake ${firstBrake?.time}`)
    }
    peak=Math.max(peak,v.speed)
    if(out.s>40) {
      const goal=laneAt(v.x/5,1,2)
      assert.ok(Math.abs(goal.z*5-v.z)<.45)
      assert.ok(peak>4.8)
      assert.ok(firstBrake?.time<2 && firstBrake.pressure<.5,'start yielding without emergency braking')
      t.diagnostic(`40 m in ${(i*dt).toFixed(2)}s, first brake ${firstBrake.time.toFixed(2)}s at ${firstBrake.pressure.toFixed(3)}`)
      return
    }
  }
  assert.fail(`merge stalled at ${v.x}, ${v.z}`)
}

for(const hz of [60,30]) for(const seconds of [2.5,2.4]) {
  test(`深南大道东行起步跨两车道，让过右后方来车后继续行驶 ${hz} Hz 预热 ${seconds}s`,t=>departure(t,hz,hz*seconds))
}

for(const [dir,lane] of [[1,0],[-1,2]]) {
  test(`深南大道${dir>0?'向右':'向左'}并线时检查后方，直行和后车已让开时放行`,t=>{
    const p=laneAt(start.x,dir,lane)
    const v=createVehicleState(trialBays[0],'car',p.x*5,p.z*5,p.yaw)
    const car={kind:'sedan',scale:1,half:TYPES.sedan.length/10,x:p.x-dir*1.6,v:3}
    t.after(bindTraffic({lanes:[{dir,road:SHENNAN,lane:1,cars:[car]}]}))
    function gap(target) {
      const end=laneAt(p.x+dir*3,dir,target)
      const s=Math.hypot(end.x-p.x,end.z-p.z)*5
      return clearance(v,[{...p,s:0},{...end,s}],0,35)
    }
    // No turn metadata. Sense the actual path even at a standing start.
    const stopped=gap(1)
    assert.ok(stopped>0 && stopped<5)
    v.speed=5
    assert.ok(gap(1)<5)
    assert.equal(gap(lane),Infinity)
    car.x=p.x-dir*5
    assert.equal(gap(1),Infinity)
    car.x=p.x-dir*.8
    car.v=1
    v.speed=8
    assert.equal(gap(1),Infinity)
  })
}
