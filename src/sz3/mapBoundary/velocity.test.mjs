import test from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../../../public/chunks/manifest.json' with {type:'json'}
import {createVehicleState,advanceVehicleFrame,stepVehicle} from '../../drive/physics.js'
import {SCENE_BOUNDS as b} from '../geo/scale.js'
import {roadSession} from '../motoring/roadSession.js'
import {buildBoundary} from './geometry.js'
import {createBoundaryHint} from './boundary.js'
import {fleetBounds} from './travel.js'
import {easeVehicle,guardVehicle,outwardLimit} from './velocity.js'

const city=buildBoundary(manifest)
const close=(a,b,error=1e-7)=>assert.ok(Math.abs(a-b)<error,a+' / '+b)
function car(x,z,yaw,speed=0){
  const v=createVehicleState({id:'city-hatch'},'car',x*5,z*5,yaw)
  return Object.assign(v,{_px:x*5,_pz:z*5,_pyaw:yaw,groundY:.06,
    controls:{throttle:speed<0?0:1,steer:0,brake:speed<0?1:0},
    driving:true,bound:fleetBounds,speed,vx:Math.sin(yaw)*speed,vz:Math.cos(yaw)*speed})
}
const margin=v=>Math.min(v.x-fleetBounds.xmin,fleetBounds.xmax-v.x,
  v.z-fleetBounds.zmin,fleetBounds.zmax-v.z)-1.2

function drive(v,period,dt,area=city){
  const notices=[],faults=[],state={day:1,minute:600}
  let time=0,peak=Math.abs(v.speed),previous=peak,slowed=Infinity,stopped=Infinity
  let minGap=margin(v),lastGap=minGap
  const hint=createBoundaryHint(msg=>notices.push({time,msg}),()=>area,()=>time*1000)
  const road=roadSession(q=>faults.push(q.kind),code=>faults.push(code))
  function onStep(q,h,now) {
    road.advance(q,h,state,now)
    const speed=Math.abs(q.speed)
    assert.ok(!q.collided && !q.impact && !q.pendingImpact)
    assert.ok(margin(q)>0)
    minGap=Math.min(minGap,margin(q))
    assert.ok(margin(q)<=lastGap+1e-6)
    if(speed<previous-.00001){
      // Verify a slow-down, not a velocity flip or a one-frame stop.
      if(previous>1) assert.ok(speed>.88*previous)
      if(!Number.isFinite(slowed)) slowed=time
    }
    if(speed===0 && !Number.isFinite(stopped)) stopped=time
    if(Number.isFinite(stopped)) assert.equal(speed,0)
    peak=Math.max(speed,peak)
    previous=speed
    lastGap=margin(q)
  }
  hint(v.x/5,v.z/5)
  for(let i=0;i<Math.ceil(period/dt);i++){
    time+=dt
    road.switchTo(v)
    advanceVehicleFrame(v,dt,[],onStep,time*1000)
    hint(v.x/5,v.z/5)
  }
  assert.equal(v.condition,100)
  assert.deepEqual(faults,[])
  return {notices,peak,slowed,stopped,minGap}
}

test('车队界限沿用原场地，四向实车先提示、渐停、保持无撞击，低帧亦能转入倒车',t=>{
  const cases=[[b.xmin+26,-250,-Math.PI/2],[b.xmax-26,-200,Math.PI/2],
    [-300,b.zmin+26,Math.PI],[-300,b.zmax-26,0]]
  for(const dt of [1/60,.15]) for(const [x,z,yaw] of cases){
    const v=car(x,z,yaw,18)
    const r=drive(v,12,dt,dt===.15?null:city)
    assert.ok(r.peak>25)
    assert.equal(r.notices.length,1)
    assert.ok(r.notices[0].time<r.slowed && r.slowed<r.stopped && r.stopped<11)
    assert.ok(r.minGap>0 && r.minGap<.0041)
    if(x===b.xmin+26) t.diagnostic([dt,r.notices[0].time,r.slowed,r.stopped,r.minGap].map(v=>v.toFixed(3)).join(' / '))
    v.controls={throttle:0,brake:1,steer:0}
    for(let i=0;i<60;i++) stepVehicle(v,1/60,[])
    assert.ok(v.speed<-.5 && margin(v)>.5)
    assert.ok(!v.impact && !v.collided)
  }
})

