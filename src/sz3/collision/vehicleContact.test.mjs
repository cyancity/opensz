import test from 'node:test'
import assert from 'node:assert/strict'
import { roadZ, EDGE } from '../avenue/axis.js'
import { resolveVehicle } from './vehicleContact.js'
import { registerBox, driveSweep } from './world.js'
import { createDriveFocus, stepDriveFocus } from '../driveFocus.js'
import { VEHICLE_SPECS } from '../../drive/powertrain.js'

const x=-91.55,center=roadZ(x,1),dt=1/60
function car(z=center,yaw=Math.PI/2){
  const spec=VEHICLE_SPECS['gpt-m4-f82']
  return {spec,x:x*5,z:z*5,yaw,_px:x*5,_pz:z*5,_pyaw:yaw,speed:0,vx:0,vz:0,
    gear:1,engineRpm:spec.redline*.9,shiftLeft:0,throttle:0,brake:0,condition:100}
}
function advance(v,speed,yaw=v.yaw){
  v.speed=speed
  v.yaw=yaw
  v.vx=Math.sin(yaw)*speed
  v.vz=Math.cos(yaw)*speed
  v.x+=v.vx*dt;v.z+=v.vz*dt
  return resolveVehicle(v,dt)
}
test('深南大道右轮压着路边绿篱时可前进、倒车、斜切回车道',()=>{
  for(const speed of [4,-4]){
    const v=car(center+EDGE+.23)
    const before=v.x
    advance(v,0)
    assert.ok(v._planting)
    for(let i=0;i<30;i++)advance(v,speed)
    assert.ok((v.x-before)*Math.sign(speed)>1.8)
    const side=v.z
    for(let i=0;i<85;i++)advance(v,speed,Math.PI/2+Math.sign(speed)*.65)
    assert.ok(v.z<side-1)
    assert.equal(v._planting,false)
  }
})
test('从车道压过中央花带，产生一次冲击和缓升缓降，不锁速',()=>{
  const v=car(center-EDGE+.45,Math.PI)
  let count=0,peak=0
  for(let i=0;i<96;i++){
    if(advance(v,9)>2.25)count++
    peak=Math.max(peak,v._curb)
  }
  assert.equal(count,1)
  assert.ok(peak>.02&&v._curb<.005)
  assert.ok(v.z<(center-EDGE-1)*5)
})
test('碰到硬障碍时车头不过墙，可以立即倒出，初始轻微穿入也能退回',()=>{
  const off=registerBox({x:x+.7,z:center,w:.1,d:2})
  try {
    const v=car()
    let hit=false
    for(let i=0;i<15;i++)hit=advance(v,14)>1||hit
    assert.ok(hit)
    assert.ok(v.x/5+.275+.188<=x+.6501)
    const at=v.x
    for(let i=0;i<20;i++)advance(v,-4)
    assert.ok(v.x<at-1)
    v._px=v.x=(x+.25)*5
    advance(v,-2)
    assert.equal(driveSweep(v.x/5-.275,center,v.x/5+.275,center,.188),1)
  } finally {off()}
})
test('加速有短促风切，巡航不振动，减少动态效果时无脉冲',()=>{
  const v=car(),f=createDriveFocus()
  const step=(quiet=false)=>stepDriveFocus(f,v,dt,false,quiet,()=>false,()=>1)
  step()
  v.speed=18;v.throttle=1
  for(let i=0;i<6;i++)step()
  assert.ok(f.speedPulse>.9)
  for(let i=0;i<60;i++)step()
  const {x,y,z,fov}=f
  for(let i=0;i<120;i++){
    step()
    assert.deepEqual([f.x,f.y,f.z,f.fov,f.speedPulse],[x,y,z,fov,0])
  }
  v.throttle=0;step();v.throttle=1;step(true)
  assert.equal(f.speedPulse,0)
})
