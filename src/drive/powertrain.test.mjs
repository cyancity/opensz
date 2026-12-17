import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS,MOTORCYCLES} from '../cars/registry.js'
import {VEHICLE_SPECS,specFor} from './powertrain.js'
import {getEngineProfile} from '../audio/engine/profiles.js'
import {impactVehicle,serviceVehicle} from '../sz3/carCondition.js'

// The existing keyboard module binds three listeners when imported.
const before=globalThis.addEventListener
globalThis.addEventListener=()=>{}
const {keys}=await import('./input.js')
const {createVehicleState,stepVehicle}=await import('./physics.js')
if(before)globalThis.addEventListener=before
else delete globalThis.addEventListener

function car(model){
  const v=createVehicleState(model,MOTORCYCLES.includes(model)?'moto':'car',0,0,0)
  v.driving=true
  v.bound={xmin:-1e5,xmax:1e5,zmin:-1e5,zmax:1e5}
  for(const k in keys)keys[k]=false
  return v
}
const near=(a,b,margin)=>assert.ok(Math.abs(a-b)<=margin,a+' ≠ '+b+' ± '+margin)
const models=[...CARS,...MOTORCYCLES]
test('全部展车都有独立参数，临时车和试驾副本继承声浪对应的动力',()=>{
  assert.deepEqual(models.map(v=>v.id).sort(),Object.keys(VEHICLE_SPECS).sort())
  for(const model of models){
    const p=specFor(model)
    assert.equal(p.sound,model.sound)
    assert.equal(p.redline,getEngineProfile(model.sound).rpm.redline)
    assert.equal(p.gears.length===1,p.electric)
    assert.ok(p.redSpeeds.at(-1)>=p.top,p.id)
    assert.ok(p.gears.every((x,i)=>x>0&&(!i||x<p.gears[i-1])))
    assert.equal(specFor({...model,id:'mod-trial'}),p)
  }
})

for(const model of models)test(model.id+' · 直线起步、逐挡、极速和 100–0 实际停车距离',()=>{
  for(const hz of [20,60,120]){
    const v=car(model),p=v.spec,dt=1/hz
    let pass=0,second=0,peak=0,up=0,down=0
    keys.throttle=true
    for(let i=1;i<=hz*200;i++){
      const gear=v.gear,prev=v.engineRpm
      stepVehicle(v,dt)
      assert.ok(v.engineRpm<=p.redline&&v.engineRpm>=p.idle)
      if(!pass&&v.speed*3.6>=100)pass=i/hz
      if(!second&&v.speed*3.6>=(model.id==='gpt-evija'?300:200))second=i/hz
      if(v.gear>gear){up++;assert.ok(v.engineRpm<prev)}
      peak=Math.max(peak,v.engineRpm)
      if(v.speed===p.top)break
    }
    near(pass,p.seconds,dt+.025)
    if(model.id==='gpt-992-gt3')near(second,10.8,dt+.035)
    if(model.id==='gpt-aventador-svj')near(second,8.6,dt+.035)
    if(model.id==='gpt-evija')assert.ok(second>0&&second<10)
    near(v.speed*3.6,p.kph,.01)
    near(Math.hypot(v.vx,v.vz),p.top,.001)
    if(!p.electric){assert.ok(up>0);near(peak,p.redline,1)}
    else assert.equal(up,0)
    keys.throttle=false
    keys.brake=true
    for(let i=0;i<hz*20&&v.speed>0;i++){
      const gear=v.gear
      stepVehicle(v,dt)
      if(v.gear<gear)down++
    }
    assert.equal(down,up)
    near(v.speed,0,.00001)
    v.speed=v.vz=100/3.6
    v.x=v.z=0
    for(let i=0;i<hz*8&&v.speed>0;i++)stepVehicle(v,dt)
    near(v.z,p.brakeM,.01)
    near(v.vz,0,.00001)
    stepVehicle(v,dt)
    assert.equal(v.gear,-1)
    assert.ok(v.speed<0)
  }
})

test('限速同时约束标量、侧滑和倒车，熄火后任意输入不能移动，维修解锁',()=>{
  const v=car(CARS[0])
  Object.assign(v,{condition:60,vx:40,vz:60,speed:65,gear:4})
  assert.equal(impactVehicle(v,64,0),30)
  assert.equal(v.limp,true)
  assert.ok(Math.hypot(v.vx,v.vz)<=40/3.6+1e-6)
  keys.throttle=true
  for(let i=0;i<300;i++){
    keys.left=i<90
    keys.handbrake=i<20
    stepVehicle(v,1/60)
    assert.ok(Math.abs(v.speed)<=40/3.6+1e-6)
    assert.ok(Math.hypot(v.vx,v.vz)<=40/3.6+1e-6)
  }
  near(v.speed*3.6,40,.1)
  impactVehicle(v,60,1400)
  const {x,z}=v
  stepVehicle(v,.05)
  assert.deepEqual([v.x,v.z,v.gear,v.engineRpm,v.speed],[x,z,0,0,0])
  serviceVehicle(v,1800,false)
  serviceVehicle(v,31800,false)
  stepVehicle(v,.05)
  assert.ok(!v.limp&&v.speed>0)
})

test('撞停放车后下一帧仍向外反弹，首次冲击上报法向速度',()=>{
  const v=car(CARS[0])
  v.vz=v.speed=16
  stepVehicle(v,.01,[{x:0,z:3.8,r:2.5}])
  assert.ok(v.pendingImpact>15&&v.vz<0&&v.speed<0)
  const z=v.z
  stepVehicle(v,.01,[])
  assert.ok(v.z<z)
})

test('辅助驾驶按轴覆盖，部分油门与部分制动线性响应，放手即还给键盘',()=>{
  const v=car(CARS[0])
  keys.left=keys.throttle=keys.handbrake=true
  v.controls={steer:-.4,throttle:.35,handbrake:false}
  stepVehicle(v,.02)
  near(v.speed,v.spec.traction*.35*.02,1e-9)
  assert.ok(v.steer<0&&!v.handbrake)
  v.controls={steer:undefined,throttle:undefined}
  stepVehicle(v,.05)
  assert.ok(v.steer>0&&v.handbrake&&v.throttle===1)
  keys.handbrake=false
  v.controls={steer:0,throttle:0,brake:.4}
  v.speed=20
  stepVehicle(v,.05)
  near(v.speed,20-.4*v.spec.stopAccel*.05,1e-8)
  v.controls={throttle:2,brake:-1,steer:NaN}
  stepVehicle(v,.01)
  assert.ok(v.throttle===1&&v.brake===0&&Number.isFinite(v.x))
})

test('自动制动停稳后不倒溜，取消辅助后持续按 S 可正常倒车',()=>{
  for(const start of [18,-4,.072,-.072,0])for(const handbrake of [false,true]){
    const v=car(CARS[0])
    v.speed=v.vz=start
    v.controls={hold:true,brake:1,handbrake}
    for(let i=0;i<240;i++)stepVehicle(v,1/60)
    const stop=v.z
    assert.deepEqual([v.speed,v.vz,v.gear],[0,0,1])
    for(let i=0;i<180;i++)stepVehicle(v,1/60)
    assert.equal(v.z,stop)
    v.controls=null
    keys.brake=true
    stepVehicle(v,.02)
    assert.ok(v.speed<0&&v.gear===-1&&v.z<stop)
    v.driving=false
    v.controls={throttle:1,handbrake:true,steer:-1,hold:true}
    stepVehicle(v,.02)
    assert.ok(!v.hold&&!v.throttle&&!v.brake&&!v.handbrake)
  }
})
