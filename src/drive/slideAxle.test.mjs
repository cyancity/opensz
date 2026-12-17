import test from 'node:test'
import assert from 'node:assert/strict'
import {circle,counterHold,eight,lift,replayCar} from '../../tools/drive-replay.mjs'
import {advanceVehicleFrame} from './physics.js'
import {bindDriveInput} from './input.js'
import {VEHICLE_SPECS} from './powertrain.js'
import {cockpitAngle,stepCockpitAngle} from '../sz3/motoring/cockpitSteer.js'

const rear=['gpt-992-gt3','gpt-964-rs','gpt-emira','gpt-m4-f82']
const rates=[30,60]

test('后驱四款 M1/M2 无手刹满油和点油均能持续动力漂，前轴反打、后轮沿车身空转',()=>{
  for(const id of rear)for(const gear of [1,2])for(const sign of [-1,1])for(const pulse of [false,true]){
    const hz=60,{v,step}=replayCar(hz,gear,id)
    const label=[id,gear,sign,pulse].join('/')
    for(const z of [1.2,-1.2])for(const x of [-.7,.7])v.wheels.push({front:z>0,z,x})
    let cockpit=0,turn=0
    for(let i=0;i<18*hz;i++){
      step(sign,!pulse||i%30<24?1:0)
      const target=cockpitAngle(id,v.wheelAngle)
      cockpit=stepCockpitAngle(cockpit,target,1/hz)
      assert.ok(Math.abs(cockpit-target)<1e-8,label)
      assert.equal(v.wheelAngle,v.steer)
      assert.ok(!v.handbrake&&v.manual&&v.gear===gear,label)
      if(i<10*hz)continue
      assert.ok(v.axle.active&&v.axle.broken&&v.drifting,label)
      assert.ok(v.axle.tireN<=v.axle.rearN*v.spec.stopAccel/9.81+1e-6)
      assert.ok(v.driftAngle*sign>.2&&v.yawRate*sign>.4&&cockpit*sign<0,label)
      assert.ok(v.wheels.slice(0,2).every(w=>w.angle*sign<0),label)
      assert.ok(v.wheels.slice(2).every(w=>w.angle===0&&w.spin>0),label)
      assert.ok(v.driveSlip>2&&v.rearWheelSpin>v.wheelSpin,label)
      turn+=sign*v.yawRate/hz
    }
    assert.ok(turn>Math.PI*2,label)
  }
})

test('普通跟车、满油微调、换向、自动驾驶和高挡均不误入动力漂',()=>{
  for(const id of rear)for(const hz of rates)for(const gear of [0,1,2]){
    const {v,step}=replayCar(hz,gear,id)
    const road=(steer,gas)=>{
      step(steer,gas)
      assert.ok(!v.axle.active&&!v.powerSlide&&!v.drifting,id)
    }
    for(let i=0;i<hz;i++)road(1,.25)
    for(let i=0;i<4*hz&&v.speed<10;i++)road(0,1)
    assert.ok(v.speed>=10)
    for(let i=0;i<hz;i++)road(.25,1)
    for(const s of [1,-1,1,-1])for(let i=0;i<Math.round(.12*hz);i++)road(s,1)
    v.autoDriving=true
    for(let i=0;i<hz;i++)road(1,1)
    v.autoDriving=false
    v.manual=true
    v.gear=3
    for(let i=0;i<hz;i++)road(1,1)
  }
})

test('前驱和四驱满油打方向无动力漂，手刹能甩尾，释放后不能靠 W 维持',()=>{
  for(const {id,bike} of Object.values(VEHICLE_SPECS)){
    if(bike||rear.includes(id))continue
    const {v,step}=replayCar(60,1,id)
    Object.assign(v,{speed:12,vz:12})
    v.controls.handbrake=true
    for(let i=0;i<36;i++)step(1,1)
    assert.ok(v.drifting,id)
    v.controls.handbrake=false
    for(let i=0;i<360;i++){
      step(1,1)
      assert.ok(!v.axle.active&&!v.driveSlip&&!v.powerSlide,id)
      if(i>90)assert.ok(!v.drifting,id)
    }
  }
})