test('倒车接近西端及斜向接近西北角，停稳后无持续推挤',()=>{
  const reverse=car(b.xmin+14,-250,Math.PI/2,-8)
  const r=drive(reverse,11,.15)
  assert.ok(r.stopped<10 && r.notices.length===1)
  reverse.controls={throttle:1,brake:0,steer:0}
  for(let i=0;i<60;i++) stepVehicle(reverse,1/60,[])
  assert.ok(reverse.speed>.5 && margin(reverse)>.5)
  const corner=car(b.xmin+26,b.zmin+26,-3*Math.PI/4,18)
  const q=drive(corner,13,1/30)
  assert.ok(q.minGap<.0041 && q.stopped<12)
  close(corner.x-fleetBounds.xmin,corner.z-fleetBounds.zmin,.001)
})

test('车穿过西南缺片和凹角时速度与普通道路一致，读取清单也不会产生挡车接触',()=>{
  for(const [x,z,yaw] of [[-1050,-16,0],[-897,-4,-Math.atan2(3,4)]]){
    const v=car(x,z,yaw,18),normal=car(x,z,yaw,18)
    normal.bound=100000
    assert.ok(city.contains(x,z))
    for(let i=0;i<240;i++) advanceVehicleFrame(normal,1/60,[])
    const r=drive(v,4,1/60)
    assert.equal(city.contains(v.x/5,v.z/5),false)
    assert.equal(r.notices.length,1)
    assert.equal(r.slowed,Infinity)
    close(v.speed,normal.speed)
    close(v.x,normal.x);close(v.z,normal.z)
  }
})

test('各轴只衰减朝外的速度，切向分量、回转与界外恢复无瞬移',()=>{
  const v={x:99.75,z:.4,speed:17,vx:15,vz:8,lastAccel:0}
  easeVehicle(v,99,0,.05,-100,100,-100,100)
  close(v.vx,outwardLimit(1))
  close(v.vz,8);close(v.z,.4)
  close(v.speed,Math.hypot(v.vx,v.vz))
  assert.ok(v.x>99 && v.x<99.75)
  assert.equal(outwardLimit(100),Infinity)
  const inbound={x:101,z:.4,speed:-17,vx:-15,vz:8}
  const before={...inbound}
  easeVehicle(inbound,101.75,0,.05,-100,100,-100,100)
  guardVehicle(inbound,101.75,0,-100,100,-100,100)
  assert.deepEqual(inbound,before)
  const pushed={x:101,z:.4,speed:17,vx:15,vz:8,impact:.4}
  guardVehicle(pushed,99,0,-100,100,-100,100)
  assert.deepEqual([pushed.x,pushed.z,pushed.vx,pushed.vz,pushed.impact],[100,.4,0,8,.4])
})

test('只有显式启用软边界的街景车辆有此行为，旧场地及真实障碍碰撞不变',()=>{
  for(const bounds of [undefined,240,{xmin:-240,xmax:240,zmin:-240,zmax:240}]) {
    const v=car(238.77/5,0,Math.PI/2,15)
    v.bound=bounds
    stepVehicle(v,.05,[])
    assert.equal(v.x,238.8)
    assert.ok(v.collided && v.vx<0 && v.impact>0)
  }
  const v=car(0,0,Math.PI/2,12)
  stepVehicle(v,.05,[{x:2.42,z:0,r:1}])
  assert.ok(v.collided && v.pendingImpact>0 && v.impact>0)
})
