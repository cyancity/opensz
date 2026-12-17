// node tools/drive-replay.mjs [--trace]
// Flat ground, no obstacles. Only timed inputs change during a run.
import {createVehicleState,advanceVehicleFrame} from '../src/drive/physics.js'
import {paddle} from '../src/drive/transmission.js'

const deg=180/Math.PI
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
const pulse=(i,hz)=>Number(i%(hz/2)<.3*hz)

export function replayCar(hz,gear=1,id='gpt-992-gt3'){
  const v=createVehicleState({id},'car',0,0,0)
  Object.assign(v,{driving:true,bound:1e4,controls:{steer:0,throttle:0}})
  if(gear)paddle(v,gear===1?-1:1)
  while(v.shiftLeft>0)advanceVehicleFrame(v,1/hz)
  let frame=0
  function step(steer,throttle){
    v.controls.steer=steer
    v.controls.throttle=throttle
    advanceVehicleFrame(v,1/hz)
    return ++frame/hz
  }
  return {v,step}
}

function sample(v,t){
  const {x,z,yawRate,driftAngle,wheelAngle,driveSlip,engineRpm,speed,axle}=v
  return {t,x,z,yawRate,driftAngle,wheelAngle,driveSlip,engineRpm,speed,
    slip:axle.slip,normal:axle.normal,active:axle.active,broken:axle.broken}
}

export function circle(hz,pulsed=false,trace){
  const {v,step}=replayCar(hz)
  const s=v.axle
  let entry,loss,visible,counter,distance=0,bend=0
  for(let i=0;i<20*hz;i++){
    const {x,z,velYaw}=v
    const t=step(1,pulsed?pulse(i,hz):1)
    if(s.active)entry??=t-s.elapsed
    if(s.broken)loss??={t:entry+s.lossAt,kmh:s.lossSpeed*3.6,rearN:s.lossRearN}
    if(v.drifting)visible??={t,kmh:v.speed*3.6}
    if(v.drifting&&v.wheelAngle<0)counter??=t
    // Effective radius from actual travel and velocity heading, even
    // when the nose sweeps faster than the path during a throttle pulse.
    if(i>=12*hz){
      distance+=Math.hypot(v.x-x,v.z-z)
      bend+=angle(v.velYaw-velYaw)
    }
    trace?.(sample(v,t))
  }
  return {entry,loss,visible,counter,massKg:v.spec.massKg,inertia:s.inertia,
    radius:distance/bend,kmh:distance/8*3.6,end:sample(v,20)}
}

export function lift(hz,trace){
  const {v,step}=replayCar(hz)
  for(let i=0;i<8*hz;i++)step(1,1)
  const rpm=[v.engineRpm]
  let turn=0,peak=0,stop=null
  for(let i=1;i<=8*hz;i++){
    const yaw=v.yaw
    const t=step(1,0)
    turn+=angle(v.yaw-yaw)
    peak=Math.max(peak,Math.abs(v.driftAngle))
    if(i%(hz/5)===0&&i<=hz)rpm.push(v.engineRpm)
    trace?.(sample(v,t))
    if(!v.speed){stop=i/hz;break}
  }
  return {rpm,turn:turn*deg,peak:peak*deg,stop}
}

// 复现实玩操作。只在诊断回放里截取写入位置，游戏每帧不需要采集调用栈。
export function counterHold(hz,sign,tapping,trace){
  const {v,step}=replayCar(hz)
  const entry=tapping?2:6,hold=tapping?5:4
  for(let i=0;i<entry*hz;i++)step(sign,1)
  let wheel=v.wheelAngle,writer
  if(trace&&process.argv.includes('--trace')){
    Object.defineProperty(v,'wheelAngle',{get:()=>wheel,set(value){
      writer=new Error().stack.split('\n')[2].trim()
      wheel=value
    }})
  }
  let minOut=Infinity,maxOut=0,minBeta=Infinity,maxBeta=0,minYaw=Infinity,sliding=0
  for(let i=0;i<hold*hz;i++){
    writer=undefined
    const gas=tapping?Number(i%(hz/5)<hz/10):1
    step(-sign,gas)
    const beta=sign*v.driftAngle*deg,out=-sign*v.wheelAngle*deg
    minOut=Math.min(minOut,out)
    maxOut=Math.max(maxOut,out)
    minBeta=Math.min(minBeta,beta)
    maxBeta=Math.max(maxBeta,beta)
    minYaw=Math.min(minYaw,sign*v.yawRate)
    if(v.axle.active&&v.axle.broken&&v.drifting)sliding++
    trace?.({...sample(v,(i+1)/hz),input:-sign,gas,steer:v.steer,writer})
  }
  return {entry,hold,sliding,frames:hold*hz,minOut,maxOut,minBeta,maxBeta,minYaw}
}

