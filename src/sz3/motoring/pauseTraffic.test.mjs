import test from 'node:test'
import assert from 'node:assert/strict'
import {drive} from '../../drive/store.js'
import {advanceVehicleFrame,createVehicleState} from '../../drive/physics.js'
import {createContacts,resolveTraffic} from '../avenue/mobileCollision.js'
import {TYPES,trafficPose} from '../avenue/trafficFlow.js'
import {hitPlayer} from '../contact.js'
import {parkIfRestricted,sampleDriverInput} from './useDriver.js'

test('车流擦碰停在拍照中的车，发布车位前恢复位置和速度，恢复行驶时不带反弹',t=>{
  const saved={...drive}
  t.after(()=>Object.assign(drive,saved))
  const car={kind:'sedan',x:-108,frameX:-108,half:TYPES.sedan.length*.1,
    scale:1,v:0,pull:0,shift:0,turn:0}
  const dir=1,lane=2,p=trafficPose(car,dir,lane,{})
  const v=createVehicleState({id:'city-hatch'},'car',p.x*5,p.z*5,p.yaw)
  const gap=(TYPES.sedan.length+v.spec.length)/2-.01
  const dx=Math.sin(p.yaw),dz=Math.cos(p.yaw)
  v.x-=gap*dx
  v.z-=gap*dz
  Object.assign(v,{speed:10,vx:10*dx,vz:10*dz,bound:1e5})
  Object.assign(drive,{mode:'drive',vehicle:v,photoActive:true})
  const pose=()=>[v.x,v.z,v.yaw,v.vx,v.vz,v.speed,v.condition,v.impact,v.collided]
  const before=pose()
  sampleDriverInput(v,1/60,{},null,false)
  const contacts=createContacts()
  resolveTraffic({lanes:[{dir,lane,cars:[car]}]},contacts,1,1/60,null,v,hitPlayer)
  assert.equal(car.brake,1)
  parkIfRestricted(v,{})
  assert.deepEqual(pose(),before)
  drive.photoActive=false
  sampleDriverInput(v,1/60,{},null,false)
  advanceVehicleFrame(v,1/60)
  assert.ok(v.speed>9&&v.speed<=10&&v.driving&&!v.collided)
})
