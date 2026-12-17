import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceVehicleFrame,createVehicleState} from './physics.js'
import {roadSteering} from './roadSteering.js'
import {bindDriveContext,bindDriveInput,clearTouchBrakePress,dispatchTouchKey,
  keys,releaseInputs,samplePaddles,takeSteerTap} from './input.js'

const rates=[15,30,60,120]
const gt='gpt-992-gt3'
const degrees=180/Math.PI
function car(speed,id=gt) {
  const v=createVehicleState({id},'car',0,0,0)
  return Object.assign(v,{driving:true,speed,vz:speed,bound:1e4})
}

// Align the integration intervals with input changes, even for a pulse shorter
// than one displayed frame. The real event latch is tested separately below.
function drive(v,hz,seconds,steer) {
  v.controls={steer}
  while(seconds>1e-8) {
    const dt=Math.min(seconds,1/hz)
    advanceVehicleFrame(v,dt,null,car=>{
      assert.equal(car.drifting,false)
      assert.equal(car.skidIntensity,0)
      assert.ok(Math.abs(car.wheelAngle)<=.6)
      assert.ok(Math.abs(car.yawRate*car.speed)<10)
      assert.ok(Math.abs(Math.hypot(car.vx,car.vz)-Math.abs(car.speed))<1e-7)
    })
    seconds-=dt
  }
}

test('GT3 普通转向保留低速轮角，按轴距限制高速舵量，自动驾驶和其他车辆沿用原参数',()=>{
  const v=car(0),first=roadSteering(v,1,.55)
  assert.equal(first.turning,.55)
  assert.equal(roadSteering(v,1,.75).turning,.6)
  let prev=.6
  for(let speed=1;speed<=90;speed++){
    v.speed=speed
    const r=roadSteering(v,-1,.55)
    assert.equal(r,first)
    assert.ok(r.turning>0&&r.turning<=prev)
    assert.ok(speed*speed*Math.tan(r.turning)/v.spec.wheelbase<=9.100001)
    prev=r.turning
  }
  for(const flag of [{autoDriving:true},{driving:false},{hold:true},{kind:'moto'}])
    assert.equal(roadSteering({...v,...flag},1,.55),null)
  assert.equal(roadSteering(car(8,'gpt-964-rs'),1,.55),null)
  for(const hz of rates)for(const direction of [1,-1]){
    const v=car(4*direction)
    drive(v,hz,.5,1)
    const radius=v.speed/v.yawRate
    assert.ok(radius>4.1&&radius<4.9)
    assert.equal(Math.sign(v.yaw),direction)
    assert.ok(v.x>0)
  }
})

test('左右轻点 35–120ms 及时转动并收住，15/30/60/120Hz 的位移和方向一致',()=>{
  for(const speed of [8,12,20,35,56])for(const ms of [35,75,120])for(const side of [-1,1]){
    const results=[]
    for(const hz of rates){
      const v=car(speed)
      drive(v,hz,ms/1000,side)
      assert.ok(v.yaw*side>0&&v.vx*side>0)
      if(speed===8&&ms===75){
        assert.ok(v.yaw*side*degrees>.9)
        assert.ok(Math.atan2(v.vx*side,v.vz)*degrees>.32)
      }
      drive(v,hz,.2,0)
      assert.ok(Math.abs(v.yawRate)<.055)
      drive(v,hz,.25,0)
      const angle=v.yaw*side*degrees,shift=v.x*side
      assert.ok(Math.abs(v.yawRate)<.001&&Math.abs(v.steer)<.0001)
      if(speed>=35)assert.ok(angle<1.6&&Math.abs(v.driftAngle)<.001)
      const [low,high]=ms===35?[.08,.11]:ms===75?[.18,.24]:[.32,.4]
      assert.ok(shift>low&&shift<high,[speed,ms,hz,shift].join(' '))
      results.push({angle,shift})
    }
    for(const r of results){
      assert.ok(Math.abs(r.shift-results[0].shift)<.015)
      assert.ok(Math.abs(r.angle-results[0].angle)<.07)
    }
  }
})