// Verify an actual crossing of the two lobes, independent of steering sign.
function intersects(p,q,r,s){
  const side=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
  return side(p,q,r)*side(p,q,s)<0&&side(r,s,p)*side(r,s,q)<0
}

export function eight(hz,gear,trace){
  const {v,step}=replayCar(hz,gear)
  const entry=gear===1?6:6.5,hold=gear===1?4.5:4.4
  const frames=Math.round(hold*hz)
  // 每个钟摆前，收油时先点一下反打，放开，再反打给油。
  const flick=(sign,left)=>left>(gear===1?hz/5:hz/10)?sign:left>(gear===1?hz/10:hz/30)?-sign:0
  let i=0
  while(i<entry*hz)step(flick(1,entry*hz-i),pulse(i++,hz))
  const path=[sample(v,entry)],transitions=[]
  let minSpeed=Infinity,minSpin=Infinity,active=true
  for(const sign of [-1,1]){
    const event={yaw:[],beta:[],wheel:null}
    for(let j=1;j<=frames;j++){
      const input=sign<0?flick(sign,frames-j+1):sign
      const old=path.at(-1),t=step(input,pulse(i++,hz))
      const p=sample(v,t)
      path.push(p)
      trace?.(p)
      minSpeed=Math.min(minSpeed,v.speed)
      minSpin=Math.min(minSpin,v.driveSlip)
      active&&=v.axle.active
      if((old.yawRate>0)!==(v.yawRate>0))event.yaw.push(j/hz)
      if((old.driftAngle>0)!==(v.driftAngle>0))event.beta.push(j/hz)
      if(event.beta.length&&sign*v.wheelAngle<0)event.wheel??=j/hz
    }
    transitions.push(event)
  }
  let crossings=0
  for(let j=1;j<=frames;j++)for(let k=frames+1;k<path.length;k++)
    if(intersects(path[j-1],path[j],path[k-1],path[k]))crossings++
  return {gear,entry,hold,transitions,crossings,active,minKmh:minSpeed*3.6,minSpin,
    gap:Math.hypot(v.x-path[0].x,v.z-path[0].z)}
}

if(import.meta.main){
  const print=(label,data)=>console.log(label,JSON.stringify(data,
    (_,x)=>typeof x==='number'?Number(x.toFixed(3)):x))
  for(const hz of [30,60]){
    const run=label=>process.argv.includes('--trace')?p=>print(hz+' Hz '+label,p):undefined
    console.log(hz+' Hz · GT3 平地无手刹，时间单位秒，角速度 rad/s，轮角和侧滑角 rad，速度 m/s')
    print('M1 满油左转，12–20 秒平均半径（米）',circle(hz,false,run('满油')))
    print('M1 按 300 ms 松 200 ms',circle(hz,true,run('点油')))
    print('第 8 秒收油满左，每 0.2 秒转速及车头累计转角、最大侧滑角（度）',lift(hz,run('收油')))
    for(const sign of [1,-1])for(const taps of [false,true]){
      const label=(sign===1?'左漂持续按 D':'右漂持续按 A')+(taps?'，W 按松各 100 ms':'，持续 W')
      print(label+'，向外轮角和同向侧滑角（度），同向横摆（rad/s）',counterHold(hz,sign,taps,run(label)))
    }
    for(const gear of [1,2])print('点油八字，换向前收油点放反打，再反打给油',eight(hz,gear,run('M'+gear)))
  }
}
