import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createFuhuaFlow} from './fuhuaQueue.js'
import {advanceTraffic,createContacts,bindTraffic,blockedByTraffic} from './mobileCollision.js'
import {trafficPose,QUEUE_GAP} from './trafficFlow.js'
import {quality} from '../../perf/settings.js'

function trafficRig() {
  const flow=createFuhuaFlow(),contacts=createContacts()
  const camera=new T.PerspectiveCamera(88,844/390,.01,1000)
  let time=0
  function tick(p=null,v=null,parked=[],hit=()=>assert.fail('意外碰撞'),dt=.1){
    time+=dt
    flow.observe(camera,time)
    advanceTraffic(flow,contacts,time,dt,p,v,parked,hit)
    let jumps=0
    for(const {cars,dir} of flow.lanes)for(let i=0;i<cars.length;i++) {
      const car=cars[i],lead=cars[(i+1)%cars.length]
      const gap=((lead.x-car.x)*dir+flow.span)%flow.span-car.half-lead.half
      assert.ok(gap>=QUEUE_GAP-1e-6)
      if(Math.abs(car.x-car.frameX)>1)jumps++
    }
    return jumps
  }
  return {flow,camera,tick}
}

test('可见出口靠外等候，反向远端持续循环，车身均可碰撞，转开后恢复全线',t=>{
  const saved={traffic:quality.traffic,distance:quality.distance}
  t.after(()=>Object.assign(quality,saved))
  quality.traffic=quality.distance=3
  for(const dir of [-1,1]){
    const {flow,camera,tick}=trafficRig()
    const row=flow.lanes.find(r=>r.dir===dir)
    const p=row.gate.exit
    camera.position.set(p.x-dir*60,1,p.z)
    camera.lookAt(p.x,.3,p.z)
    const other=flow.lanes.find(r=>r!==row)
    const slots=flow.lanes.flatMap(r=>r.cars)
    const old=slots.map(c=>c.x)
    let returns=0
    for(let i=0;i<3100;i++){
      assert.equal(tick(),0)
      for(let j=0;j<slots.length;j++){
        const c=slots[j]
        if(Math.abs(c.x-old[j])>1) {
          assert.ok(other.cars.includes(c))
          for(const x of [old[j],c.x]){
            const a=flow.road.laneAt(x,-dir,0)
            assert.ok(Math.hypot(camera.position.x-x,camera.position.z-a.z)>85)
          }
          returns++
        }
        old[j]=c.x
      }
    }
    assert.ok(returns>30)
    assert.ok(other.cars.some(c=>c.v>.1))
    assert.ok(flow.lanes.flatMap(r=>r.cars).every((c,i)=>c===slots[i]))
    const off=bindTraffic(flow)
    try{
      for(const q of flow.lanes) for(const c of q.cars) {
        if(q===row){
          assert.ok(c.v<1e-9 && c.brake===1)
          assert.ok(Math.abs(c.x-q.gate.exit.x)<32)
        }
        const {x,z}=trafficPose(c,q.dir,q.lane,{})
        assert.ok(blockedByTraffic(x,z))
      }
    } finally {off()}
    camera.lookAt(camera.position.x,1,camera.position.z+1)
    for(let i=0;i<8;i++)assert.equal(tick(),0)
    let through=0
    for(let i=0;i<750;i++)through+=tick()
    assert.ok(through>30)
  }
})

test('人靠近端点或入口为空间不足的停车区，绝不把车移到参与者身上',()=>{
  for(const station of ['entry','exit']){
    const {flow,camera,tick}=trafficRig()
    camera.position.set(0,3,0)
    const {x,z}=flow.lanes[0].gate[station]
    const p=[x,z+1.5]
    for(let i=0;i<250;i++)assert.equal(tick(p),0)
    const at=flow.lanes[0].gate.entry
    const parked={x:at.x*5,z:at.z*5,yaw:at.yaw,kind:'car',vx:0,vz:0}
    for(let i=0;i<500;i++){
      tick(null,null,[parked])
      for(const c of flow.lanes[0].cars)assert.ok(Math.abs(c.frameX-c.x)<1)
    }
    let passes=0
    for(let i=0;i<380;i++){
      tick()
      for(const c of flow.lanes[0].cars)if(Math.abs(c.frameX-c.x)>1)passes++
    }
    assert.ok(passes>0)
  }
})

test('短暂停车只等待，持续横停或斜停后从路内绕过，保持车体净距',()=>{
  for(const dir of [-1,1])for(const angle of [.05,.4,Math.PI/2]){
    const {flow,tick}=trafficRig()
    const row=flow.lanes.find(r=>r.dir===dir),p=flow.road.laneAt(0,dir,0)
    const v={kind:'car',x:p.x*5,z:p.z*5,yaw:p.yaw+angle,vx:0,vz:0}
    let count=0
    for(let i=1;i<=750;i++){
      tick(null,null,[v])
      for(const c of row.cars){
        if(i<=60)assert.equal(c.shift,0)
        if(Math.abs(c.x)>2)continue
        if(c.x*dir<=0 || c.frameX*dir>0)continue
        const width=.205*Math.abs(Math.cos(angle))+.5*Math.abs(Math.sin(angle))
        assert.ok(Math.abs(c.shift)>width+.21 && Math.abs(c.shift)<=.824)
        count++
      }
    }
    assert.ok(count>2)
  }
})

test('驾驶碰撞用真实车头扫掠和速度，发生撞击后会停车且不连击',()=>{
  for(const dir of [-1,1]){
    const {flow,tick}=trafficRig()
    const row=flow.lanes.find(r=>r.dir===dir)
    const car=row.cars.find(c=>Math.abs(c.x)<18)
    tick()
    const p=flow.road.laneAt(car.x+dir*(car.half+.57),dir,0)
    const v={x:p.x*5,z:p.z*5,yaw:p.yaw+Math.PI,kind:'car',vx:-dir*5,vz:0,speed:5}
    const hits=[]
    tick(null,v,[v],h=>hits.push(h))
    assert.equal(hits.length,1)
    assert.ok(hits[0].driving && hits[0].speed>12 && hits[0].vx*dir>8)
    assert.ok(v.collided && car.brake && !car.v)
    assert.ok(Math.abs(v.suspPitch)>.02)
    for(let i=0;i<8;i++)tick(null,v,[v],h=>hits.push(h))
    assert.equal(hits.length,1)
  }
})
