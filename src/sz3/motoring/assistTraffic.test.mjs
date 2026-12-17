import test from 'node:test'
import assert from 'node:assert/strict'
import {createVehicleState,stepVehicle} from '../../drive/physics.js'
import {drive} from '../../drive/store.js'
import {laneAt,signalAt,STOPS} from '../avenue/axis.js'
import {advanceTraffic,createContacts,bindTraffic} from '../avenue/mobileCollision.js'
import {createFlow,stepFlow,TYPES} from '../avenue/trafficFlow.js'
import {fleetBounds} from '../mapBoundary/travel.js'
import {steering} from '../touch/input.js'
import {updateAssist,assistHint} from './assist.js'
import {createTrafficProbe,trafficGap} from './assistTraffic.js'
import {roadSession} from './roadSession.js'

const road={limitKmh:60,redAhead:false},dt=1/60
function cleanup(){
  steering.active=steering.assist=false
  steering.axis=0
  updateAssist(null)
}
function vehicle(p,speed=0){
  const v=createVehicleState({id:'city-hatch'},'car',5*p.x,5*p.z,p.yaw)
  return Object.assign(v,{driving:true,bound:fleetBounds,groundY:.096,_px:v.x,_pz:v.z,_pyaw:p.yaw,
    vx:speed*Math.sin(v.yaw),vz:speed*Math.cos(v.yaw),speed})
}
function sample(v,axis=0,keys={}){
  steering.assist=true
  steering.active=axis!==0
  steering.axis=axis
  return updateAssist(v,dt,road,keys)
}
function traffic(t,x,speed=0,lane=0,dir=1){
  const car={kind:'sedan',scale:1,half:TYPES.sedan.length/10,x,v:speed/5,turn:0,shift:0}
  const row={lane,dir,cars:[car],road:{groundY:.096}}
  t.after(bindTraffic({lanes:[row]}))
  return car
}

test('a genuine Yitian queue stops one-hand cruise behind the last car, then releases on green',t=>{
  t.after(cleanup)
  for(const hz of [30,60]){
    const flow=createFlow(STOPS,signalAt),contacts=createContacts()
    const unbind=bindTraffic(flow)
    t.after(unbind)
    for(let n=0;n<100;n++)stepFlow(flow,34+n/20,.05)
    const start=laneAt(-85.75,1,0),v=vehicle(start),dt=1/hz
    const row=flow.lanes.find(l=>l.dir===1&&l.lane===0)
    const front=row.cars.filter(c=>c.x>start.x).sort((a,b)=>a.x-b.x)[0]
    const clearance=()=>(front.x-front.half)*5-v.x-v.spec.length*.5
    assert.ok(front.v<.05&&clearance()>10&&clearance()<13)
    const contactsSeen=[],violations=[]
    const hit=e=>contactsSeen.push(e.kind)
    const session=roadSession(hit,k=>violations.push(k))
    const state={day:1,minute:600}
    let minGap=Infinity,stopTime=0,heldX,departure=0
    steering.assist=true
    for(let i=0;i<hz*17;i++){
      const now=39+i*dt
      steering.active=i===1
      steering.axis=i===1?-1:0
      session.switchTo(v)
      updateAssist(v,dt,session.sample,{left:i===1})
      stepVehicle(v,dt,[])
      session.advance(v,dt,state,now*1000)
      advanceTraffic(flow,contacts,now,dt,null,v,[v],hit)
      const gap=clearance()
      minGap=Math.min(minGap,gap)
      assert.ok(v.speed>=-.001,'service braking must not select reverse')
      if(session.sample.redAhead&&v.speed<.02&&v.hold&&gap<2.3&&front.v<.05){
        assert.ok(session.sample.signalDistanceM>8,'car, not the distant line, sets this stopping point')
        assert.equal(assistHint(v),'等车·自动续行')
        heldX??=v.x
        assert.ok(Math.abs(heldX-v.x)<.1)
        stopTime+=dt
      }
      if(heldX!=null&&signalAt(STOPS[4],now)==='green')departure=v.x-heldX
    }
    assert.deepEqual(contactsSeen,[])
    assert.deepEqual(violations,[])
    assert.ok(minGap>1.25&&minGap<2.3,'minimum bumper clearance '+minGap)
    assert.ok(stopTime>=3&&heldX-start.x*5>6,'must reach the back of the queue and hold')
    assert.ok(departure>4,'must follow the moving queue without another tap')
    cleanup()
    unbind()
  }
})

