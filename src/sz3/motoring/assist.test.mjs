import test from 'node:test'
import assert from 'node:assert/strict'
import {updateAssist} from './assist.js'
import {steering} from '../touch/input.js'
import {bindPedestrians} from '../avatar/crowdMotion.js'
import {laneAt,STOPS} from '../avenue/axis.js'
import {makeRoadJudge} from '../roadRules/sensor.js'

// Use the production integrator; its keyboard module attaches browser listeners.
const before=globalThis.addEventListener
globalThis.addEventListener=()=>{}
const {createVehicleState,stepVehicle}=await import('../../drive/physics.js')
const {keys}=await import('../../drive/input.js')
if(before)globalThis.addEventListener=before
else delete globalThis.addEventListener

const road={limitKmh:60,redAhead:false,signalDistanceM:Infinity}
const dt=1/60
function direction(axis){
  steering.active=axis!=null
  steering.axis=axis??0
  keys.left=axis<-.02;keys.right=axis>.02
}
function vehicle(id='gpt-992-gt3',speed=0,yaw=0){
  for(const k in keys)keys[k]=false
  steering.assist=false
  direction(null)
  updateAssist(null)
  const v=createVehicleState({id},'car',0,0,yaw)
  return Object.assign(v,{bound:1e5,driving:true,vx:speed*Math.sin(yaw),vz:speed*Math.cos(yaw),speed,groundY:.1})
}
function start(v,judge=road){
  steering.assist=true
  direction(.5)
  updateAssist(v,dt,judge,keys)
  direction(null)
}
function step(v,judge=road,seconds=dt){
  updateAssist(v,seconds,judge,keys)
  stepVehicle(v,seconds,[])
}

test('touch steers proportionally, centres explicitly and releases to the keyboard',()=>{
  const v=vehicle()
  assert.equal(updateAssist(v,dt,null,keys),null)
  direction(-.3)
  assert.equal(updateAssist(v,dt,null,keys).steer,.3)
  assert.equal(v.controls.throttle,undefined)
  assert.equal(v.controls.brake,undefined)
  direction(.75)
  assert.equal(updateAssist(v,dt,road,keys).steer,-.75)
  keys.left=true
  assert.equal(updateAssist(v,dt,road,keys).steer,1,'external key overrides tilt and its synthetic direction')
  direction(0)
  assert.equal(updateAssist(v,dt,road,keys).steer,0)
  keys.right=true
  assert.equal(updateAssist(v,dt,road,keys).steer,-1,'centred tilt never traps a physical arrow')
  direction(null)
  keys.left=true
  step(v)
  assert.equal(v.controls,null)
  assert.ok(v.steer>0)
})

test('stationary entry, pause, lost session, damage, curb and manual override require a fresh turn',()=>{
  const v=vehicle()
  steering.assist=true
  for(let j=0;j<100;j++)step(v)
  assert.equal(v.speed,0)
  assert.equal(v.z,0)
  start(v)
  step(v)
  assert.ok(v.throttle>0)
  v.paused=true
  assert.equal(updateAssist(v,dt,road,keys),null)
  assert.equal(v.controls,null)
  v.paused=false
  step(v)
  assert.equal(v.throttle,0)
  direction(.3)
  step(v)
  assert.ok(v.throttle>0)
  updateAssist(null)
  assert.equal(v.controls,null)
  step(v)
  assert.equal(v.throttle,0,'held direction did not rearm')
  direction(null)
  step(v)
  start(v)
  step(v,{...road,barrier:{x:0,z:1}})
  step(v)
  assert.ok(v.hold&&v.brake>0&&!v.throttle)
  for(const key of ['handbrake','throttle','right','brake']){
    start(v)
    keys[key]=true
    const out=updateAssist(v,dt,road,keys)
    if(key==='brake')assert.ok(out.hold&&out.brake===1&&out.throttle===0)
    else assert.equal(out.throttle,undefined)
    keys[key]=false
    step(v)
    assert.equal(v.throttle,0,key)
  }
  v.condition=0
  step(v)
  assert.equal(v.controls,null)
  assert.equal(v.speed,0)
})