test('35ms 反打只收舵，继续按顺滑过中线，松手回正和两侧微调均不甩尾',()=>{
  for(const hz of rates)for(const speed of [0,4,8,12,20,35,56])for(const side of [-1,1]){
    for(const axis of [.02,.35,1]){
      const v=car(speed)
      drive(v,hz,.5,side*axis)
      const lock=v.steer*side
      assert.ok(lock>0)
      drive(v,hz,.035,-side)
      assert.ok(v.steer*side>0 && v.steer*side<lock*.6)
      assert.ok(v.yawRate*side>=0)
      const corrected=v.steer
      drive(v,hz,.32,0)
      assert.ok(v.steer*side>=0 && Math.abs(v.steer)<.005*Math.abs(corrected))
      assert.ok(v.yawRate*side>=0)
    }
    const v=car(speed)
    drive(v,hz,.5,side)
    let previous=v.steer*side,crossings=0
    v.controls={steer:-side}
    for(let i=0;i<Math.ceil(.16*hz);i++)advanceVehicleFrame(v,1/hz,null,(car,dt)=>{
      const wheel=car.wheelAngle*side
      assert.ok(wheel<=previous+1e-9 && previous-wheel<=7.6*dt+1e-9)
      if(previous>0 && wheel<=0)crossings++
      previous=wheel
    })
    assert.equal(crossings,1)
    assert.ok(v.steer*side<0)
    if(speed)assert.ok(v.yawRate*side<0)
  }
})

test('一次短促起舵也能反向修正，正常手柄输入保留细小幅度',()=>{
  for(const hz of rates)for(const speed of [8,20,35,56])for(const side of [-1,1]){
    for(const ms of [35,75,120]){
      const r=car(speed)
      drive(r,hz,ms/1000,side)
      const lock=r.steer*side
      drive(r,hz,.035,-side)
      assert.ok(r.steer*side>0 && r.steer*side<lock)
      drive(r,hz,.05,-side)
      assert.ok(r.steer*side<0)
      drive(r,hz,.06,-side)
      assert.ok(r.yawRate*side<0)
    }
    const angles=[.02,.1,.25,.5,1].map(x=>{
      const r=car(speed)
      drive(r,hz,.1,x*side)
      return r.yaw*side/x
    })
    assert.ok(Math.min(...angles)>0&&Math.max(...angles)<1.06*Math.min(...angles))
  }
})

test('普通车满左后反打，35 ms 收舵，71–79 ms 过中，车身继续带着左转惯性',()=>{
  for(const id of [gt,'gpt-964-rs','city-hatch','city-crossover'])for(const hz of rates){
    const v=car(0,id)
    drive(v,hz,2,1)
    v.speed=v.vz=4
    const lock=v.wheelAngle
    drive(v,hz,.035,-1)
    assert.ok(v.wheelAngle>0&&v.wheelAngle<lock*.6)
    drive(v,hz,.036,-1)
    assert.ok(v.wheelAngle>0)
    const angle=v.yaw
    drive(v,hz,.008,-1)
    assert.ok(v.wheelAngle<0&&v.yawRate>0&&v.yaw>angle)
  }
})

function keyboard(t) {
  const host=new EventTarget(),v=car(10)
  v.brakeArmed=true
  const active={vehicle:v,blocked:false}
  const off=bindDriveInput(host),detach=bindDriveContext(host,()=>({...active}))
  t.after(()=>{detach();off()})
  function send(code,down,touch=false,cancelled=false,extra={}) {
    const e=Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,...extra})
    if(touch)dispatchTouchKey(host,e,cancelled)
    else host.dispatchEvent(e)
  }
  function tap(code,touch=false,cancelled=false) {
    send(code,true,touch)
    send(code,false,touch,cancelled)
  }
  return {host,v,active,send,tap}
}

test('帧间 A/D 只消费一次，同按不转，长按或系统连发不补第二次方向',t=>{
  const {v,send,tap}=keyboard(t)
  for(const [code,side] of [['KeyA',1],['KeyD',-1]]){
    tap(code)
    assert.equal(takeSteerTap(v),side)
    assert.equal(takeSteerTap(v),0)
    send(code,true)
    assert.equal(takeSteerTap(v),0)
    send(code,true,false,false,{repeat:true})
    send(code,false)
    assert.equal(takeSteerTap(v),0)
  }
  send('KeyA',true);send('KeyD',true)
  send('KeyA',false);send('KeyD',false)
  assert.equal(takeSteerTap(v),0)
  tap('KeyA');tap('KeyD')
  assert.equal(takeSteerTap(v),0)
  assert.equal(keys.left||keys.right,false)
})