test('parallel neighbouring traffic, a follower and an upper deck are not obstructions',t=>{
  const v=vehicle(laneAt(-85,1,0),12),q=createTrafficProbe()
  const car=traffic(t,-82,7,1)
  const gap=()=>trafficGap(q,v,dt,37)
  assert.equal(gap(),Infinity)
  car.v=0
  assert.equal(gap(),Infinity)
  car.shift=-.7
  assert.ok(gap()>5&&gap()<11,'a car moving into the lane must be seen without refreshing the candidate list')
  car.x=-86
  assert.equal(gap(),Infinity)
  car.x=-82
  v.groundY=1.1
  assert.equal(gap(),Infinity)
  v.groundY=.18
  assert.ok(Number.isFinite(gap()),'a small change of slope is still the same surface')
  v.speed=-1
  assert.equal(gap(),Infinity)
})

test('a lateral crossing is predicted in both directions, and the path clears without stale braking',t=>{
  t.after(cleanup)
  const p=laneAt(-85,1,0),car=traffic(t,p.x,10)
  for(const dir of [1,-1]){
    const v=vehicle({x:p.x+2,z:p.z-1.6*dir,yaw:dir===1?0:Math.PI},8)
    const q=createTrafficProbe()
    assert.ok(trafficGap(q,v,dt,20)<7)
    assert.ok(sample(v,-.4).brake>0)
    assert.equal(v.controls.steer,.4,'automatic braking must leave direct steering available')
    car.x=p.x+4
    assert.equal(trafficGap(q,v,dt,20),Infinity)
    assert.ok(sample(v).throttle>0)
    car.x=p.x
    v.z=(p.z+1.6*dir)*5
    assert.equal(trafficGap(q,v,dt,20),Infinity,'a crossing behind cannot be prevented by braking')
    cleanup()
  }
})

test('the tangent of a curved adjacent lane cannot be mistaken for an active merge',t=>{
  const v=vehicle(laneAt(-10,1,0),12),q=createTrafficProbe()
  const car=traffic(t,-7,10,1)
  const gap=()=>trafficGap(q,v,dt,32)
  assert.equal(gap(),Infinity,'parallel traffic east of Yitian bends with the avenue')
  car.turn=-.08
  assert.ok(Number.isFinite(gap()),'keep the full horizon for a real cut-in')
  car.turn=0
  car.shift=-.45
  assert.ok(Number.isFinite(gap()),'actual encroachment remains protected')
  car.shift=-.08
  assert.equal(gap(),Infinity,'a 40 cm offset still leaves a long, clear approach')
  v.speed=16.5
  assert.ok(Number.isFinite(gap()),'a high closing speed brings this path inside the horizon')
  car.shift=0
  assert.equal(gap(),Infinity,'the centred car still clears laterally at the faster passing speed')
})

test('brake for a stationary car from cruising speed without a physics teleport, then release',t=>{
  t.after(cleanup)
  const v=vehicle(laneAt(-85,1,0),16),p=vehicle(laneAt(-74.5,1,0))
  p.driving=false
  const initial=drive.vehicles
  drive.vehicles=[v,p]
  t.after(()=>{drive.vehicles=initial})
  for(let i=0;i<480;i++){
    sample(v,i===0?.1:0)
    const prior=v.x
    stepVehicle(v,dt,[])
    assert.ok(v.x>=prior-.001&&v.x-prior<.31)
  }
  assert.ok(v.speed<.01&&v.hold)
  const space=p.x-v.x-v.spec.length
  assert.ok(space>1.2&&space<2.4,'clearance '+space)
  p.z+=3.6
  assert.ok(sample(v).throttle>0)
})

test('manual and map control cannot inherit a previous queue restart',t=>{
  t.after(cleanup)
  const v=vehicle(laneAt(-85,1,0))
  const car=traffic(t,-84)
  assert.ok(sample(v,-.1).hold)
  assert.equal(sample(v,0,{brake:true}).brake,1)
  car.x=-60
  assert.equal(sample(v).throttle,0)
  assert.ok(sample(v,-.2).throttle>0)
  const pilot={throttle:.33,steer:.12}
  v.controls=pilot
  v.autoDriving=true
  assert.equal(sample(v),null)
  assert.equal(v.controls,pilot)
  v.autoDriving=false
  assert.equal(sample(v).throttle,0)
  assert.ok(sample(v,.3).throttle>0)
  assert.equal(sample(v,0,{right:true}).throttle,undefined)
  assert.equal(sample(v).throttle,0)
})

