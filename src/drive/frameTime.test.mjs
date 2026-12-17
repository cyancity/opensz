import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars/registry.js'
const attached=globalThis.addEventListener
if(!attached)globalThis.addEventListener=()=>{}
const {advanceVehicleFrame,createVehicleState}=await import('./physics.js')
if(!attached)delete globalThis.addEventListener

function vehicle(){
  return Object.assign(createVehicleState(CARS.find(m=>m.id==='gpt-992-gt3'),'car',0,0,0),
    {driving:true,controls:{throttle:1,steer:0,brake:0},bound:10000})
}
test('低帧率下相同油门的位移和表速一致，每个子步都有道路扫掠',()=>{
  let reference
  for(const hz of [120,60,30,20,15,10]){
    const v=vehicle()
    let steps=0,at=0,integral=0,speed=0
    const after=(car,dt,stamp)=>{
      assert.ok(dt>0&&dt<=.05)
      assert.ok(stamp>at)
      assert.ok(Math.abs(stamp-at-1000*dt)<1e-7)
      integral+=(speed+car.speed)*.5*dt
      speed=car.speed
      at=stamp
      steps++
    }
    for(let i=1;i<=hz*3;i++)advanceVehicleFrame(v,1/hz,null,after,i*1000/hz)
    assert.equal(at,3000)
    assert.ok(steps>=60)
    assert.ok(Math.abs(integral-v.z)<.001)
    reference??=v.z
    assert.ok(Math.abs(v.z-reference)/reference<.012,hz+' Hz '+v.z+' m vs '+reference+' m')
  }
})
test('长卡顿有界，撞击顿帧和停车直接终止剩余子步',()=>{
  const v=vehicle()
  let time=0
  advanceVehicleFrame(v,9,[],(_,dt)=>{time+=dt},9000,100)
  assert.ok(time<=.151&&time>.1)
  time=0
  advanceVehicleFrame(v,.125,[],(car,dt)=>{time+=dt;car.hitStopUntil=260},9125,200)
  assert.ok(time<.05)
  const z=v.z
  advanceVehicleFrame(v,.05,[],null,9175,250)
  assert.equal(v.z,z)
  let steps=0
  advanceVehicleFrame(v,.14,[],car=>{steps++;car.paused=true},9315,300)
  assert.equal(steps,1)
})
