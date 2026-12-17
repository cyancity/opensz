import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import models from '../../cars/models/gpt.js'
import {advanceVehicleFrame,createVehicleState} from '../../drive/physics.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {riverBridges} from '../geo/riverBridges.js'
import {roadSession} from './roadSession.js'
import {makeRanges,uploadSegments} from './skidSegments.js'
import {makeTrails,sampleTrails,oldest} from './skidTrail.js'

const car=()=>({driving:true,condition:100,speed:20,x:0,z:0,yaw:0,skidIntensity:1,drifting:true})
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`)

// Visit every new triangle, including both sides of a ring wrap. Measure area
// as well as height so a missing strip cannot pass by hiding the bad triangles.
function check(t,floor,now){
  const p=t.positions,area=[0,0]
  let max=0
  function point(a,b,c,u,v,w){
    const x=p[a]*u+p[b]*v+p[c]*w,y=p[a+1]*u+p[b+1]*v+p[c+1]*w
    const z=p[a+2]*u+p[b+2]*v+p[c+2]*w
    const err=Math.abs((y-floor(x,z))*5000-24)
    assert.ok(err<5,`${now} at ${x} ${z} off by ${err} mm`)
    max=Math.max(max,err)
  }
  for(let i=t.dirty*12;i<(t.dirty+t.written)*12;i+=3){
    const a=t.index[i]*3,b=t.index[i+1]*3,c=t.index[i+2]*3
    assert.equal(t.params[a],Math.fround(now))
    area[+(i%12>=6)]+=Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[c]-p[a])*(p[b+2]-p[a+2]))/2
    point(a,b,c,1/3,1/3,1/3)
    for(let k=0;k<4;k++){
      const u=k/4
      point(a,b,c,u,1-u,0)
      point(b,c,a,u,1-u,0)
      point(c,a,b,u,1-u,0)
    }
  }
  return {max,area}
}

test('GT3 crosses the deck, ramp and paving seam without bridging a riser',ctx=>{
  const b=riverBridges.find(r=>r.x===-217.5&&r.z===-85)
  const model=models.find(m=>m.id==='gpt-992-gt3')
  const body=model.build(THREE)
  body.updateMatrixWorld(true)
  const rear=body.userData.wheels.map(w=>new THREE.Box3().setFromObject(w).getCenter(new THREE.Vector3()))
    .filter(w=>w.z<0).map(({x:lx,z:lz})=>({lx,lz}))
  assert.equal(rear.length,2)
  const v=createVehicleState(model,'car',(b.x+6*b.s)*5,(b.z+6*b.c)*5,Math.atan2(-b.s,-b.c))
  Object.assign(v,{bound:1e4,driving:true,_px:v.x,_pz:v.z,_pyaw:v.yaw,rearWheelWorld:rear})
  const session=roadSession(()=>assert.fail('unexpected impact'),()=>{})
  const state={day:1,minute:600},t=makeTrails()
  const step=(car,dt,ms)=>session.advance(car,dt,state,ms)
  let max=0,minCoverage=1,frames=0
  for(let i=1;i<=150;i++){
    session.switchTo(v)
    v.controls={throttle:i<97?1:0,handbrake:i>=97,steer:i>=112?.34:0}
    advanceVehicleFrame(v,1/30,[],step,i/30*1000,i/30*1000)
    sampleTrails(t,v,i/30,3,streetFloorAt)
    if(i===140||i===141)assert.ok(t.written>1)
    if(!t.written)continue
    frames++
    const result=check(t,streetFloorAt,i/30)
    max=Math.max(result.max,max)
    for(const side of [0,1]){
      const a=side?t.prevRight:t.prevLeft,b=side?t.right:t.left
      const expected=Math.abs((a.dx+b.dx)*(b.z-a.z)-(a.dz+b.dz)*(b.x-a.x))
      minCoverage=Math.min(minCoverage,result.area[side]/expected)
      const k=(t.haze+side)*3
      near(t.fog[k],b.x)
      near(t.fog[k+1],streetFloorAt(b.x,b.z)+.0048+.018)
      near(t.fog[k+2],b.z)
    }
  }
  session.switchTo(null)
  ctx.diagnostic(JSON.stringify({frames,minCoverage,maxErrorMm:max}))
  assert.equal(frames,53)
  assert.ok(minCoverage>.99)
})

for(const hz of [4,5,2])test(`${hz} Hz continued braking emits short strips and paired smoke at minimum quality`,()=>{
  const v=createVehicleState({id:'gpt-992-gt3'},'car',0,0,0)
  Object.assign(v,{driving:true,speed:22,vz:22,controls:{steer:0,handbrake:false}})
  const t=makeTrails(),floor=(x,z)=>.06+.025*x-.035*z
  let drifts=0,puffs=0
  for(let i=1;i<=9;i++){
    const now=i/hz
    advanceVehicleFrame(v,1/hz,[],null,now*1000,now*1000)
    sampleTrails(t,v,now,0,floor)
    if(v.drifting)drifts++
    if(i>2){
      assert.equal(t.written,4)
      assert.ok(t.haze>=0)
      puffs+=2
      check(t,floor,now)
      for(let j=t.dirty;j<t.next;j++){
        for(const side of [0,12]){
          const k=j*24+side
          if(j)assert.deepEqual(t.positions.slice(k,k+6),t.positions.slice(k-18,k-12))
          assert.ok(Math.hypot(t.positions[k]-t.positions[k+6],t.positions[k+2]-t.positions[k+8])<.2)
        }
      }
    }
    v.controls={steer:.9,handbrake:true}
  }
  assert.ok(drifts>0)
  assert.equal(puffs,14)
  sampleTrails(t,null,t.last+59.999)
  assert.equal(t.pairs,4)
  sampleTrails(t,null,t.last+60)
  assert.equal(t.pairs+t.smoke,0)
})

test('low rate cannot extend the physics envelope, draw a sideways warp or bridge a pause',()=>{
  for(const patch of [{z:5},{z:100},{x:3},{z:-3},{yaw:Math.PI,z:3},{paused:true,z:3}]){
    const t=makeTrails(),v={...car(),vx:0,vz:20}
    sampleTrails(t,v,0)
    Object.assign(v,patch)
    sampleTrails(t,v,.25)
    assert.equal(t.pairs+t.smoke,0)
    v.paused=false;v.z+=3
    sampleTrails(t,v,2)
    assert.equal(t.pairs+t.smoke,0)
  }
})

test('sustained seams keep the oldest live mark and reuse storage across multi-slot wraps',()=>{
  const t=makeTrails(),v=car(),floor=(x,z)=>z%1<.5?.055:.0775
  const refs=[t.positions,t.params,t.births,t.segments.layers,t.fog,t.mist]
  let wraps=0
  for(let i=0;i<4*150;i++){
    const now=i/4
    v.z+=3
    sampleTrails(t,v,now,0,floor)
    if(!i)continue
    assert.ok(t.written>=4&&t.pairs<=t.births.length&&t.smoke<=t.vapour.length)
    if(t.dirty+t.written>t.births.length){
      wraps++
      check(t,floor,now)
    }
    if(now>61)near(t.births[oldest(t)],now-59.75)
  }
  assert.ok(wraps>0)
  const after=[t.positions,t.params,t.births,t.segments.layers,t.fog,t.mist]
  refs.forEach((r,i)=>assert.equal(r,after[i]))
})

test('48 Hz riding a longitudinal kerb keeps both banks and never overwrites live slots',()=>{
  const t=makeTrails(),v=car(),floor=x=>x<-.154?.05:.0775
  let first=0,previous=null
  for(let i=0;i<=48*70;i++){
    const now=i/48
    v.z+=v.speed/48
    sampleTrails(t,v,now,3,floor)
    assert.ok(t.pairs<=t.births.length&&t.smoke<=t.vapour.length)
    if(!t.written)continue
    assert.equal(t.written,2)
    const k=t.dirty*24
    if(previous!==null)assert.equal(t.positions[k+2],previous)
    previous=Math.max(t.positions[k+5],t.positions[k+8])
    if(i%15===0){
      const {area}=check(t,floor,now)
      near(area[0]/area[1],1,.005)
    }
    if(!first)first=now
    if(now<first+60)assert.equal(t.births[oldest(t)],first)
  }
  assert.ok(t.pairs>=2878)
})

test('a multi-section upload wraps both attributes and reuses Three update descriptors',()=>{
  const r=makeRanges()
  const attrs={position:new THREE.BufferAttribute(new Float32Array(96),3),
    parameters:new THREE.BufferAttribute(new Float32Array(96),3)}
  uploadSegments(attrs,r,24,16)
  for(const a of Object.values(attrs)){
    assert.deepEqual(a.updateRanges,[{start:72,count:24},{start:0,count:24}])
    assert.equal(a.version,1)
  }
  const [first,wrapped]=attrs.position.updateRanges
  uploadSegments(attrs,r,0,8)
  assert.deepEqual(attrs.position.updateRanges,[{start:0,count:24}])
  uploadSegments(attrs,r,16,24)
  assert.equal(attrs.position.updateRanges[0],first)
  assert.equal(attrs.position.updateRanges[1],wrapped)
  assert.equal(attrs.position.version,3)
  assert.deepEqual(attrs.parameters.updateRanges,[{start:48,count:48},{start:0,count:24}])
})

test('a narrow raised strip off the midpoint is isolated on both tyres',()=>{
  const t=makeTrails(),v=car()
  const floor=(x,z)=>z>-.235&&z<-.195?.0775:.055
  sampleTrails(t,v,0,2,floor)
  v.z=1
  sampleTrails(t,v,.05,2,floor)
  assert.ok(t.written>=3)
  const {area}=check(t,floor,.05)
  for(const a of area)near(a,.2*2*.2*1.87*.071,.00005)
  assert.ok(t.positions.slice(0,t.written*24).some((y,i)=>i%3===1&&y>.08))
})
