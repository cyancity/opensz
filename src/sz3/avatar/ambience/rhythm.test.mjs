import test from 'node:test'
import assert from 'node:assert/strict'
import {SHELTERS,STOPS,roadZ,EDGE} from '../../avenue/axis.js'
import {crossingLegs} from '../../avenue/signalLayout.js'
import {pedestrianPaths} from '../../avenue/walkSafety.js'
import {arms,armPoint,crossingDepth,crossings} from '../../geo/CoreStreets/layout.js'
import {safety} from '../crowdGround.js'
import {walkerStyle} from '../crowd.js'
import {bindPedestrians,keepSpeaker,nearestPedestrian,waveBack} from '../crowdMotion.js'
import {createSteering,resetPedestrian} from '../crowdSteering.js'
import {activity} from './gesture.js'
import {platformAt,safePause} from './rhythm.js'

function resident(x,d,phase=0,dir=-d,look='developer'){
  const sw=pedestrianPaths.length-(d>0?1:2)
  const {cum,pts}=pedestrianPaths[sw]
  const i=pts.findIndex(p=>p[0]>x)
  const s=cum[i-1]+(cum[i]-cum[i-1])*(x-pts[i-1][0])/(pts[i][0]-pts[i-1][0])
  const n={sw,s,speed:.305,dir,lat:-d*.25,style:walkerStyle(1,()=>.37,look)}
  n.style.phase=phase
  assert.ok(safety.place(n,pedestrianPaths[sw],true))
  resetPedestrian(n,0,480)
  return n
}

test('真实深南双向 14 座站亭前的候车姿态朝向来车，短停后沿原步道离开',t=>{
  let seen=0
  for(const [sx] of SHELTERS)for(const d of [-1,1]){
    const n=resident(sx+d*2,d),path=n.sw
    const advance=createSteering(1,pedestrianPaths,safety)
    const px=n.x+2,pz=n.z+1
    const step=()=>advance([n],1,.05,px,pz)
    const platform=platformAt(n.x,n.z)
    assert.equal(platform.d,d)
    assert.ok(safePause(n.x,n.z))
    for(let i=0;i<26;i++)step()
    assert.equal(n.routine.mode,2)
    assert.ok(n.paused&&n.placed)
    assert.ok(Math.cos(n.yaw-platform.face)>.98)
    const waiting=n.s
    for(let i=0;i<92;i++)step()
    assert.equal(n.s,waiting)
    for(let i=0;i<33;i++)step()
    assert.ok(!n.paused&&Math.abs(n.s-waiting)>.2)
    assert.equal(n.sw,path)
    seen++
  }
  assert.equal(seen,14)
  t.diagnostic('候车亭 '+seen+' 个方向，均经原始步道、碰撞与让行逻辑')
})

test('所有街道白条和福华三路两向横道、深南盲道和路口均不得驻足',t=>{
  let points=0
  for(const {x,z,dx,dz,span,count} of crossingLegs())for(let i=0;i<count;i++){
    const offset=span*(i/(count-1)-.5)
    for(const edge of [-.4,0,.4]){
      assert.equal(safePause(x-dz*offset+dx*edge,z+dx*offset+dz*edge),false)
      points++
    }
  }
  for(const {points:line} of crossings)for(const [x,z] of line)assert.ok(!safePause(x/5,z/5))
  for(const d of [-1,1]){
    for(const j of arms(d))for(const side of [-1,0,1]){
      const [x,z]=armPoint(j,d,crossingDepth(j,d),j.half*side)
      assert.equal(safePause(x/5,z/5),false)
    }
    for(const {x,half} of STOPS)for(const u of [x,x+half,x-half]){
      assert.ok(!safePause(u,roadZ(u,d)+d*(EDGE+.78)))
    }
    for(const [x] of SHELTERS)assert.ok(!safePause(x,roadZ(x,d)+d*(EDGE+1.12)))
  }
  t.diagnostic('通用斑马线中心与边缘 '+points+' 个采样，短停许可 0')
})

test('普通路人看手机时仍可招呼、交谈，靠近玩家或机动车立即腾出通道',t=>{
  const n=resident(-91.5,1,1)
  assert.equal(n.routine.carry,1)
  const step=createSteering(1,pedestrianPaths,safety)
  const walkers=[n]
  t.after(bindPedestrians({active:1,walkers}))
  function read(){
    n.routine.again=n.routine.check=0
    step(walkers,1,.05,n.x+1,n.z)
    assert.equal(activity(n),5)
    assert.ok(n.paused&&!platformAt(n.x,n.z))
  }
  read()
  const friend=nearestPedestrian(n.x+1,n.z)
  assert.ok(keepSpeaker(friend,n.x+1,n.z))
  assert.equal(waveBack(n.x+1,n.z,-Math.PI/2),'0')
  step(walkers,1,.05,n.x+1,n.z)
  assert.equal(n.routine.mode,0)
  assert.equal(activity(n),0)
  assert.ok(n.chat&&n.answer)
  for(let i=0;i<56;i++)step(walkers,1,.05,n.x+1,n.z)
  assert.ok(!n.answer&&!n.chat&&!n.paused)
  read()
  step(walkers,1,.05,n.x+.42,n.z)
  assert.equal(n.routine.mode,0)
  read()
  step(walkers,1,.05,n.x+1.4,n.z,false,true)
  assert.equal(n.routine.mode,0)
  assert.equal(n.generation,1)
  n.residentId='8573003'
  resetPedestrian(n,0,480)
  assert.equal(n.routine,null)
  delete n.residentId
  n.friendId='8573003'
  resetPedestrian(n,0,480)
  assert.equal(n.routine,null)
})

test('福田站双向晨跑按低帧上限步进，仍按原步道相互让行和通过',()=>{
  const a=resident(-93.2,1,1,1,'track'),b=resident(-90.8,1,1,-1,'dawn')
  const advance=createSteering(2,pedestrianPaths,safety)
  assert.ok(a.routine.jog&&b.routine.jog)
  for(let i=0;i<56;i++){
    advance([a,b],2,.1,-89,a.z+4)
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=.12)
    assert.ok(a.placed&&b.placed&&!a.routine.mode&&!b.routine.mode)
  }
  assert.ok(a.x>-91&&b.x<-93)
})

test('固定种子合成市民样本，早高峰运动装慢跑较多，三种随身物在各时段均可见',t=>{
  function coverage(minute){
    let seed=73
    const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
    const counts=[0,0,0,0,0]
    for(let i=0;i<3000;i++){
      const n={style:walkerStyle(i,random),lat:.25,yaw:0,speed:.31}
      resetPedestrian(n,i,minute)
      counts[n.routine.jog?4:n.routine.carry]++
      if(n.routine.jog)assert.ok(n.speed>.44&&n.speed<.52)
      else assert.equal(n.speed,.31)
    }
    return counts
  }
  const morning=coverage(480),noon=coverage(750)
  for(const counts of [morning,noon])assert.ok(counts.every(n=>n>60))
  assert.ok(morning[4]>1.7*noon[4]&&morning[4]<520)
  t.diagnostic('各 3000 例，空手/手机/杯/纸袋/慢跑，08时 '+morning.join('/')+'，12:30 '+noon.join('/'))
})
