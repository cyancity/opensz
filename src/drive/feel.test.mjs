// node --test --test-concurrency=1 src/drive/feel.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceVehicleFrame,createVehicleState} from './physics.js'

const degrees=180/Math.PI
const pulse=(i,hz)=>Number(i%(hz/2)<.3*hz)

function rig(id,hz,kmh=60){
  const v=createVehicleState({id},'car',0,0,0)
  const speed=kmh/3.6,gear=v.spec.redSpeeds.findIndex(red=>red>speed)+1
  Object.assign(v,{speed,vz:speed,gear,driving:true,bound:1e4})
  function step(steer,throttle,shift=false){
    v.controls={steer,throttle,shift}
    advanceVehicleFrame(v,1/hz)
  }
  return {v,step}
}

// 定速台架只补偿滑行阻力，保留速度矢量方向和所有转向状态。
function corner(id,hz,kmh){
  const {v,step}=rig(id,hz,kmh),rates=[]
  for(let i=0;i<2*hz;i++){
    const scale=kmh/3.6/v.speed
    v.vx*=scale
    v.vz*=scale
    v.speed=kmh/3.6
    step(1,0)
    assert.ok(!v.drifting&&!v.axle.active)
    rates.push(v.yawRate)
  }
  const steady=rates.at(-1)
  return {kmh,t63:(1+rates.findIndex(x=>x>=.63*steady))/hz,
    radius:v.speed/steady,wheel:v.wheelAngle*degrees}
}

// 从自动挡直行开始，另测按住 A+W 后 0.2 秒点一次 Shift。
// 失控看车头和行进方向的夹角，绕圆时累计偏航超过 120° 仍可控。
function enter(id,hz,kick=false){
  const {v,step}=rig(id,hz)
  let first=null,peak=0,held=0
  for(let i=0;i<7*hz;i++){
    step(1,1,kick&&i===hz/5)
    peak=Math.max(peak,Math.abs(v.driftAngle)*degrees)
    if(first===null){
      if(v.drifting)first=i
    }else{
      if(v.drifting&&v.driftAngle>0&&v.yawRate>0)held++
      if(i-first===3*hz)break
    }
  }
  return {v,step,entry:{start:first===null?null:(first+1)/hz,peak,held:held/hz}}
}

function sustain({v,step},hz,steer,seconds){
  let min=180,max=-180,minYaw=Infinity,drift=0,run=0,longest=0,out=0
  for(let i=0;i<seconds*hz;i++){
    step(steer,pulse(i,hz))
    const beta=v.driftAngle*degrees
    min=Math.min(min,beta)
    max=Math.max(max,beta)
    minYaw=Math.min(minYaw,v.yawRate)
    if(v.drifting)drift++
    if(v.wheelAngle<0)out++
    run=v.drifting&&beta>=20&&beta<=45?run+1:0
    longest=Math.max(longest,run)
  }
  return {min,max,minYaw,drift:drift/hz,band:longest/hz,out:out/hz}
}

// 此后一直处于抓地、近直行状态才算收车，避免把反摆过零的瞬间计成回正。
function release({v,step},hz){
  let straight=0,minBeta=0,minYaw=0
  for(let i=0;i<4*hz;i++){
    step(0,0)
    minBeta=Math.min(minBeta,v.driftAngle*degrees)
    minYaw=Math.min(minYaw,v.yawRate)
    if(v.axle.active||Math.abs(v.yawRate)>.1||Math.abs(v.driftAngle)>.04||Math.abs(v.steer)>.03)
      straight=(i+2)/hz
  }
  return {straight,minBeta,minYaw}
}

// 与漂移探针一致，60 km/h 自动挡，出现漂移后继续 A+W 0.4 秒。
function initiate(id,hz){
  const car=rig(id,hz),{v,step}=car
  let loss,i=0
  for(;i<hz*4&&!v.drifting;i++){
    step(1,1)
    if(v.axle.broken&&loss==null){
      assert.ok(v.axle.lossDemand>1&&v.axle.lossRearN>0)
      loss=i+1
    }
  }
  assert.ok(v.drifting&&loss!=null)
  assert.ok((i-loss)/hz>=.2&&(i-loss)/hz<=.5)
  for(let i=0;i<hz*.4;i++)step(1,1)
  return car
}

// 30 Hz 的半秒有 15 帧，半油交替按 8 帧、7 帧，避免每次取整多给油。
function throttlePulse(i,hz,duty){
  const period=hz/2,cycle=Math.floor(i/period)
  const on=Math.round((cycle+1)*duty*period)-Math.round(cycle*duty*period)
  return Number(i%period<on)
}

