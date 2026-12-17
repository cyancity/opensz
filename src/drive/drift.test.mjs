import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceVehicleFrame,createVehicleState} from './physics.js'
import {VEHICLE_SPECS} from './powertrain.js'
import {bindDriveInput,keys} from './input.js'

const rates=[15,30,60,120]
const gt3='gpt-992-gt3'
const models=Object.values(VEHICLE_SPECS).filter(p=>!p.bike)
const degrees=180/Math.PI

function setup(speed,hz,id=gt3,yaw=0){
  const v=createVehicleState({id},'car',0,0,yaw)
  v.bound=1e4
  Object.assign(v,{driving:true,speed,vx:speed*Math.sin(yaw),vz:speed*Math.cos(yaw)})
  for(const z of [1.2,-1.26])for(const x of [-.85,.85])v.wheels.push({x,z,front:z>0,r:.34})
  const stats={turn:0,peakAngle:0,peakYaw:0,peakAccel:0,skid:0,driftTime:0,time:0}
  let oldYaw=yaw,oldX=v.vx,oldZ=v.vz
  function measure(car,dt){
    const delta=car.yaw-oldYaw
    stats.turn+=Math.atan2(Math.sin(delta),Math.cos(delta))*degrees
    stats.peakAngle=Math.max(stats.peakAngle,Math.abs(car.driftAngle)*degrees)
    stats.peakYaw=Math.max(stats.peakYaw,Math.abs(car.yawRate))
    stats.peakAccel=Math.max(stats.peakAccel,Math.hypot(car.vx-oldX,car.vz-oldZ)/dt)
    stats.skid=Math.max(stats.skid,car.skidIntensity)
    if(car.drifting)stats.driftTime+=dt
    stats.time+=dt
    oldYaw=car.yaw
    oldX=car.vx
    oldZ=car.vz
    assert.equal(typeof car.handbrake,'boolean')
    assert.equal(typeof car.drifting,'boolean')
    assert.ok(car.rearLock>=0&&car.rearLock<=1)
    assert.ok(car.skidIntensity>=0&&car.skidIntensity<=1)
    assert.ok(Math.abs(Math.hypot(car.vx,car.vz)-Math.abs(car.speed))<1e-7)
    assert.ok(Number.isFinite(car.x+car.z+car.wheelSpin+car.rearWheelSpin))
  }
  function go(seconds,steer=0,handbrake=false,throttle=0,brake=0){
    v.controls={steer,handbrake,throttle,brake}
    for(let i=0;i<Math.round(seconds*hz);i++)
      advanceVehicleFrame(v,1/hz,null,measure,(stats.time+1/hz)*1000)
  }
  return {v,go,stats}
}

test('手刹直线急拉真减速，后轮锁死、前轮自由滚动，不报漂移或虚增车速',()=>{
  for(const hz of rates)for(const startYaw of [0,2.91]){
    const {v,go,stats}=setup(35,hz,gt3,startYaw)
    go(.2,0,true,1)
    assert.ok(v.speed<34.2&&v.rearLoad<v.spec.rearShare)
    assert.equal(v.rearLock,1)
    const rear=v.rearWheelSpin,front=v.wheelSpin,angles=v.wheels.map(w=>w.spin)
    go(.8,0,true,1)
    assert.equal(v.rearWheelSpin,rear)
    assert.ok(v.wheelSpin>front+40)
    v.wheels.forEach((w,i)=>w.front?assert.ok(w.spin>angles[i]+40):assert.equal(w.spin,angles[i]))
    assert.ok(v.speed<30&&v.speed>26)
    assert.ok(v.skidIntensity>.95)
    assert.equal(stats.driftTime,0)
    assert.ok(stats.peakAngle<1e-7&&Math.abs(stats.turn)<1e-7)
    go(1/15)
    assert.ok(v.rearLock>0&&v.rearLock<1&&v.rearWheelSpin>rear)
    go(.6)
    assert.equal(v.rearLock,0)
    assert.equal(v.skidIntensity,0)
  }
})

function corner(hz,sign,id,counter=-.32){
  const r=setup(12,hz,id,sign*2.86),{v,go}=r
  go(.2,sign,false,.18)
  assert.equal(v.drifting,false)
  const inner=sign>0?1:0
  assert.ok(Math.abs(v.wheels[inner].angle)>Math.abs(v.wheels[1-inner].angle))
  assert.ok(v.wheels[inner].spin<v.wheels[1-inner].spin)
  go(.8,sign,true)
  assert.ok(v.drifting&&v.driftAngle*sign>.32)
  go(.2,sign*counter,false,.15)
  assert.ok(v.rearLock>0&&v.rearLock<.16)
  go(1,0,false,.25)
  return r
}

test('九款汽车左右 90° 弯并反打，四档帧率轨迹接近，松手恢复抓地',()=>{
  for(const {id} of models)for(const sign of [1,-1]){
    let first
    for(const hz of rates){
      const {v,stats}=corner(hz,sign,id)
      const turn=stats.turn*sign
      assert.ok(turn>85&&turn<96,id+' '+hz+' Hz '+turn+'°')
      assert.ok(stats.peakAngle>27&&stats.peakAngle<36)
      assert.ok(stats.peakAccel<18.5&&stats.peakYaw<=2.55)
      assert.ok(stats.driftTime>.72&&stats.driftTime<1.35)
      assert.ok(!v.drifting&&!v.handbrake&&Math.abs(v.driftAngle)<.01)
      assert.equal(v.skidIntensity,0)
      first??={x:v.x,z:v.z,turn}
      assert.ok(Math.hypot(v.x-first.x,v.z-first.z)<.4,id+' 终点偏差过大')
      assert.ok(Math.abs(turn-first.turn)<1)
    }
  }
})

