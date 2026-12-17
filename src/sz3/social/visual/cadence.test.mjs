import test from 'node:test'
import assert from 'node:assert/strict'
import {blendPose,cycling,streetPose,roofPose} from '../pose.js'
import {validState,stateFrame} from '../roomRules.js'
import {createPresence} from '../presence.js'
import {propPose} from './props.js'
import {makeRide,stepRide} from '../../cycling/dynamics.js'
import {makeCadence} from './cadence.js'

const sz={pos:[1,2],y:.075,yaw:Math.PI/2,appearance:{look:'library',height:170}}
const normal=streetPose({...sz,cycle:{color:1,lift:0},moving:true})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)

test('街道骑行仍是 13 字段，双手不带商品，天台合影及乘车互不覆盖',()=>{
  const foot=streetPose(sz,null,{bags:2,right:'tea'})
  const hidden={get bags(){throw Error('hands')},get gesture(){throw Error('gesture')}}
  for(const color of [0,1,2])for(const pose of [0,1,2])for(const lift of [0,.22]){
    const cycle={color,lift,get id(){throw Error('dock')}}
    const s=streetPose({...sz,cycle,slide:1,moving:pose!==0,running:pose===2},null,hidden)
    assert.deepEqual(s,{...foot,pose,gesture:lift?31:30,left:color,right:0})
    assert.ok(validState(s)&&cycling(s))
    assert.deepEqual(JSON.parse(stateFrame(s)).state,s)
    assert.deepEqual(propPose(s,'walk',90),{gesture:null,hands:null})
    assert.deepEqual(propPose({...s,pose:4,left:5,right:4},'slide',90),{gesture:null,hands:null})
    assert.equal(streetPose({...sz,cycle,ride:{}},null,hidden).scene,'away')
    const drive=streetPose({...sz,cycle},{id:'city-crossover'},hidden)
    assert.equal(drive.pose,7)
    assert.equal(drive.gesture,0)
  }
  for(const color of [-1,3,4.5,'1',NaN,Infinity]){
    const bad=streetPose({...sz,cycle:{color,lift:Infinity}})
    assert.equal(bad.left,0)
    assert.equal(bad.gesture,30)
  }
  const roof=roofPose({x:0,z:0},sz,{bags:2,right:'phone'})
  for(let gesture=18;gesture<=31;gesture++){
    assert.ok(!cycling({...roof,gesture}))
    assert.equal(propPose({...roof,gesture},'idle',0).hands.left.pack.length,2)
  }
  assert.equal(cycling({...normal,car:1}),false)
  assert.equal(cycling({...normal,pose:6}),false)
  assert.deepEqual(blendPose(foot,{...normal,x:1.25},.35),{...normal,x:1.25})
  assert.deepEqual(blendPose(normal,{...foot,x:.8},.1),{...foot,x:.8})
  assert.equal(blendPose(normal,{...normal,x:2,gesture:31},.5).x,1.5)
})

test('15–120 Hz 踏频按实际路程，退车只转轮，静止、跨帧跳点均不空蹬',()=>{
  for(const hz of [15,30,60,120]){
    const cadence=makeCadence(),dt=1/hz
    const tick=metres=>cadence.advance({...normal,x:metres/5},dt)
    for(let i=0;i<2*hz;i++)tick(i*5/hz)
    const {wheel,pedal}=tick(10)
    near(wheel,10/.33)
    near(pedal,wheel/2.35)
    near(tick(9.9).wheel,9.9/.33)
    near(tick(9.9).pedal,pedal)
    near(tick(250).pedal,pedal)
    for(let i=0;i<hz;i++)tick(250)
    near(tick(250).speed,0)
    cadence.reset()
    near(tick(0).wheel,0)
    near(tick(0).pedal,0)
  }
})

test('同房 12 Hz 位置经接收缓冲插值，过 ±π 不反打，抬轮有界且复位',()=>{
  const presence=createPresence(()=>0)
  const initial={...normal,x:0,z:0,yaw:-Math.PI+.004}
  presence.roster([{id:2,name:1,online:true,state:initial}],1)
  const c=makeCadence(),dt=.084
  c.advance(initial,dt)
  for(let n=1;n<=12;n++){
    const state={...initial,yaw:Math.PI-.004*n,z:-n*.084,gesture:n<7?31:30}
    assert.ok(presence.update(2,state,n*84))
    const [{state:frame}]=presence.list('street',n*84+104)
    const f=c.advance(frame,dt)
    assert.ok(f.speed>0&&f.turn>0&&f.turn<.09&&f.lean>0&&f.lean<.1)
    assert.ok(f.lift>=0&&f.lift<=.22)
    if(n===6)near(f.lift,.22)
    if(n===12)near(f.lift,0)
  }
})

test('真实共享单车持续加速转弯，按 12 Hz 收包、30 Hz 显示的轮距和踏频与本地同步',()=>{
  const rider=makeRide(.62),pos=[0,0],presence=createPresence(()=>0)
  const state=()=>streetPose({...sz,pos,yaw:rider.yaw,moving:rider.speed>0,
    cycle:{color:1,lift:rider.lift}})
  presence.roster([{id:2,name:1,online:true,state:state()}],1)
  const cadence=makeCadence()
  let frame=cadence.advance(state(),1/30)
  for(let tick=1;tick<=480;tick++){
    const {dx,dz}=stepRide(rider,{forward:1,steer:.65*Math.cos(tick/85),lift:tick===160},1/120)
    pos[0]+=dx
    pos[1]+=dz
    if(tick%10===0)assert.ok(presence.update(2,state(),tick*1000/120))
    const rendered=tick-14
    if(rendered>0&&rendered%4===0){
      const [{state:s}]=presence.list('street',rendered*1000/120+104)
      frame=cadence.advance(s,1/30)
    }
  }
  for(let tick=468;tick<=480;tick+=4){
    const [{state:s}]=presence.list('street',tick*1000/120+104)
    frame=cadence.advance(s,1/30)
  }
  assert.ok(rider.wheel>25)
  assert.ok(Math.abs(frame.wheel-rider.wheel)<.03)
  assert.ok(Math.abs(frame.pedal-rider.pedal)<.015)
})
