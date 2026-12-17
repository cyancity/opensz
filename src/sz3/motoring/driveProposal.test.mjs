import test from 'node:test'
import assert from 'node:assert/strict'
import {streetRig} from '../qualityProbe/tests/streetRig.mjs'
import {registerBox} from '../collision/world.js'
import {bindPedestrians,personRadius} from '../avatar/crowdMotion.js'
import {laneAt,roadZ,STOPS,signalAt} from '../avenue/axis.js'
import {bindTraffic,createContacts,resolveTraffic} from '../avenue/mobileCollision.js'
import {halfLength,parkedObstacle} from './vehicleFootprint.js'

const east={x:-91.55,z:roadZ(-91.55,1),yaw:Math.PI/2}
const pose=v=>[v.x,v.z,v.yaw]
const hold={throttle:0,brake:1,hold:true,steer:0}
function pilot(v){
  v.autoDriving=true
  v.brakes=0
  v.controls={throttle:1}
  v.autoBrake=()=>{v.brakes++;v.controls=hold}
  return v
}
function stopped(r,v,start){
  assert.deepEqual(pose(v),start)
  assert.deepEqual([v._px,v._pz,v._pyaw],start)
  assert.deepEqual([v.vx,v.vz,v.speed,v.yawRate,v.throttle],[0,0,0,0,0])
  assert.equal(v.brakes,1)
  assert.equal(v.condition,100)
  assert.equal(v.nextDamage,0)
  assert.equal(v.impact,0)
  assert.equal(v.collided,false)
  assert.equal(v.pendingImpact,0)
  assert.ok(!v.incident&&!v.hitStopUntil)
  assert.equal(r.state().hp,100)
  assert.deepEqual(r.state().law.history,[])
  assert.deepEqual(r.impacts,[])
}
async function frame(r,v,obstacles=[],beforeStep=()=>{}){
  const {advanceVehicleFrame}=await import('../../drive/physics.js')
  r.session.switchTo(v)
  let i=0
  advanceVehicleFrame(v,.15,obstacles,(car,dt,now)=>{
    beforeStep(++i)
    r.session.advance(car,dt,r.state(),now)
  },2000)
  assert.equal(i,4)
}

test('长帧中途突然横穿，回到最近安全子步，下一帧接管后只撞一次',async t=>{
  const r=await streetRig(t),v=pilot(r.place(east,10))
  const n={placed:true,x:east.x+3,z:east.z+1,down:0,touching:false,chat:1}
  t.after(bindPedestrians({active:1,walkers:[n]}))
  let safe,before
  await frame(r,v,[],i=>{
    if(i===2){
      safe=[v._px,v._pz,v._pyaw]
      assert.ok(safe[0]>east.x*5)
      n.x=(safe[0]+halfLength(v)+.08)/5+personRadius
      n.z=safe[1]/5
      before={...n}
    }
  })
  stopped(r,v,safe)
  assert.deepEqual(n,before)
  await frame(r,v)
  stopped(r,v,safe)
  v.autoDriving=false
  v.vx=v.speed=8
  r.step()
  assert.ok(n.down>0&&n.touching)
  assert.deepEqual(r.impacts.map(h=>h.kind),['pedestrian'])
  assert.deepEqual(r.state().law.history.map(h=>h.kind),['pedestrian'])
})

test('停放车辆的物理反弹在子步内撤销，不向接管帧补扣车损',async t=>{
  const r=await streetRig(t),v=pilot(r.place(east,10)),start=pose(v)
  const parked={x:v.x+2*halfLength(v)+.15,z:v.z,yaw:v.yaw,spec:v.spec}
  let bounced=false
  await frame(r,v,[parkedObstacle(parked)],()=>{
    if(v.pendingImpact>0)bounced=v.speed<0&&v.collided&&v.impact>0
  })
  assert.ok(bounced)
  stopped(r,v,start)
  v.autoDriving=false
  r.step(hold)
  assert.deepEqual(r.impacts,[])
  assert.equal(v.condition,100)
})

test('设施接触先试算，自动停车不伤车，手动重试正常产生撞击',async t=>{
  const r=await streetRig(t),v=pilot(r.place(east,12)),start=pose(v)
  t.after(registerBox({x:east.x+.56,z:east.z,w:.1,d:2}))
  await frame(r,v)
  stopped(r,v,start)
  v.autoDriving=false
  v.vx=v.speed=12
  r.run(2)
  assert.equal(r.impacts.length,1)
  assert.ok(v.condition<100)
})

test('车尾初始穿入障碍，物理推出的额外距离不结算为手动撞人',async t=>{
  const r=await streetRig(t),v=r.place(east,3)
  t.after(registerBox({x:east.x-.49,z:east.z,w:.1,d:2}))
  const n={placed:true,x:(v.x+halfLength(v)+.13)/5+personRadius,z:east.z,down:0,touching:false}
  t.after(bindPedestrians({active:1,walkers:[n]}))
  r.step()
  assert.ok(v.x-east.x*5>.13)
  assert.equal(n.down,0)
  assert.deepEqual(r.impacts,[])
  assert.deepEqual(r.state().law.history,[])
})

