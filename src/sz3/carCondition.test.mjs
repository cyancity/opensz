import test from 'node:test'
import assert from 'node:assert/strict'
import {impactVehicle,serviceVehicle,wearFor,vehicleWarning} from './carCondition.js'

test('轻擦与连续挤压不重复扣车况，至少四次分开的重撞才熄火',()=>{
  const v={speed:42,vx:20,vz:13}
  assert.equal(wearFor(1),0)
  assert.equal(impactVehicle(v,60,0),30)
  assert.equal(impactVehicle(v,60,1000),0)
  assert.equal(v.condition,70)
  impactVehicle(v,60,1600)
  assert.match(vehicleWarning(v.condition),/冒烟/)
  impactVehicle(v,60,3250)
  assert.match(vehicleWarning(v.condition),/靠边/)
  assert.equal(v.condition,10)
  assert.equal(impactVehicle(v,60,5000),10)
  assert.equal(v.condition,0)
  assert.equal(v.speed,0)
  assert.match(vehicleWarning(0),/下车/)
  serviceVehicle(v,5002,true)
  serviceVehicle(v,6500,false)
  assert.equal(v.repairAt,30000)
  serviceVehicle(v,29999,false)
  assert.equal(v.condition,0)
  serviceVehicle(v,30000,true)
  assert.equal(v.condition,100)
})
test('前进时 A 向画面左转，D 向右转，← → 不控车，四个车头方位均一致',async()=>{
  const events={}
  const previous=globalThis.addEventListener
  globalThis.addEventListener=(name,fn)=>{events[name]=fn}
  try{
    const {createVehicleState,stepVehicle}=await import('../drive/physics.js')
    for(const kind of ['moto','car'])for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const code of ['KeyA','KeyD','ArrowLeft','ArrowRight']){
      const v=createVehicleState({id:'test'},kind,0,0,yaw)
      v.driving=true
      for(const key of [code,'KeyW'])events.keydown({code:key,preventDefault(){}})
      for(let i=0;i<42;i++)stepVehicle(v,1/60)
      if(code.startsWith('Arrow')){
        assert.equal(v.steer,0)
        assert.equal(v.yaw,yaw)
        events.blur()
        continue
      }
      const left=code==='KeyA'
      const cameraRight=-v.x*Math.cos(yaw)+v.z*Math.sin(yaw)
      assert.ok((left?-1:1)*cameraRight>.015,kind+' '+yaw+' '+code)
      assert.equal(v.steer>0,left)
      if(kind==='moto')assert.equal(v.lean>0,left)
      events.blur()
    }
  }finally{
    if(previous)globalThis.addEventListener=previous
    else delete globalThis.addEventListener
  }
})