function probe(id,hz,steer,duty,seconds){
  const {v,step}=initiate(id,hz)
  let low=180,high=-180,minYaw=Infinity,freeError=0,outside=Infinity
  let sum=0,yaw=0,distance=0,count=0
  for(let i=0;i<hz*seconds;i++){
    const input=typeof steer==='function'?steer(i):steer
    step(input,throttlePulse(i,hz,duty))
    const beta=v.driftAngle*degrees
    low=Math.min(low,beta)
    high=Math.max(high,beta)
    minYaw=Math.min(minYaw,v.yawRate)
    if(!input&&i+1>=.3*hz){
      const u=v.speed*Math.cos(v.driftAngle),w=-v.speed*Math.sin(v.driftAngle)
      const free=Math.atan2(w+v.spec.wheelbase*v.axle.rear*v.yawRate,u)
      freeError=Math.max(freeError,Math.abs(v.wheelAngle-free)*degrees)
      outside=Math.min(outside,-v.wheelAngle)
    }
    if(i>=hz*seconds/2){
      count++
      sum+=beta
      distance+=v.speed
      yaw+=v.yawRate
    }
  }
  return {low,high,minYaw,freeError,outside,mean:sum/count,meanRadius:distance/yaw,
    beta:v.driftAngle*degrees,lock:v.wheelAngle*degrees,yaw:v.yawRate,radius:v.speed/v.yawRate}
}

