import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import models from '../../cars/models/gpt.js'
import {createVehicleState,advanceVehicleFrame} from '../../drive/physics.js'
import {paddle} from '../../drive/transmission.js'
import {SMOKE_LIFE,firstPuff,makeTrails,sampleTrails} from './skidTrail.js'
import {smokeRate} from './tyreSmoke.js'

const near=(a,b,e=.00001)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`)
const mock=()=>({kind:'car',driving:true,condition:100,speed:8,
  x:0,z:0,yaw:0,skidIntensity:1,drifting:true})
const model=models.find(m=>m.id==='gpt-992-gt3')
const body=model.build(THREE)
body.updateMatrixWorld(true)
const centres=body.userData.wheels.map(w=>new THREE.Box3().setFromObject(w).getCenter(new THREE.Vector3()))
const rear=centres.filter(w=>w.z<0).map(({x:lx,z:lz})=>({lx,lz}))

test('Both real rear contact patches emit on their own surface, with no front sources or attached old puffs',()=>{
  assert.equal(centres.length,4)
  assert.equal(rear.length,2)
  const floor=(x,z)=>.068+.015*x+.005*z
  for(const yaw of [0,.47,Math.PI/2,Math.PI,-2.43]){
    const t=makeTrails(),v={...mock(),rearWheelWorld:rear,yaw}
    const s=Math.sin(yaw),c=Math.cos(yaw)
    sampleTrails(t,v,1,3,floor)
    // A 13 cm render step is below the rubber strip threshold.
    v.x=.13*s;v.z=.13*c
    sampleTrails(t,v,1+1/60,3,floor)
    assert.equal(t.pairs,0)
    assert.equal(t.smoke,2)
    for(let i=0;i<2;i++){
      const w=rear[i],x=5*t.fog[3*i]-v.x,z=5*t.fog[3*i+2]-v.z
      near(x*c-z*s,w.lx)
      near(x*s+z*c,w.lz)
      assert.ok(x*s+z*c<0)
      near(t.fog[3*i+1],floor(t.fog[3*i],t.fog[3*i+2])+.0228)
      assert.equal(t.mist[4*i+3],i?1:-1)
      const a=Math.atan2(t.outflow[2*i],t.outflow[2*i+1])
      assert.ok(Math.sin(a-yaw)*w.lx>0&&Math.cos(a-yaw)<0)
    }
    const first=t.fog.slice(0,6)
    v.x+=.32*s;v.z+=.32*c;v.yaw+=.065
    sampleTrails(t,v,1.06,3,floor)
    assert.deepEqual(t.fog.slice(0,6),first)
  }
})

test('Rear spin can smoke before travel. Idle, launch, airborne and a stale impact cannot emit',()=>{
  const v={...mock(),speed:0,driveSlip:8,powerSlide:.8,throttle:1,skidIntensity:0,drifting:false}
  for(const patch of [{driveSlip:0},{powerSlide:0},{throttle:0},{driving:false},{launchHold:.2},
    {launchReady:true},{y:.8},{paused:true},{kind:'moto'},{hitStopUntil:1200},{condition:0}]){
    const t=makeTrails(),car={...v,...patch}
    sampleTrails(t,car,1)
    sampleTrails(t,car,1.05)
    assert.equal(t.smoke,0)
  }
  const t=makeTrails()
  for(let i=0;i<=60;i++)sampleTrails(t,v,i/60,2)
  assert.ok(t.smoke>=38)
  assert.equal(t.pairs,0)
  for(let i=0;i<t.smoke;i++){
    // Both jets point backwards at standstill, with slight lateral
    // separation that survives quantisation even under full power.
    const j=2*i
    assert.ok(t.outflow[j+1]<-120)
    assert.ok(t.outflow[j]*(i%2?1:-1)>0)
    near(Math.hypot(t.outflow[j],t.outflow[j+1])/127,1,.006)
  }
})

test('Tyre heat bridges a short lift, fades on release and never bridges a switch, jump or stop',()=>{
  const t=makeTrails(),v=mock()
  for(let i=0;i<=40;i++){
    v.z+=v.speed/60
    if(i===10){v.skidIntensity=0;v.drifting=false}
    sampleTrails(t,v,i/60,3)
    if(i===22){
      const last=(t.puff+t.vapour.length-2)%t.vapour.length
      assert.ok(t.lastSmoke>.3&&t.mist[last*4+1]<.6)
      assert.equal(t.dirty,-1)
    }
  }
  assert.ok(t.lastSmoke>.32&&t.lastSmoke<.49)
  const count=t.smoke
  v.z+=9;v.skidIntensity=1
  sampleTrails(t,v,.7,3)
  sampleTrails(t,{...v},.75,3)
  sampleTrails(t,{...v,speed:0},.8,3)
  assert.equal(t.smoke,count)
  sampleTrails(t,null,t.lastSmoke+SMOKE_LIFE+.01)
  assert.equal(t.smoke,0)
  assert.equal(t.source.car,null)
})

test('Production M1/M2 physics keeps paired emissions through throttle pulses and two countersteers',ctx=>{
  let min=1,maxGap=0,low=0,high=0
  for(const hz of [15,30,60,120])for(const level of [0,3])for(const gear of [1,2]){
    const t=makeTrails(),v=createVehicleState(model,'car',0,0,0)
    Object.assign(v,{bound:1e4,driving:true,rearWheelWorld:rear,controls:{}})
    paddle(v,-1)
    if(gear===2)paddle(v,1)
    const cycle=gear===1?3:4
    let last=0
    const budget=2*Math.ceil(smokeRate(level)*SMOKE_LIFE)
    for(let i=0;i<hz*11;i++){
      const time=i/hz
      v.controls.steer=time<cycle||time>=2*cycle?1:-1
      v.controls.throttle=time<1||time%.5<.3?1:0
      advanceVehicleFrame(v,1/hz,null,null,time*1000,time*1000)
      sampleTrails(t,v,time,level)
      assert.ok(t.smoke<=budget&&t.smoke%2===0)
      if(level)high=Math.max(high,t.smoke)
      else low=Math.max(low,t.smoke)
      if(t.hazeCount){
        assert.equal(t.hazeCount%2,0)
        near(t.vapour[t.haze],time)
        near(t.vapour[t.haze+1],time)
        const indices=t.cloudIndex.subarray(firstPuff(t),firstPuff(t)+t.smoke)
        for(let k=1;k<indices.length;k++)assert.ok(t.vapour[indices[k]]>=t.vapour[indices[k-1]])
        if(time>2.6){
          min=Math.min(min,t.mist[4*t.haze+1])
          maxGap=Math.max(maxGap,time-last)
        }
        last=time
      }
      if(time>2.6){
        assert.ok(time-last<=1/smokeRate(level)+1/hz)
        assert.ok(t.smoke>=20)
      }
    }
  }
  assert.ok(min>.32&&maxGap<.15)
  ctx.diagnostic(JSON.stringify({low,high,minHeat:min,maxGap}))
})

test('Two rear wheels emit independently at distinct track-width contacts with opposite lateral outflow',()=>{
  const trackM=Math.abs(rear[1].lx-rear[0].lx)
  assert.ok(trackM>1.2)
  const floor=x=>x<0?.06:.09
  const t=makeTrails(),v={...mock(),speed:0,driveSlip:7,powerSlide:.9,throttle:1,
    skidIntensity:0,drifting:false,rearWheelWorld:rear,yaw:.35}
  sampleTrails(t,v,0,2,floor)
  sampleTrails(t,v,.05,2,floor)
  assert.equal(t.smoke,2)
  const dx=(t.fog[3]-t.fog[0])*5,dz=(t.fog[5]-t.fog[2])*5
  near(Math.hypot(dx,dz),trackM,1e-4)
  assert.notEqual(t.fog[1],t.fog[4])
  assert.equal(t.mist[3],-1)
  assert.equal(t.mist[7],1)
  assert.ok(t.outflow[0]!==t.outflow[2]||t.outflow[1]!==t.outflow[3])
})
