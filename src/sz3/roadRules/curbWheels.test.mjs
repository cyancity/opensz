import test from 'node:test'
import assert from 'node:assert/strict'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'
import {
  EDGE,CURB_RETURN,STOPS,TURN_LINKS,hasArm,roadZ,slopeAt,
} from '../avenue/axis.js'
import {avenueBeds} from '../collision/avenueLayout.js'
import {canopy} from '../avenue/boulevardDetails.js'
import {mainPoint,HALF,dropLanes,crossings} from '../geo/CoreStreets/layout.js'
import {makeRoadJudge} from './sensor.js'
import {crossCurb} from './curbs.js'

const models=Object.values(VEHICLE_SPECS).filter(p=>!p.bike)
const signs=[-1,1]
const judge=makeRoadJudge()
const scene=([x,z])=>[x/5,z/5]
function sample([prevX,prevZ],[x,z],spec,yaw=Math.atan2(x-prevX,z-prevZ)){
  return {kind:'car',spec,prevX,prevZ,x,z,yaw,prevYaw:yaw,speed:4,dt:.04}
}
function clear(a,b){
  for(const spec of models)assert.equal(crossCurb(sample(a,b,spec)),null,spec.id)
}

test('直行、倒车和斜擦时车轮能骑上步道，缓慢越线只报一次，返回不锁车',()=>{
  assert.ok(models.length>=9)
  const x=-97,z=roadZ(x,1)+EDGE,normal=-Math.atan(slopeAt(x,1))
  const at=m=>[x-Math.sin(normal)*m/5,z-Math.cos(normal)*m/5]
  for(const spec of models)for(const d of signs)for(const angle of [0,-Math.PI/4,Math.PI/4]){
    const yaw=normal+angle+(d<0?Math.PI:0)
    judge.reset()
    const events=[]
    for(let i=30;i>=-10;i--){
      const a=at((i+.5)/10),b=at((i-.5)/10)
      const r=judge.step({...sample(a,b,spec,yaw),speed:d,dt:.1})
      assert.equal(r.barrier,null,spec.id)
      events.push(...r.events)
    }
    assert.deepEqual(events,['sidewalk'],spec.id)
    assert.equal(crossCurb(sample(at(-1),at(3),spec,yaw)),null,spec.id)
  }
})

test('贴地花境后沿只报进入步道，中央花带和已在路外的车可驶回',()=>{
  for(const d of signs){
    const beds=avenueBeds(d).filter(b=>b.hedge)
    assert.ok(beds.length>100)
    for(const {x,z,outer,inner} of beds){
      clear([x,z],[x,z+d*(EDGE+.02)])
      clear([x,z],[x,inner])
      clear([x,outer],[x,z])
    }
  }
  const x=-91.55,z=roadZ(x,1)+EDGE+.36
  for(const spec of models){
    const hit=crossCurb(sample([x,z-.05],[x,z+.05],spec))
    assert.equal(hit?.barrier,null,spec.id)
    assert.ok(Math.abs(hit.t-.5)<1e-6,spec.id)
  }
})

test('同帧越过步道仍在候车区前拦住近侧车轮，前进倒车均可退出',()=>{
  const x=-97,z=roadZ(x,1)+3.08,normal=-Math.atan(slopeAt(x,1))
  const at=m=>[x-Math.sin(normal)*m/5,z-Math.cos(normal)*m/5]
  for(const spec of models)for(const d of signs)for(const angle of [0,-Math.PI/4,Math.PI/4]){
    const yaw=normal+angle+(d<0?Math.PI:0)
    const reach=spec.wheelbase*(d>0?spec.rearShare:1-spec.rearShare)*Math.cos(angle)
      +(spec.width/2-.1)*Math.abs(Math.sin(angle))
    const gap=canopy.depth*2.5+reach
    const hit=crossCurb(sample(at(10),at(0),spec,yaw))
    assert.ok(hit?.barrier && Math.abs(hit.t-(1-gap/10))<1e-6,spec.id)
    assert.equal(crossCurb(sample(at(gap),at(10),spec,yaw)),null,spec.id)
  }
})

test('真实匝道、掉头口、落客车道和双向路口保持畅通',()=>{
  for(const {points} of TURN_LINKS)for(let i=1;i<points.length;i++)clear(points[i-1],points[i])
  for(const {path} of dropLanes)for(let i=1;i<path.length;i++)clear(scene(path[i-1]),scene(path[i]))
  for(const stop of STOPS)for(const d of signs)if(hasArm(stop,d)){
    for(const side of [-1,0,1]){
      const x=stop.x+side*(stop.half-CURB_RETURN-.22)
      const z=roadZ(x,d)
      clear([x,z],[x,z+d*(EDGE+1.5)])
    }
  }
})

test('齐平横道和低路缘都只报机动车越线，单车、步行与探路保留原保护',()=>{
  const spec=models[0]
  const x=crossings[0].atOffset(-HALF)
  const at=m=>scene(mainPoint(x,-HALF+m))
  judge.reset()
  const first=judge.step(sample(at(3),at(.1),spec))
  assert.deepEqual(first.events,[])
  assert.equal(first.barrier,null)
  const next=judge.step(sample(at(.1),at(-.1),spec))
  assert.deepEqual(next.events,['sidewalk'])
  assert.equal(next.barrier,null)
  const z=roadZ(-97,1)+EDGE
  const near=sample([-97,z-.55],[-97,z-.03],spec)
  for(const motor of [{},{kind:'moto'},{spec:null},{spec:{}},{yaw:NaN}]){
    assert.equal(crossCurb({...near,...motor}),null)
    assert.equal(crossCurb({...near,...motor,z:z+.03})?.barrier,null)
  }
  for(const old of [{kind:'bicycle'},{kind:'walk'},{kind:undefined}]){
    assert.equal(crossCurb({...near,...old}),null)
    assert.ok(crossCurb({...near,...old,z:z+.03})?.barrier)
  }
})
