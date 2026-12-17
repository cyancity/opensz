import test from 'node:test'
import assert from 'node:assert/strict'
import {streetRig,dt} from '../qualityProbe/tests/streetRig.mjs'
import {trialBays} from '../avenue/parkingBays.js'
import {laneAt} from '../avenue/axis.js'
import {TRANSIT} from '../life/contracts.js'
import {createPilot} from './control.js'
import {planDrive,driveSignal} from './graph.js'
import {createFollower} from './follow.js'
import {clearance} from './clearance.js'

test('深南大道开阔主线连续巡航，切换模式不重置路线',async t=>{
  const rig=await streetRig(t)
  const car=rig.place(laneAt(-190,1,2)),end=laneAt(-100,1,3)
  const pilot=createPilot({plan:planDrive,follow:createFollower,sense:{signal:driveSignal,clearance},
    notify:()=>{},blocked:()=>false})
  assert.equal(pilot.getMode(),'active')
  pilot.setMode('comfort')
  assert.equal(pilot.start(car,rig.state(),{pos:[end.x,end.z]}),'')
  const path=pilot.path()
  const tick=()=>pilot.tick(car,dt,performance.now()/1000,rig.state(),{},{})
  tick()
  const comfort=car.controls.throttle
  assert.ok(comfort>0)
  pilot.setMode('active')
  tick()
  assert.ok(car.controls.throttle>1.7*comfort)
  assert.equal(pilot.path(),path)
  let longest=0,cruise=0
  for(let i=0;i<60*45&&pilot.owner();i++){
    tick()
    if(!pilot.owner())break
    rig.step(car.controls)
    assert.ok(car.speed*3.6<=60)
    cruise=car.speed*3.6>59.5&&!car.controls.brake?cruise+dt:0
    longest=Math.max(longest,cruise)
  }
  t.diagnostic('continuous cruise '+longest.toFixed(1)+' s')
  assert.ok(longest>20)
  assert.equal(pilot.owner(),undefined)
  const last=path.at(-1)
  assert.ok(Math.hypot(car.x-last.x*5,car.z-last.z*5)<.62)
  assert.equal(car.speed,0)
  assert.equal(rig.impacts.length,0)
  assert.equal(rig.state().money,1000)
})

// Exercise the production graph, road judge, gearbox, braking and static
// collision queries together. Live traffic is covered by the browser route.
for(const [bay,to] of [[2,'expo'],[2,'avenue'],[0,'avenue']]){
  test('hands-free street trip '+trialBays[bay].id+' → '+to,async t=>{
    const rig=await streetRig(t)
    const car=rig.place(trialBays[bay]),notes=[]
    const pilot=createPilot({plan:planDrive,follow:createFollower,sense:{signal:driveSignal,clearance},
      notify:text=>notes.push(text),blocked:()=>false})
    const dest=TRANSIT.find(p=>p.id===to)
    assert.equal(pilot.start(car,rig.state(),dest),'')
    const last=pilot.path().at(-1)
    const total=last.s
    const maxLimit=to==='avenue'?60:40
    let remaining=total,peak=0,cruise=0
    const seen=new Set()
    const keys={},axis={}
    for(let i=0;i<60*(90+total/5)&&pilot.owner();i++){
      pilot.tick(car,dt,performance.now()/1000,rig.state(),keys,axis)
      if(!pilot.owner())break
      const out=pilot.snapshot()
      seen.add(out.status)
      remaining=out.remaining
      rig.step(car.controls)
      peak=Math.max(peak,car.speed)
      if(car.speed*3.6>=maxLimit-1)cruise+=dt
    }
    const traveled=Math.round(total-remaining)
    const result=[...seen].join(',')+' after '+traveled+'/'+Math.round(total)+' m at '+
      (car.x/5).toFixed(2)+','+(car.z/5).toFixed(2)+' '+notes.join()
    t.diagnostic(result)
    assert.match(notes.at(-1)||'',/目的地/,result)
    assert.ok(Math.hypot(car.x-last.x*5,car.z-last.z*5)<.62)
    assert.equal(rig.impacts.length,0)
    assert.equal(rig.state().money,1000)
    assert.equal(car.condition,100)
    t.diagnostic('peak '+(peak*3.6).toFixed(2)+' km/h, near '+maxLimit+' for '+cruise.toFixed(1)+' s')
    assert.ok(peak*3.6<=maxLimit && cruise>.4)
    assert.equal(car.speed,0)
  })
}
