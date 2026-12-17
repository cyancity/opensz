import test from 'node:test'
import assert from 'node:assert/strict'
import {seatAction,personNearby,nearbyActions} from './nearby.js'
import {bindPedestrians} from '../avatar/crowdMotion.js'
import {benches} from '../avatar/seats.js'
import {gesturePose} from '../avatar/gestures.js'

test('show all matching actions without offering unavailable cars or fallen NPCs',t=>{
  const place=benches.find(b=>b.name==='福田站')
  const offset=d=>[place.x+d*Math.sin(place.yaw),place.z+d*Math.cos(place.yaw)]
  const pos=offset(.2)
  const walker={placed:true,x:pos[0]+.8,z:pos[1]}
  t.after(bindPedestrians({active:1,walkers:[walker]}))
  const car={condition:0,repairAt:performance.now()+24000}
  const state={pos,nearVehicle:'试驾车',nearVehicleState:car}
  const result=nearbyActions(state,true)
  assert.equal(result.seat,'坐下')
  assert.equal(result.person,true)
  assert.equal(result.vehicle,true)
  assert.ok(result.seconds>0&&result.seconds<=24)
  assert.equal(result.step,true)
  assert.equal(nearbyActions(state,true,result),result)
  assert.equal(seatAction(offset(-.2)),'')
  walker.down=true
  assert.equal(personNearby(pos),false)
  walker.down=false
  walker.x=pos[0]+1.61
  assert.equal(personNearby(pos),false)
  car.condition=100
  const ready=nearbyActions(state,false,result)
  assert.equal(ready.seconds,0)
  assert.equal(ready.step,false)
  assert.equal(ready.person,false)
  gesturePose.id='sit'
  t.after(()=>{gesturePose.id=null})
  assert.equal(seatAction(pos),'起身')
})
