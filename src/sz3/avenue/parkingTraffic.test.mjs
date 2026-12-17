import test from 'node:test'
import assert from 'node:assert/strict'
import {SPAWN} from '../locations.js'
import {impactVehicle} from '../carCondition.js'
import {resolveVehicle} from '../collision/vehicleContact.js'
import {laneAt,signalAt} from './axis.js'
import {createFlow} from './trafficFlow.js'
import {advanceTraffic,bindTraffic,blockedByTraffic,createContacts} from './mobileCollision.js'
import {parkingNear} from './parking.js'

// Start 10.5 m behind the former drop-off point at 13 m/s. At the instant of
// the call there is no overlap. The next frames include boarding and waiting.
function pass(p,kind,dt){
  const flow=createFlow([],signalAt),contacts=createContacts()
  const row=flow.lanes.find(l=>l.dir===1&&l.lane===3)
  const car=row.cars.find(v=>v.kind===kind),lead=row.cars.find(v=>v.kind==='sedan')
  car.x=p.x-2.1
  car.v=car.cruise=2.6
  lead.x=p.x+70
  row.cars=[car,lead]
  flow.lanes=[row]
  const v={kind:'car',x:p.x*5,z:p.z*5,_px:p.x*5,_pz:p.z*5,_pyaw:p.yaw,
    yaw:p.yaw,speed:0,vx:0,vz:0,condition:100,impact:0}
  const unbind=bindTraffic(flow)
  try{
    for(const off of [-.52,0,.52]){
      assert.ok(!blockedByTraffic(p.x+off*Math.sin(p.yaw),p.z+off*Math.cos(p.yaw),.26))
    }
    for(let i=1;i<=Math.ceil(3/dt);i++){
      const driver=i===1?null:v
      advanceTraffic(flow,contacts,i*dt,dt,SPAWN,driver,[v],hit=>{
        assert.ok(hit.driving)
        impactVehicle(v,hit.closing,i*dt*1000)
      })
      if(driver)resolveVehicle(v,dt)
    }
    return {vehicle:v,passed:car.x>p.x+3}
  }finally{unbind()}
}

test('同一来车会撞损停在旧车道位置的汽车，路缘停车时出租与公交正常驶过',()=>{
  const old=pass(laneAt(-90,1,3),'taxi',.05)
  assert.ok(old.vehicle.condition<100&&old.vehicle.speed>0)
  const p=parkingNear(SPAWN,-1.05)
  for(const kind of ['taxi','bus'])for(const dt of [1/60,.05,.1]){
    const {vehicle:v,passed}=pass(p,kind,dt)
    assert.ok(passed)
    assert.equal(v.condition,100)
    assert.equal(v.speed,0)
    assert.ok(Math.hypot(v.x-p.x*5,v.z-p.z*5)<1e-6)
  }
})
