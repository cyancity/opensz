import test from 'node:test'
import assert from 'node:assert/strict'
import {createVehicleState,stepVehicle} from '../../drive/physics.js'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'
import {roadSession} from './roadSession.js'
import {fleetBounds} from '../mapBoundary/travel.js'
import {EDGE,roadZ,slopeAt} from '../avenue/axis.js'
import {avenueTrees} from '../collision/avenueLayout.js'
import {bodyClear,scanBody,vehicleHull} from '../collision/vehicleHull.js'

const cars=Object.values(VEHICLE_SPECS).filter(p=>!p.bike)
const tree=avenueTrees(1).find(p=>p.palm&&Math.abs(p.x+119.2)<.01)
const station={x:-97,z:roadZ(-97,1)+EDGE}
const bed={x:-91.55,z:roadZ(-91.55,1)+EDGE}

function rig(spec,point,yaw,hz,aim=0,start=point===tree?1.24:.67){
  const dt=1/hz
  const v=createVehicleState(spec,spec.bike?'moto':'car',(point.x-start*Math.sin(aim))*5,(point.z-start*Math.cos(aim))*5,yaw)
  Object.assign(v,{driving:true,bound:fleetBounds,_px:v.x,_pz:v.z,_pyaw:yaw})
  const hits=[],laws=[],near=[],hull=vehicleHull(v)
  const session=roadSession(e=>hits.push(e.kind),k=>laws.push(k))
  let ticks=0,entryRatio
  function tick(pedal,steer=0){
    v.controls={throttle:pedal>0?1:0,brake:pedal<0?1:0,handbrake:!pedal,steer}
    session.switchTo(v)
    stepVehicle(v,dt,[])
    const outside=!v._planting, speed=v.speed
    session.advance(v,dt,{day:1,minute:600},dt*(++ticks)*1000)
    if(outside && v._planting && Math.abs(speed)>1.1)entryRatio=v.speed/speed
    const x=v.x/5,z=v.z/5
    scanBody(near,hull,x,z,0)
    assert.ok(bodyClear(near,hull,x,z,Math.sin(v.yaw),Math.cos(v.yaw)),spec.id)
    assert.equal(v._pyaw,v.yaw)
    return session.sample.barrier
  }
  return {v,hits,laws,tick,get entryRatio(){return entryRatio}}
}

function brakeAndLeave(r,hz,d){
  const {v,tick}=r
  for(let i=0;i<2*hz;i++){
    tick(0)
    if(Math.hypot(v.vx,v.vz)<.02)break
  }
  assert.ok(Math.hypot(v.vx,v.vz)<.03,v.id)
  const stop=v.z
  for(let i=0;i<3*hz&&stop-v.z<1.5;i++)tick(-d)
  assert.ok(stop-v.z>=1.5&&v.speed*d<0,v.id)
  assert.ok(v.kerb==null)
}

test('真实车辆进退斜擦人行道，可转向越线，不锁车头或触发硬撞',()=>{
  for(const spec of cars)for(const d of [-1,1])for(const side of [-1,1]){
    const hz=d===1?60:30
    const yaw=-Math.atan(slopeAt(station.x,1))+side*Math.PI/4+(d<0?Math.PI:0)
    const r=rig(spec,station,yaw,hz)
    const {v,tick}=r
    const distance=()=>v.z/5-roadZ(v.x/5,1)-EDGE
    for(let i=0;i<3*hz&&distance()<.2;i++){
      assert.equal(tick(d,distance()>-.35?-side*d:0),null,spec.id)
      assert.ok(v.kerb==null)
    }
    assert.ok(distance()>=.2 && d*v.speed>0,spec.id)
    assert.ok(Math.abs(v.yaw-yaw)>.01,spec.id)
    assert.deepEqual(r.hits,[])
    assert.deepEqual(r.laws,['sidewalk'])
  }
})

test('汽车和摩托跨过矮花境有一次轻微颠簸和减速，越过后沿可继续行驶',()=>{
  for(const spec of Object.values(VEHICLE_SPECS)){
    const r=rig(spec,bed,0,60)
    const {v,hits,laws,tick}=r
    let peak=0
    for(let i=0;i<180 && v.z/5<bed.z+1.1;i++){
      assert.equal(tick(1),null,spec.id)
      assert.ok(v.kerb==null)
      peak=Math.max(peak,v._curb)
    }
    assert.ok(v.z/5>=bed.z+1.1 && v.speed>1,spec.id)
    assert.ok(r.entryRatio>.7 && r.entryRatio<1,spec.id)
    assert.ok(peak>.01 && peak<.04 && v._curb<peak,spec.id)
    assert.deepEqual(hits,['curb'])
    assert.deepEqual(laws,['sidewalk'])
  }
})

test('从绿篱边起步沿后沿浅角擦过，前进和倒车都能持续移动',()=>{
  const start={x:bed.x,z:bed.z+.33}
  for(const d of [-1,1]){
    const yaw=Math.atan2(1,slopeAt(bed.x,1)+.09)+(d<0?Math.PI:0)
    const {v,tick,laws}=rig(cars[0],start,yaw,60,0,0)
    for(let i=0;i<180 && v.x/5<start.x+.9;i++){
      const x=v.x
      assert.equal(tick(d),null)
      assert.ok(v.x>=x && v.kerb==null)
    }
    assert.ok(v.x/5>=start.x+.9 && v.z/5>roadZ(v.x/5,1)+EDGE+.36)
    assert.deepEqual(laws,['sidewalk'])
  }
})

test('压绿篱后首次顶到实景树干，前后车身都能脱离，未提前被路缘挡住',()=>{
  assert.ok(tree)
  for(const spec of cars)for(const d of [-1,1])for(const aim of [-.2,0,.2]){
    const hz=60,r=rig(spec,tree,aim+(d===1?0:Math.PI),hz,aim)
    for(let i=0;i<3*hz&&!r.hits.includes('tree');i++)r.tick(d)
    assert.ok(r.hits.includes('tree'),spec.id)
    assert.ok(r.v.kerb==null)
    brakeAndLeave(r,hz,d)
    assert.equal(r.hits.filter(kind=>kind==='tree').length,1)
    assert.deepEqual(r.laws,[])
  }
})