test('GT3 无手刹分开记录失抓和可见起漂，点油能缩圈，30/60/120 Hz 半径一致',()=>{
  let reference
  for(const hz of [...rates,120]){
    const full=circle(hz),tap=circle(hz,true)
    assert.equal(full.massKg,1435)
    assert.ok(full.inertia>1900&&full.inertia<2100)
    for(const r of [full,tap]){
      assert.ok(r.loss.t>=r.entry&&r.loss.t<r.visible.t&&r.visible.t<r.counter)
      assert.ok(r.loss.kmh>15&&r.loss.kmh<r.visible.kmh)
      assert.ok(r.loss.rearN>8000&&r.loss.rearN<12000)
      assert.ok(r.end.wheelAngle<0&&r.end.yawRate>0&&r.end.driveSlip>5)
      assert.ok(r.radius>5&&r.radius<15&&r.kmh>26&&r.kmh<48)
    }
    assert.ok(tap.radius<.8*full.radius)
    reference??={full,tap}
    assert.ok(Math.abs(full.radius/reference.full.radius-1)<.01)
    assert.ok(Math.abs(tap.radius/reference.tap.radius-1)<.01)
  }
})

test('100 ms 点油可起漂，帧间 W 立即增转，持续收油满左能掉头停下',t=>{
  const host=new EventTarget()
  t.after(bindDriveInput(host))
  for(const hz of rates){
    for(const gear of [1,2]){
      const {v,step}=replayCar(hz,gear)
      for(let i=0;i<hz*10;i++)step(1,i%(hz/5)<hz/10?1:0)
      assert.ok(v.drifting&&v.driveSlip>3)
      for(let i=0;i<hz/10;i++)step(1,0)
      const rpm=v.engineRpm,spin=v.axle.spin
      delete v.controls.throttle
      for(const name of ['keydown','keyup'])host.dispatchEvent(Object.assign(new Event(name),{code:'KeyW'}))
      advanceVehicleFrame(v,1/hz)
      assert.ok(v.engineRpm>rpm&&v.axle.spin>spin&&v.throttle===1)
      advanceVehicleFrame(v,1/hz)
      assert.ok(v.throttle>0&&v.throttle<.4)
    }
    const {rpm,peak,turn,stop}=lift(hz)
    assert.ok(rpm[1]>6000&&rpm.every((n,i)=>!i||n<rpm[i-1]))
    assert.ok(peak>100&&turn>145&&stop>1&&stop<7)
  }
})

test('GT3 M1/M2 从约 6000 转收油 200 ms，轮速惯量仍在',()=>{
  for(const hz of rates)for(const gear of [1,2]){
    const {v,step}=replayCar(hz,gear)
    for(let i=0;i<4*hz&&v.engineRpm<6000;i++)step(1,1)
    const rpm=v.engineRpm
    assert.ok(rpm>=6000&&rpm<6600&&v.axle.active)
    for(let i=0;i<hz/5;i++)step(1,0)
    assert.ok(v.engineRpm>3400&&v.engineRpm<rpm&&v.throttle>0)
  }
})

test('GT3 左右漂持续反打，满油 4 秒和新手点油 5 秒逐帧保持外打、同向侧滑和横摆',()=>{
  for(const sign of [1,-1])for(const tapping of [false,true]){
    const reference=[]
    for(const hz of rates){
      const r=counterHold(hz,sign,tapping,p=>{
        assert.equal(p.input,-sign)
        assert.ok(p.active&&p.broken&&p.driveSlip>4)
        assert.equal(p.wheelAngle,p.steer)
        assert.ok(-sign*p.wheelAngle>.03&&Math.abs(p.wheelAngle)<=.60)
        assert.ok(sign*p.driftAngle>.29&&sign*p.driftAngle<.90)
        assert.ok(sign*p.yawRate>.65)
        if(hz===30)reference.push(p)
        else if(Math.round(p.t*hz)%2===0){
          const prev=reference[Math.round(p.t*30)-1]
          for(const key of ['wheelAngle','driftAngle','yawRate'])
            assert.ok(Math.abs(p[key]-prev[key])<.01,key)
        }
      })
      assert.equal(r.sliding,hz*(tapping?5:4))
      assert.ok(r.maxOut-r.minOut>5)
    }
  }
})