test('短拉引发有限甩尾，反打能收住弯线，纯转向不冒手刹烟',()=>{
  for(const hz of rates){
    const {go,stats,v}=setup(14,hz)
    go(.2,1,true)
    go(1,0)
    assert.ok(stats.driftTime>.15&&stats.driftTime<.7)
    assert.ok(stats.turn>22&&stats.turn<44&&!v.drifting)
    const corrected=corner(hz,1,gt3).stats
    const neutral=corner(hz,1,gt3,0).stats
    assert.ok(corrected.turn+10<neutral.turn)
    const ordinary=setup(12,hz)
    ordinary.go(1,1,false,.2)
    assert.equal(ordinary.stats.driftTime,0)
    assert.equal(ordinary.stats.skid,0)
  }
})

test('35 m/s 高速制动不突甩，解除收尾不弹飞，长拉至停车不自旋',()=>{
  for(const hz of rates)for(const {id} of models){
    const {go,v,stats}=setup(35,hz,id)
    go(.2,1,false,.18)
    go(.6,1,true)
    assert.ok(v.drifting&&v.skidIntensity>.9)
    go(.2,-.32,false,.15)
    go(1,0,false,.25)
    assert.ok(stats.peakAngle<21&&stats.peakYaw<1)
    assert.ok(stats.peakAccel<18&&Math.abs(v.driftAngle)<.012)
    assert.ok(!v.drifting&&stats.turn>10&&stats.turn<38)
    const held=setup(35,hz,id)
    held.go(10,1,true,1)
    assert.equal(held.v.speed,0)
    assert.equal(held.v.yawRate,0)
    assert.ok(held.stats.turn>0&&held.stats.turn<210)
    const {x,z,yaw}=held.v
    held.go(.6,-1,true,1)
    assert.deepEqual([held.v.x,held.v.z,held.v.yaw],[x,z,yaw])
  }
})

test('低速与倒车驻车不蠕行，不反向起步，普通制动与手刹组合不超出轮胎制动力',()=>{
  for(const hz of rates)for(const start of [-4,-.12,0,.11,3]){
    const {go,v,stats}=setup(start,hz)
    go(1,0,true,start<0?0:1,start<0?1:0)
    assert.equal(v.speed,0)
    assert.equal(v.gear,1)
    assert.equal(stats.driftTime,0)
    assert.equal(v.skidIntensity,0)
    assert.ok(stats.peakAccel<=v.spec.stopAccel+.02)
    assert.ok(Math.sign(v.z)===Math.sign(start))
    const z=v.z
    go(1,1,true,0,1)
    assert.equal(v.z,z)
    go(.2,0,false,1)
    assert.ok(v.speed>0)
  }
})

test('道路子步导致停车、撞击顿帧、暂停、故障或下车时，当帧清除拖滑特效信号',()=>{
  for(const hz of rates)for(const end of [{speed:0,vx:0,vz:0},{hitStopUntil:200},{paused:true},{condition:0},{driving:false}]){
    const {go,v}=setup(18,hz)
    go(.4,1,true)
    assert.ok(v.drifting&&v.skidIntensity>.8)
    advanceVehicleFrame(v,1/hz,null,car=>Object.assign(car,end),100,100)
    assert.equal(v.drifting,false)
    assert.equal(v.skidIntensity,0)
    if(v.paused||!v.driving||!v.condition){
      assert.equal(v.brakeArmed,false)
      assert.equal(v.rearLock,0)
      assert.equal(v.handbrake,v.condition===0)
    }
  }
})

test('低帧手机按下并松开在两帧之间也能触发一次，不能继承步行跳跃、暂停与旧手刹输入',t=>{
  const host=new EventTarget()
  t.after(bindDriveInput(host))
  const tap=()=>{
    for(const name of ['keydown','keyup'])host.dispatchEvent(Object.assign(new Event(name),{code:'Space'}))
    assert.equal(keys.handbrake,false)
  }
  for(const hz of rates){
    const {v}=setup(18,hz),frame=()=>advanceVehicleFrame(v,1/hz,null)
    const other=setup(0,hz).v
    other.driving=false
    tap()
    frame()
    assert.equal(v.handbrake,false)
    tap()
    advanceVehicleFrame(other,1/hz,null)
    for(let i=0;i<hz/15;i++)frame()
    assert.ok(v.handbrake&&v.rearLock>.75&&v.skidIntensity>.75)
    frame()
    assert.equal(v.handbrake,false)
    v.paused=true
    tap()
    frame()
    assert.ok(!v.drifting&&!v.skidIntensity&&!v.rearLock)
    v.paused=false
    frame()
    assert.equal(v.handbrake,false)
    v.controls={handbrake:false}
    tap()
    frame()
    assert.equal(v.handbrake,false)
  }
})