test('the instrument separates manual restart from automatic release without touching the pedals',t=>{
  t.after(cleanup)
  const v=vehicle(laneAt(-85,1,0))
  assert.equal(assistHint(v),'')
  sample(v)
  assert.equal(assistHint(v),'点方向起步')
  sample(v,-.2)
  assert.equal(assistHint(v),'辅助中')
  const wait={limitKmh:60,redAhead:true,signalDistanceM:v.spec.length/2+.95}
  steering.active=false
  steering.axis=0
  updateAssist(v,dt,wait,{})
  const held={...v.controls}
  assert.equal(assistHint(v),'等灯·自动续行')
  assert.deepEqual(v.controls,held)
  assert.ok(sample(v).throttle>0)
  assert.equal(assistHint(v),'辅助中')
  sample(v,0,{brake:true})
  assert.equal(assistHint(v),'松刹再点方向')
  sample(v)
  assert.equal(assistHint(v),'点方向继续')
  assert.equal(v.controls.throttle,0)
  updateAssist(v,dt,null,{})
  assert.equal(assistHint(v),'按住方向慢行')
  sample(v,-.2)
  for(const flag of ['autoDriving','handbrake','drifting','paused']){
    v[flag]=true
    assert.equal(assistHint(v),'')
    v[flag]=false
  }
  assert.equal(assistHint({...v}),'')
  const control=v.controls
  v.controls={...control}
  assert.equal(assistHint(v),'','another controller is braking for an exit')
  v.controls=control
  steering.assist=false
  assert.equal(assistHint(v),'')
  cleanup()
  steering.assist=true
  assert.equal(assistHint(v),'','old controls cannot relabel the next trip')
})

test('a lead turning off clears the path, a vehicle moving back in still limits cruise',t=>{
  const v=vehicle(laneAt(-85,1,0),10),car=traffic(t,-82,8)
  const q=createTrafficProbe()
  const gap=()=>trafficGap(q,v,dt,27)
  assert.ok(Number.isFinite(gap()))
  car.shift=.15
  car.turn=.23
  assert.equal(gap(),Infinity,'the lead will be clear before projected contact')
  car.shift=.56
  car.turn=-.17
  assert.ok(Number.isFinite(gap()),'a merge is different from a parallel adjacent car')
  car.turn=0
  assert.equal(gap(),Infinity)
  car.shift=0
  assert.ok(Number.isFinite(gap()))
  const release=bindTraffic({lanes:[]})
  t.after(release)
  assert.equal(gap(),Infinity,'scene change drops prior vehicle references immediately')
})

test('settle at the speed of a moving lead without rapid pedal chatter, then safely follow a hard stop',t=>{
  t.after(cleanup)
  for(const hz of [20,60])for(const speed of [2,8,11]){
    const v=vehicle({x:0,z:0,yaw:Math.PI/2})
    const car=traffic(t,0,speed)
    car.road={laneAt:(x,d,l,p)=>Object.assign(p,{x,z:0,yaw:Math.PI/2})}
    car.x=car.half+(20+v.spec.length*.5)/5
    let mode=0,flips=0,closest=Infinity
    steering.assist=true
    for(let i=0;i<hz*28;i++){
      const now=i/hz
      steering.active=i===0
      steering.axis=i===0?-.1:0
      const input=updateAssist(v,1/hz,road,{})
      stepVehicle(v,1/hz,[])
      if(now>=20)car.v=Math.max(0,car.v-1.57/hz)
      car.x+=car.v/hz
      const gap=(car.x-car.half)*5-v.x-v.spec.length*.5
      closest=Math.min(closest,gap)
      if(now<20){
        const pedal=input.throttle>.001?1:input.brake>.001?-1:mode
        if(mode!==pedal)flips++
        mode=pedal
        if(now>=17)assert.ok(Math.abs(v.speed-speed)<.25)
      }
    }
    assert.ok(flips<=6,'unexpected throttle/brake changes '+flips)
    assert.ok(closest>1.2&&closest<2.3)
    assert.ok(v.speed===0&&v.hold)
    cleanup()
  }
})