test('unknown limits only allow held crawl; known limits and limp mode govern the target speed',()=>{
  for(const [limitKmh,condition,cap] of [[60,100,60],[40,100,40],[30,100,30],[60,25,40]]){
    const v=vehicle()
    v.condition=condition
    const judge={limitKmh}
    start(v,judge)
    for(let i=0;i<900;i++){
      step(v,judge)
      assert.ok(v.speed*3.6<=cap+.01)
    }
    assert.ok(v.speed*3.6>cap-1)
  }
  const v=vehicle()
  steering.assist=true
  direction(-.1)
  for(let i=0;i<180;i++)step(v,null)
  assert.ok(v.speed>1&&v.speed*3.6<=5)
  direction(null)
  for(let i=0;i<120;i++)step(v,{limitKmh:0})
  assert.equal(v.speed,0)
  step(v)
  assert.equal(v.throttle,0)
})

test('braking uses the actual front bumper and holds at red across 20/60/120 Hz',()=>{
  for(const hz of [20,60,120])for(const id of ['city-hatch','city-crossover','gpt-992-gt3']){
    for(const distance of [25,60,120]){
      const v=vehicle(id,distance===25?60/3.6:0)
      const light={...road,redAhead:true,signalDistanceM:distance}
      start(v,light)
      for(let i=0;i<hz*16;i++){
        light.signalDistanceM=distance-v.z
        step(v,light,1/hz)
        assert.ok(v.speed>=0&&v.z+v.spec.length/2<distance)
      }
      const clearance=distance-v.z-v.spec.length/2
      assert.ok(clearance>.7&&clearance<1.35,id+' '+hz+' '+clearance)
      assert.equal(v.speed,0)
      assert.equal(v.gear,1)
      assert.ok(v.hold)
      step(v)
      assert.ok(v.throttle>0)
      keys.brake=true
      for(let i=0;i<60;i++)step(v)
      assert.equal(v.speed,0)
      assert.equal(v.gear,1)
    }
  }
})

test('a live Shennan Avenue signal sample stops the car before the Yitian crossing in both directions',()=>{
  const stop=STOPS.find(s=>s.name==='益田路')
  const judge=makeRoadJudge()
  for(const dir of [-1,1]){
    judge.reset()
    const line=stop.x-stop.half*dir
    const pos=laneAt(line-6*dir,dir,1)
    const v=vehicle('gpt-992-gt3',12,pos.yaw)
    v.x=pos.x*5
    v.z=pos.z*5
    let prevX=pos.x,prevZ=pos.z
    for(let i=0;i<360;i++){
      const s=judge.step({prevX,prevZ,x:v.x/5,z:v.z/5,speed:v.speed,yaw:v.yaw,dt,
        now:(42+28-stop.offset+i*dt)*1000})
      if(!i)start(v,s)
      assert.ok(s.redAhead)
      assert.deepEqual(s.events,[])
      prevX=v.x/5;prevZ=v.z/5
      step(v,s)
    }
    assert.equal(v.speed,0)
    assert.ok((line*5-v.x)*dir>v.spec.length/2)
  }
})

test('predict crossing pedestrians in either direction; ignore other levels, pavement and the rear',t=>{
  const walker={placed:true,generation:1,x:0,z:0,y:.125}
  t.after(bindPedestrians({active:1,walkers:[walker]}))
  for(const yaw of [0,Math.PI/2,-Math.PI/2]){
    const sn=Math.sin(yaw),cs=Math.cos(yaw)
    function place(forward,side,height=.125){
      walker.x=(forward*sn+side*cs)/5
      walker.z=(forward*cs-side*sn)/5
      walker.y=height
    }
    for(const [d,offset,height] of [[-2,0,.1],[7,3.5,.1],[8,0,1.6]]){
      const v=vehicle('city-hatch',11,yaw)
      place(d,offset,height)
      start(v)
      step(v)
      assert.equal(v.brake,0)
      assert.ok(v.throttle>0)
    }
    for(const crossing of [false,true]){
      const v=vehicle('city-hatch',60/3.6,yaw)
      place(28,crossing?5:0)
      start(v)
      let clearance=Infinity,braked=false
      for(let i=1;i<480;i++){
        const side=crossing?5-2*i*dt:0
        place(28,side)
        step(v)
        braked||=v.brake>0
        const gap=Math.max(0,Math.abs(28-(v.x*sn+v.z*cs))-v.spec.length/2)
        clearance=Math.min(clearance,Math.hypot(gap,Math.max(0,Math.abs(side)-1.025)))
      }
      assert.ok(braked&&clearance>.6,clearance)
      if(crossing)assert.ok(v.speed>2)
      else assert.equal(v.speed,0)
    }
  }
})
