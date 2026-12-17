import test from 'node:test'
import assert from 'node:assert/strict'
import {quality} from '../../perf/settings.js'
import {getTouchSettings,setTouchSettings} from '../touch/preferences.js'
import {wearFor} from '../carCondition.js'
import {clearImpactParticles,fillImpactParticles,impactParticles,impactFeedback,impactKick} from './impact.js'

const car=()=>({x:10,z:-15,yaw:0,groundY:.071,spec:{length:4.6},
  condition:100,speed:28,vx:0,vz:28,gear:1})
const pole={kind:'pole',x:2,z:-2.53,nx:0,nz:-1}
const tree={...pole,kind:'tree'}
function substitute(t,key,value){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>{
    if(descriptor)Object.defineProperty(globalThis,key,descriptor)
    else delete globalThis[key]
  })
}
test.beforeEach(()=>clearImpactParticles())

test('轻中重撞击对应 150/220/300 ms 脉冲，仅重撞给出 60 ms 物理暂停期限',()=>{
  for(const [speed,duration] of [[3,150],[8,220],[18,300]]){
    const v=car(),before=car()
    const strength=impactFeedback(v,speed,1000)
    assert.equal(strength,Math.min(1,.35+wearFor(speed)/22))
    assert.equal(v.hitStopUntil,duration===300?1060:undefined)
    assert.deepEqual({...v,hitStopUntil:undefined},{...before,hitStopUntil:undefined})
    assert.equal(impactKick(v,999),0)
    assert.equal(impactKick(v,1000),0)
    const first=impactKick(v,1000+.125*duration)
    const second=impactKick(v,1000+.4*duration)
    assert.ok(first>0&&first<=.028&&second<0&&Math.abs(second)<first)
    assert.ok(impactKick(v,1000+.84*duration)!==0)
    assert.equal(impactKick(v,1000+duration),0)
  }
})

test('多碰撞体和连续顶墙仅反馈一次，分离后可重撞，每辆车独立',()=>{
  const v=car()
  assert.equal(impactFeedback(v,22,0,pole),1)
  const n=fillImpactParticles(0)
  assert.ok(n>0)
  assert.equal(impactFeedback(v,22,0,tree),0)
  assert.equal(fillImpactParticles(0),n)
  for(let i=1;i<=120;i++)assert.equal(impactFeedback(v,22,i*16,pole),0)
  assert.equal(v.hitStopUntil,60)
  assert.equal(impactKick(v,1920),0)
  assert.equal(fillImpactParticles(1920),0)
  assert.equal(impactFeedback(car(),22,1920),1)
  assert.equal(impactFeedback(v,22,2200,tree),1)
  assert.equal(v.hitStopUntil,2260)
})

test('无效速度、倒退分离、轻微蹭碰不产生声画和顿帧',()=>{
  const v=car()
  for(const speed of [-12,0,1.7,NaN,Infinity,undefined]){
    assert.equal(impactFeedback(v,speed,100,pole),0)
  }
  assert.equal(impactFeedback(v,20,NaN,pole),0)
  assert.equal(impactFeedback(null,30,100,pole),0)
  assert.equal(impactKick(v,120),0)
  assert.equal(fillImpactParticles(110),0)
  assert.equal(v.hitStopUntil,undefined)
  const motion={}
  assert.ok(impactFeedback(motion,30,200,{kind:'pedestrian'}))
  assert.equal(impactKick(motion,240),0)
  assert.equal(fillImpactParticles(240),0)
  assert.deepEqual(motion,{})
})

test('树叶从树冠落下，火星朝接触法线飞散，接触点用场景单位，缺省位置由米换算',()=>{
  const {params,positions,motion}=impactParticles
  impactFeedback(car(),14,100,{...tree,x:0,z:0})
  const n=fillImpactParticles(100)
  assert.ok(n>0)
  const y=positions[1]
  for(let i=0;i<n;i++){
    assert.equal(params[i*3+1],1)
    assert.ok(Math.abs(positions[i*3])<=.241&&Math.abs(positions[i*3+2])<=.241)
    assert.ok(positions[i*3+1]>.55)
  }
  assert.ok(fillImpactParticles(900)>0)
  assert.ok(positions[1]<y&&motion[1]<0)
  assert.equal(fillImpactParticles(2000),0)
  impactFeedback(car(),20,2100,{kind:'pole',nx:0,nz:-5})
  const sparks=fillImpactParticles(2100)
  assert.ok(sparks>0)
  for(let i=0;i<sparks;i++){
    assert.equal(params[i*3+1],0)
    assert.ok(Math.abs(positions[i*3]-2)<.001)
    assert.ok(Math.abs(positions[i*3+2]-(-3+.46-.012))<.001)
    assert.ok(motion[i*3+2]<0)
  }
  assert.equal(fillImpactParticles(2600),0)
})