for(const id of ['gpt-992-gt3','gpt-m4-f82'])for(const hz of [30,60]){
  test(id+' '+hz+' Hz 松方向自动反打，点油间歇不能把前轮拉直',()=>{
    const r=probe(id,hz,0,.5,5)
    assert.ok(r.outside>0&&r.freeError<=2&&r.low>8,JSON.stringify(r))
  })
  test(id+' '+hz+' Hz 同样五成点油，内打收圈、反打减角，一秒后轮角和姿态明确分开',()=>{
    const a=probe(id,hz,1,.5,1),d=probe(id,hz,-1,.5,1)
    assert.ok(a.beta-d.beta>=12&&a.lock-d.lock>=20,JSON.stringify({a,d}))
    assert.ok(a.yaw>d.yaw&&d.minYaw>0&&a.radius<d.radius)
  })
  test(id+' '+hz+' Hz 松方向以油门控制定圆，轻点方向能持续十秒',()=>{
    const [low,mid,high]=[.30,.55,.80].map(d=>probe(id,hz,0,d,10))
    assert.ok(mid.mean-low.mean>=5&&high.mean-mid.mean>=5,JSON.stringify({low,mid,high}))
    assert.ok(high.meanRadius>=1.12*mid.meanRadius&&mid.meanRadius>0)
    const taps=probe(id,hz,i=>Number(i%(hz/2)<hz/10),.55,10)
    assert.ok(taps.low>=20&&taps.high<=45&&taps.minYaw>0,JSON.stringify(taps))
  })
  test(id+' '+hz+' Hz 起漂后死按满舵全油两秒，累计车头转角不超过 120°',()=>{
    const {v,step}=rig(id,hz)
    for(let i=0;i<2*hz&&!v.drifting;i++)step(1,1)
    let turn=0
    for(let i=0;i<2*hz;i++){
      const prev=v.yaw
      step(1,1)
      turn+=Math.atan2(Math.sin(v.yaw-prev),Math.cos(v.yaw-prev))
      assert.ok(v.drifting&&turn>0&&turn*degrees<=120)
    }
  })
  test(id+' '+hz+' Hz 持续半油反打五秒不反转，松开所有键平顺收车',()=>{
    const held=probe(id,hz,-1,.5,5)
    assert.ok(held.minYaw>0&&held.low>8,JSON.stringify(held))
    const r=release(initiate(id,hz),hz)
    assert.ok(r.straight>0&&r.straight<=1.5&&r.minBeta> -1&&r.minYaw>-.05,JSON.stringify(r))
  })
  test(id+' '+hz+' Hz 持续反打到回抓，横摆在回抓前不反号',()=>{
    const {v,step}=initiate(id,hz)
    for(let i=0;i<10*hz&&v.axle.active;i++){
      step(-1,throttlePulse(i,hz,.5))
      assert.ok(v.yawRate>=0&&v.driftAngle>0)
    }
    assert.ok(!v.axle.active&&v.driftAngle*degrees<=5)
    for(let i=0;i<hz/2;i++)step(-1,0)
    assert.ok(v.yawRate<0)
  })
  test(id+' '+hz+' Hz 回到 5° 后立即全油，小舵量抓地加速，同速满舵仍可起漂',t=>{
    for(const correction of [0,-1]){
      // 每次重放完全相同的收车过程。只在首次过线后的下一帧分叉。
      for(const steer of [0,.3,-.3,1]){
        const {v,step}=initiate(id,hz)
        let i=0
        for(;i<3*hz&&Math.abs(v.driftAngle)*degrees>=5;i++)step(correction,0)
        assert.ok(i>0&&i<3*hz&&v.driftAngle>0)
        assert.ok(!v.drifting&&!v.axle.active&&!v.axle.broken)
        assert.ok(v.axle.gripDemand<.8)
        assert.equal(v.driveSlip,0)
        assert.equal(v.spinExtra,0)
        assert.ok(Math.abs(v.axle.spin-v.speed*Math.cos(v.driftAngle))<1e-6)
        const speed=v.speed
        let peak=0,again=0
        for(let j=0;j<2*hz;j++){
          step(steer,1)
          peak=Math.max(peak,Math.abs(v.driftAngle)*degrees)
          if(steer===1){
            if(v.drifting&&!again)again=(j+1)/hz
          }else{
            assert.ok(!v.drifting&&!v.axle.active&&peak<=6)
          }
        }
        if(steer===1)assert.ok(again>0&&again<2)
        else assert.ok(v.speed>speed+5)
        t.diagnostic(JSON.stringify({correction,steer,crossing:i/hz,kmh:speed*3.6,peak,again},
          (_,x)=>typeof x==='number'?+x.toFixed(3):x))
      }
    }
  })
  test(id+' '+hz+' Hz 收车稍早补油，经过 5° 也会回抓',()=>{
    const {v,step}=initiate(id,hz)
    for(let i=0;i<3*hz&&v.driftAngle*degrees>8;i++)step(-1,0)
    assert.ok(v.drifting&&v.driftAngle*degrees>5)
    let caught=false
    for(let i=0;i<2*hz;i++){
      step(.3,1)
      if(Math.abs(v.driftAngle)*degrees<5)caught=true
      if(caught)assert.ok(!v.axle.active&&!v.drifting&&Math.abs(v.driftAngle)*degrees<6)
    }
    assert.ok(caught)
  })
  test(id+' '+hz+' Hz 抓地入弯、自动挡起漂、点油、反打接回、松手收车',t=>{
    const grip=[60,100].map(kmh=>corner(id,hz,kmh))
    const car=enter(id,hz),kick=enter(id,hz,true)
    const hold=sustain(car,hz,1,10)
    const counter=sustain(car,hz,-1,4)
    const resume=sustain(car,hz,1,2)
    const coast=release(car,hz),fullLift=release(enter(id,hz),hz)
    t.diagnostic(JSON.stringify({grip,entry:car.entry,kick:kick.entry,hold,counter,resume,coast,fullLift},
      (_,x)=>typeof x==='number'?+x.toFixed(3):x))
    for(const r of grip){
      assert.ok(r.t63>0&&r.t63<=.25)
      if(r.kmh===100)assert.ok(r.wheel>=1.7&&r.radius>55&&r.radius<82)
      else assert.ok(r.radius>19&&r.radius<31)
    }
    for(const e of [car.entry,kick.entry]){
      assert.ok(e.start>0&&e.start<1&&e.peak<=60)
      assert.equal(e.held,3)
    }
    assert.equal(hold.band,10)
    assert.ok(counter.minYaw>0&&counter.min>0&&counter.out===4&&counter.drift===4)
    assert.ok(resume.minYaw>0&&resume.band===2&&resume.drift===2)
    for(const r of [coast,fullLift])assert.ok(r.straight>0&&r.straight<=1.25&&r.minBeta> -1&&r.minYaw>-.05)
  })
  test(id+' '+hz+' Hz 收油点一下反打后松手，不继续钟摆也能收车',()=>{
    const car=enter(id,hz)
    for(let i=0;i<hz/10;i++)car.step(-1,0)
    assert.ok(car.v.drifting)
    const end=release(car,hz)
    assert.ok(end.straight>0&&end.straight<1.4&&end.minBeta> -1&&end.minYaw>-.05)
  })
}
