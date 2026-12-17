import test from 'node:test'
import assert from 'node:assert/strict'
import {createVehicleState,advanceVehicleFrame} from './physics.js'
import {VEHICLE_SPECS} from './powertrain.js'
import {paddle,ARM_SECONDS} from './transmission.js'

const gt3='gpt-992-gt3'
function rig(hz=60,id=gt3,options={}){
  const p=VEHICLE_SPECS[id]
  const v=createVehicleState({id,...options},p.bike?'moto':'car',0,0,0)
  v.driving=true
  v.bound=1e5
  const controls=v.controls={throttle:0,brake:0,steer:0,handbrake:false}
  const step=(count=1)=>{
    for(let i=0;i<count;i++)advanceVehicleFrame(v,1/hz)
  }
  return {v,p,controls,step}
}

for(const hz of [15,30,60,120]){
  test(hz+' Hz · GT3 双踏板 0.45 秒内稳在 4000 转，满两秒才就绪，起步 1.2 秒内不掉回怠速',()=>{
    const {v,controls,step}=rig(hz)
    controls.brake=controls.throttle=1
    for(let frame=1;frame<=2*hz;frame++){
      step()
      assert.equal(v.launchReady,frame===2*hz)
      assert.equal(v.speed,0)
      assert.equal(v.z,0)
      if(frame/hz>=.45)assert.ok(Math.abs(v.engineRpm-4000)<=94,
        '蓄力 '+frame/hz+' 秒，转速 '+v.engineRpm)
    }
    controls.brake=0
    for(let frame=1;frame<=Math.round(1.2*hz);frame++){
      const before=v.speed
      step()
      assert.ok(v.engineRpm>=3850,'起步 '+frame/hz+' 秒，转速 '+v.engineRpm)
      assert.ok(v.speed>before&&v.z>0)
    }
  })

  test(hz+' Hz · 全车型弹射先蓄力、释放后按牵引极限起步，单速电车不空转',()=>{
    for(const id of Object.keys(VEHICLE_SPECS)){
      const {v,p,controls,step}=rig(hz,id)
      controls.throttle=.9
      controls.brake=1
      assert.equal(ARM_SECONDS,2)
      step(hz*2-1)
      assert.equal(v.launchReady,false,id)
      assert.ok(v.launchHold>1.9&&v.launchHold<2,id)
      step()
      assert.equal(v.launchReady,true,id)
      step(hz)
      assert.deepEqual([v.speed,v.z,v.wheelSpin,v.gear,v.lastAccel],[0,0,0,1,0],id)
      assert.ok(Math.abs(v.engineRpm-p.launchRpm)<=94,id)
      if(p.electric){
        paddle(v,1)
        assert.equal(v.manual,false)
        assert.equal(v.engineRpm,0)
      }else assert.ok(p.launchRpm>p.idle&&p.launchRpm<p.redline)
      controls.brake=0
      step()
      assert.ok(v.launchDrive>0&&!v.launchReady&&v.z>0&&v.speed>0,id)
      assert.ok(Math.abs(v.speed*hz-p.traction)<.0001,id)
      assert.ok(Math.abs(v.lastAccel)<=p.traction+.00001&&!v.drifting,id)
      step(hz*2)
      assert.equal(v.launchDrive,0)
      assert.ok(v.engineRpm<=p.redline&&v.lastAccel<=p.traction,id)
    }
  })
  test(hz+' Hz · 锁挡触红线、升挡断火、拒绝超转降挡，再切自动',()=>{
    const {v,p,controls,step}=rig(hz)
    paddle(v,-1)
    assert.equal(v.manual,true)
    controls.throttle=1
    step(hz*4)
    assert.equal(v.gear,1)
    assert.equal(v.speed,p.redSpeeds[0])
    assert.equal(v.engineRpm,9000)
    paddle(v,1)
    assert.ok(v.shiftLeft>0)
    step()
    assert.equal(v.gear,2)
    assert.ok(v.engineRpm<7200)
    step(hz)
    const before=v.speed
    paddle(v,-1)
    assert.equal(v.speed,before)
    assert.match(v.paddleNote,/转速过高/)
    assert.equal(v.gear,2)
    controls.throttle=0
    controls.brake=1
    step(hz)
    const previous=v.engineRpm
    paddle(v,-1)
    step()
    assert.equal(v.gear,1)
    assert.ok(v.engineRpm>previous&&v.engineRpm<p.redline)
    paddle(v,0)
    assert.equal(v.manual,false)
    controls.brake=0
    controls.throttle=1
    step(hz*3)
    assert.ok(v.gear>1)
  })
}

test('取消弹射后原脚刹不会误入倒车，再次踩刹车仍可正常倒车',()=>{
  const {v,controls,step}=rig(60,gt3,{launchRpm:4650})
  controls.brake=controls.throttle=1
  step(120)
  assert.ok(v.launchReady)
  assert.ok(Math.abs(v.engineRpm-4650)<=94)
  controls.throttle=0
  step(120)
  assert.ok(!v.launchReady&&!v.launchDrive)
  assert.deepEqual([v.speed,v.gear,v.z],[0,1,0])
  controls.brake=0
  step()
  controls.brake=1
  step(4)
  assert.equal(v.gear,-1)
  assert.ok(v.speed<0)
  controls.throttle=1
  step(120)
  assert.equal(v.launchReady,false)
  step(6)
  assert.ok(v.launchReady&&v.speed===0&&v.gear===1)
})

test('移动中、手刹、辅助刹停、自动驾驶与车况不良均不能弹射，暂停和撞停清空准备状态',()=>{
  for(const [fields,input] of [[{speed:30,vz:30},{}],[{autoDriving:true},{}],
    [{condition:29},{}],[{condition:0},{}],[{},{hold:true}],[{},{handbrake:true}]]){
    const {v,controls,step}=rig()
    Object.assign(v,fields)
    Object.assign(controls,{throttle:1,brake:1},input)
    step(fields.speed?45:150)
    assert.ok(!v.launchHold&&!v.launchReady&&!v.launchDrive)
  }
  for(const fields of [{paused:true},{driving:false},{hitStopUntil:Infinity},{autoDriving:true},{condition:0}]){
    const {v,controls,step}=rig()
    controls.brake=controls.throttle=1
    step(120)
    assert.equal(v.launchReady,true)
    Object.assign(v,fields)
    step()
    assert.ok(!v.launchReady&&!v.launchHold&&!v.launchDrive)
  }
})

test('冷机先升转后平稳到怠速，面板、短暂停放不重复点火，长停后重新冷启动',()=>{
  for(const id of Object.keys(VEHICLE_SPECS)){
    const {v,p,step}=rig(30,id)
    v.driving=false
    step(40)
    assert.equal(v.engineTime,0)
    v.driving=true
    step()
    const first=v.engineRpm
    step(6)
    const peak=v.engineRpm
    step(33)
    if(p.electric)assert.equal(peak+first+v.coldStart,0)
    else assert.ok(peak>first&&first>p.idle&&peak>v.engineRpm&&v.engineRpm>p.idle)
    step(90)
    assert.equal(v.engineRpm,p.idle)
    assert.equal(v.coldStart,0)
    v.paused=true;step(30);v.paused=false
    v.driving=false;step(3);v.driving=true;step(8)
    assert.equal(v.engineRpm,p.idle)
    assert.equal(v.z,0)
  }
  const {v,step}=rig(30)
  step(120)
  v.driving=false;step(30*46)
  v.driving=true;step(8)
  assert.ok(v.coldStart>.85)
})