test('设施、墙面与交通车辆保留中重撞飞溅，路缘及行人只反馈碰撞，倒车火星落在车后',()=>{
  for(const kind of ['wall','traffic','facility','curb','pedestrian']){
    clearImpactParticles()
    const v=car()
    v.gear=-1
    assert.ok(impactFeedback(v,20,0,{kind}))
    const n=fillImpactParticles(0)
    if(kind==='curb'||kind==='pedestrian')assert.equal(n,0)
    else{
      assert.ok(n>0)
      assert.ok(impactParticles.positions[2]<v.z*.2)
      assert.ok(impactParticles.motion[2]>0)
    }
  }
})

test('低档保留飞溅，多车瞬时碰撞复用定长缓冲，过期与场景退出立即清空',t=>{
  const old=quality.effects
  t.after(()=>{quality.effects=old})
  quality.effects=0
  impactFeedback(car(),3,0,tree)
  const low=fillImpactParticles(0)
  assert.ok(low>0)
  clearImpactParticles()
  quality.effects=3
  impactFeedback(car(),3,0,tree)
  assert.ok(fillImpactParticles(0)>low)
  const snapshots=Object.values(impactParticles)
  for(let i=0;i<80;i++)impactFeedback(car(),30,0,i%2?pole:tree)
  const count=fillImpactParticles(10)
  assert.equal(count,impactParticles.positions.length/3)
  Object.values(impactParticles).forEach((arr,i)=>{
    assert.equal(arr,snapshots[i])
    assert.ok(arr.every(Number.isFinite))
  })
  clearImpactParticles()
  assert.equal(fillImpactParticles(11),0)
})

test('减弱动态时抑制粒子、震动和顿帧，实时切换时正在播放的脉冲失效',t=>{
  const pref={matches:false}
  substitute(t,'window',{matchMedia:()=>pref})
  const v=car()
  impactFeedback(v,20,0,pole)
  assert.ok(impactKick(v,45)>0)
  assert.ok(fillImpactParticles(45)>0)
  pref.matches=true
  assert.equal(impactKick(v,50),0)
  assert.equal(fillImpactParticles(50),0)
  const second=car()
  assert.equal(impactFeedback(second,24,50,pole),1)
  assert.equal(second.hitStopUntil,undefined)
  assert.equal(impactKick(second,90),0)
  assert.equal(fillImpactParticles(90),0)
  pref.matches=false
  assert.equal(impactKick(v,95),0)
  assert.equal(fillImpactParticles(95),0)
  substitute(t,'document',{hidden:true})
  assert.equal(impactFeedback(car(),10,120,tree),0)
})

test('真实混音链只收到一份三档合成声音，安卓震动依照设置和撞击档位',t=>{
  const durations=[],vibrations=[]
  const old=getTouchSettings()
  t.after(()=>setTouchSettings(old))
  const node=()=>({connect(){},disconnect(){},gain:{},playbackRate:{},
    start(){durations.push(this.buffer.duration)}})
  const ctx={currentTime:0,state:'running',destination:{},
    createBuffer:(_,size,rate)=>({duration:size/rate,getChannelData:()=>new Float32Array(size)}),
    createGain:node,createBufferSource:node}
  substitute(t,'window',{AudioContext:class{constructor(){return ctx}}})
  substitute(t,'navigator',{userAgent:'Android',vibrate(ms){vibrations.push(ms);return true}})
  setTouchSettings({vibration:true})
  for(const speed of [3,8,18]){
    const v=car()
    ctx.currentTime++
    impactFeedback(v,speed,1000,tree)
    impactFeedback(v,speed,1010,pole)
  }
  assert.deepEqual(durations,[.21,.38,.63])
  assert.deepEqual(vibrations,[30,55,80])
  setTouchSettings({vibration:false})
  ctx.currentTime++
  impactFeedback(car(),25,2000)
  assert.equal(vibrations.length,3)
  assert.equal(durations.length,4)
})