test('红灯位移在停止线前被拒绝，回退不消耗下一次手动过线判定',async t=>{
  const r=await streetRig(t),stop=STOPS[4],line=stop.x-stop.half
  const from=laneAt(line-.05,1,1),to=laneAt(line+.05,1,1)
  const v=pilot(r.place(from,10)),start=pose(v),now=(72-stop.offset)*1000
  assert.equal(signalAt(stop,now/1000),'red')
  const cross=()=>{
    r.session.switchTo(v)
    Object.assign(v,{x:to.x*5,z:to.z*5,yaw:to.yaw,speed:10})
    r.session.advance(v,.05,r.state(),now)
  }
  cross()
  stopped(r,v,start)
  assert.ok(v.x<line*5)
  v.autoDriving=false
  cross()
  assert.ok(v.x>line*5)
  assert.deepEqual(r.session.sample.events,['red'])
})

test('自动驾驶遇路缘停在上个子步，不触发路缘反弹或扣损',async t=>{
  const r=await streetRig(t)
  const v=pilot(r.place({x:-97,z:roadZ(-97,1)+1,yaw:0},9))
  let start
  for(let i=0;i<40&&!v.brakes;i++){
    start=pose(v)
    r.step({throttle:1})
  }
  stopped(r,v,start)
  assert.ok(!v.kerb)
})

test('帧间无伤推移后原地起步，不扫过推移路径，下一步危险时不退回旧帧',async t=>{
  const r=await streetRig(t),v=pilot(r.place(east))
  const n={placed:true,x:(v.x+halfLength(v)+.1)/5+personRadius,z:east.z,down:0,touching:false}
  t.after(bindPedestrians({active:1,walkers:[n]}))
  v.x+=.2
  const start=pose(v)
  r.session.switchTo(v)
  r.session.advance(v,.02,r.state(),1000)
  assert.equal(v.brakes,0)
  v.x+=.05
  v.vx=v.speed=2.5
  r.session.advance(v,.02,r.state(),1020)
  stopped(r,v,start)
  assert.equal(n.down,0)
  assert.equal(n.touching,false)
})

function traffic(t,x,speed){
  const car={kind:'sedan',x,frameX:x,shift:0,frameShift:0,turn:0,half:.472,scale:1,v:speed}
  const flow={lanes:[{cars:[car],dir:1,lane:1}]}
  t.after(bindTraffic(flow))
  return {flow,car}
}
test('追尾与并入后车行驶区在真实车流求解前制停，双方均无接触',async t=>{
  const r=await streetRig(t),x=-120,p=laneAt(x,1,1)
  for(const merge of [false,true]){
    const {flow,car}=traffic(t,x+(merge?-1.12:1.05),merge?3:0)
    const v=pilot(r.place({...p,z:p.z+(merge?.53:0)},merge?4:12)),start=pose(v)
    const contacts=createContacts()
    resolveTraffic(flow,contacts,1,.1,[],v,r.hit)
    r.session.switchTo(v)
    v.x+=merge?.4:1.2
    if(merge)v.z-=1.5
    r.session.advance(v,.1,r.state(),1100)
    stopped(r,v,start)
    car.x+=car.v*.1
    resolveTraffic(flow,contacts,1.1,.1,[],v,r.hit)
    assert.equal(contacts.best.t,Infinity)
    assert.equal(car.shock,undefined)
    assert.equal(car.holdUntil,undefined)
    stopped(r,v,start)
  }
})

test('外车真实追撞仍然伤车，下一帧不把推离当成司机撞人位移',async t=>{
  const r=await streetRig(t),x=-120,v=pilot(r.place(laneAt(x,1,1)))
  const {flow,car}=traffic(t,x-1.1,3)
  const contacts=createContacts(),start=pose(v)
  resolveTraffic(flow,contacts,1,.1,[],v,r.hit)
  car.x+=.3
  resolveTraffic(flow,contacts,1.1,.1,[],v,r.hit)
  assert.notDeepEqual(pose(v),start)
  assert.ok(v.condition<100&&v.brakes===1)
  assert.deepEqual([v._px,v._pz,v._pyaw],pose(v))
  const n={placed:true,x:v.x/5,z:v.z/5,down:0,touching:false}
  t.after(bindPedestrians({active:1,walkers:[n]}))
  v.autoDriving=false
  v.speed=v.vx=v.vz=0
  r.session.switchTo(v)
  r.session.advance(v,.02,r.state(),1120)
  assert.deepEqual(r.impacts.map(h=>h.kind),['traffic'])
  assert.equal(n.down,0)
})