test('后驱四款 M1/M2 持续反打点油维持侧滑，前轮和座舱同向，后轮空转',()=>{
  for(const id of rear)for(const gear of [1,2]){
    const {v,step}=replayCar(60,gear,id)
    for(const z of [1.2,-1.2])for(const x of [-.7,.7])v.wheels.push({front:z>0,z,x})
    for(let i=0;i<360;i++)step(1,1)
    for(let i=0;i<300;i++){
      step(-1,i%12<6?1:0)
      assert.ok(v.drifting&&v.yawRate>0&&v.driftAngle>.2,id)
      assert.ok(v.steer<0&&cockpitAngle(id,v.wheelAngle)<0,id)
      assert.ok(v.wheels.every(w=>w.front?w.angle<0:w.angle===0),id)
      assert.ok(v.rearWheelSpin>v.wheelSpin&&v.driveSlip>2,id)
    }
  }
})

test('反打控角、松反打加角、内打收圈，持续收油抓回地面后同一按键恢复普通转弯',()=>{
  for(const hz of rates){
    function drive(input,gas){
      const {v,step}=replayCar(hz)
      for(let i=0;i<6*hz;i++)step(1,1)
      for(let i=0;i<2*hz;i++)step(-1,1)
      let gripAt
      for(let i=0;i<2*hz;i++){
        step(input,gas(i))
        if(!v.axle.active&&gripAt===undefined){
          assert.ok(v.axle.slip<.86&&Math.abs(v.driftAngle)<.08)
          gripAt=i/hz
        }
      }
      return {beta:v.driftAngle,yaw:v.yawRate,radius:v.speed/v.yawRate,gripAt}
    }
    const counter=drive(-1,()=>1),free=drive(0,()=>1),inside=drive(1,()=>1)
    assert.ok(inside.beta>free.beta&&free.beta>counter.beta)
    assert.ok(inside.radius<free.radius&&free.radius<counter.radius)
    const taps=drive(-1,i=>Number(i%(hz/5)<hz/10))
    assert.ok(taps.beta>.3&&taps.beta<counter.beta)
    const coast=drive(-1,()=>0)
    assert.ok(coast.gripAt>.4&&coast.gripAt<2&&coast.yaw<0)
  }
})

test('点油反打中短松两键再按回，不能误触发钟摆换向',()=>{
  for(const hz of rates)for(const sign of [1,-1]){
    const {v,step}=replayCar(hz)
    for(let i=0;i<6*hz;i++)step(sign,1)
    for(let i=0;i<3*hz;i++){
      const pause=i>=hz&&i<hz*1.1
      step(pause?0:-sign,Number(!pause&&i%(hz/5)<hz/10))
      assert.ok(v.drifting&&v.yawRate*sign>0&&v.driftAngle*sign>.2)
    }
  }
})

test('GT3 点油八字实测轨迹交叉，横摆和侧滑依次过零，后轴不中断',()=>{
  for(const hz of rates)for(const gear of [1,2]){
    let prev
    const result=eight(hz,gear,p=>{
      if(prev){
        assert.ok(Math.abs(p.wheelAngle-prev.wheelAngle)*hz<5.01)
        assert.ok(Math.abs(p.yawRate-prev.yawRate)*hz<8)
        assert.ok(Math.abs(p.driftAngle-prev.driftAngle)*hz<2.3)
        assert.ok(Math.abs(p.speed-prev.speed)*hz<10)
      }
      prev=p
    })
    assert.ok(result.active&&result.minKmh>12&&result.minSpin>2)
    assert.equal(result.crossings,1)
    assert.ok(result.gap<1)
    for(const {yaw,beta,wheel} of result.transitions){
      assert.equal(yaw.length,1)
      assert.equal(beta.length,1)
      assert.ok(yaw[0]>.2&&yaw[0]<.45&&beta[0]>yaw[0]&&beta[0]<.95)
      assert.ok(wheel>beta[0]&&wheel<1.4)
    }
  }
})

test('松开方向自然退出，脚刹、路缘、撞击、暂停和接管清掉轮速差与余油',()=>{
  for(const cause of ['release','brake','kerb','collided','hitStopUntil','paused','autoDriving']){
    const {v,step}=replayCar(60)
    for(let i=0;i<360;i++)step(1,1)
    assert.ok(v.axle.active&&v.pedalTail&&v.driveSlip)
    if(cause==='brake')v.controls.brake=1
    else if(cause!=='release')v[cause]=cause==='hitStopUntil'?Infinity:true
    for(let i=0;i<(cause==='release'?90:1);i++)step(0,0)
    assert.ok(!v.axle.active&&!v.driveSlip&&!v.powerSlide&&!v.pedalTail,cause)
  }
})