test('30 Hz 同一帧间完成点按，驾驶席的首个方向和 D 挡点油均生效一次',t=>{
  const {v,tap}=keyboard(t)
  v.brakeArmed=false
  tap('KeyA')
  advanceVehicleFrame(v,1/30)
  const left=v.wheelAngle
  assert.ok(left>0&&v.yawRate>0)
  tap('KeyD');tap('KeyW')
  advanceVehicleFrame(v,1/30)
  assert.ok(v.wheelAngle>0&&v.wheelAngle<left&&v.throttle===1&&v.lastAccel>0)
  advanceVehicleFrame(v,1/30)
  assert.ok(v.wheelAngle>0&&v.throttle===0&&v.lastAccel<0)
})

test('15Hz 的整次短按只补首个子步，停放车不抢，顿帧或显式摇杆中位不补转',t=>{
  const {v,active,tap}=keyboard(t)
  const parked=car(0)
  parked.driving=false
  for(const [code,side] of [['KeyA',1],['KeyD',-1]]){
    Object.assign(v,car(10),{brakeArmed:true})
    tap(code)
    advanceVehicleFrame(parked,1/15)
    const rack=[]
    advanceVehicleFrame(v,1/15,null,p=>rack.push(side*p.steer))
    assert.equal(rack.length,2)
    assert.ok(rack[0]>0&&rack[0]>rack[1]&&rack[1]>0)
    const ref=car(10)
    drive(ref,30,1/30,side)
    drive(ref,30,1/30,0)
    for(const k of ['x','z','steer','yaw','yawRate','vx','vz'])assert.equal(v[k],ref[k],k)
    assert.equal(takeSteerTap(v),0)
  }
  for(const state of [{hitStopUntil:Infinity},{controls:{steer:0}},{paused:true},{autoDriving:true}]){
    const r=active.vehicle=Object.assign(car(10),state,{brakeArmed:true})
    tap('KeyD')
    advanceVehicleFrame(r,1/15)
    Object.assign(r,{controls:null,paused:false,autoDriving:false,hitStopUntil:0})
    advanceVehicleFrame(r,1/15)
    assert.deepEqual([r.x,r.yaw,r.steer],[0,0,0])
  }
})

test('键盘和触屏方向修正被低帧采样为 66.7ms 时仍留在原侧，继续按住才过中线',t=>{
  const {active,send}=keyboard(t)
  for(const touch of [false,true])for(const speed of [4,12,35])for(const side of [-1,1]){
    const v=active.vehicle=car(speed)
    drive(v,15,.2,side*.35)
    const lock=v.steer*side,code=side>0?'KeyD':'KeyA'
    v.controls=null
    send(code,true,touch)
    advanceVehicleFrame(v,1/15)
    assert.ok(v.steer*side>0 && v.steer*side<lock)
    advanceVehicleFrame(v,1/15)
    assert.ok(v.steer*side<0)
    send(code,false,touch)
    const reverse=v.steer*side
    advanceVehicleFrame(v,1/15)
    assert.ok(v.steer*side>reverse && v.steer*side<0)
  }
})

test('指针撤销、旋屏、菜单、步行和换车不回放方向，触屏复位仍保留真实键盘轻点',t=>{
  const {v,active,host,tap,send}=keyboard(t)
  tap('KeyA',true)
  assert.equal(takeSteerTap(v),1)
  tap('KeyD',true,true)
  assert.equal(takeSteerTap(v),0)
  tap('KeyD',true);clearTouchBrakePress()
  assert.equal(takeSteerTap(v),0)
  tap('KeyA');clearTouchBrakePress()
  assert.equal(takeSteerTap(v),1)
  for(const name of ['blur','sz-controls-release']){
    tap('KeyD');host.dispatchEvent(new Event(name))
    assert.equal(takeSteerTap(v),0)
  }
  for(const clear of [()=>samplePaddles(v,true,false),()=>samplePaddles(null),
    ()=>samplePaddles(v,false,true),releaseInputs]){
    tap('KeyD');clear();samplePaddles(v,false,false)
    assert.equal(takeSteerTap(v),0)
  }
  active.vehicle=null
  tap('KeyA')
  active.vehicle=v
  assert.equal(takeSteerTap(v),0)
  tap('KeyD')
  active.vehicle=car(4)
  assert.equal(takeSteerTap(v),0)
  active.vehicle=v
  send('KeyA',true);active.blocked=true;send('KeyA',false);active.blocked=false
  assert.equal(takeSteerTap(v),0)
  for(const flags of [{paused:true},{autoDriving:true},{condition:0},{driving:false},{hold:true}]){
    tap('KeyA')
    Object.assign(v,flags)
    assert.equal(takeSteerTap(v),0)
    Object.assign(v,{paused:false,autoDriving:false,condition:100,driving:true,hold:false})
    assert.equal(takeSteerTap(v),0)
  }
})
