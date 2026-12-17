import test from 'node:test'
import assert from 'node:assert/strict'
import {bindDriveInput,wasPressed} from '../../drive/input.js'
import {createVehicleState} from '../../drive/physics.js'
import {quick} from '../movement/useFootInput.js'
import {tap,setHudDrawer} from '../touch/input.js'
import {blockDriving,blockedExitText,parkIfRestricted,sampleDriverInput,takeDoorInput} from './useDriver.js'

const suspended=()=>({law:{reason:'pedestrian',ordinaryCount:0,lockedUntil:Date.now()+60000}})
function inputs(t){
  const host=new EventTarget()
  const previous={window:globalThis.window,KeyboardEvent:globalThis.KeyboardEvent}
  const detach=bindDriveInput(host)
  class Key extends Event {
    constructor(type,{cancelable=true,...data}){super(type,{cancelable});Object.assign(this,data)}
  }
  globalThis.window=host
  globalThis.KeyboardEvent=Key
  t.after(()=>{
    quick.open=false
    setHudDrawer(false)
    detach()
    for(const [name,value] of Object.entries(previous)){
      if(value===undefined)delete globalThis[name]
      else globalThis[name]=value
    }
  })
  return (extra={})=>host.dispatchEvent(new Key('keydown',{code:'KeyF',...extra}))
}

test('停驾者用 F 或手机点按均可离车，旧跳跃状态不拦下车，每个边沿只消费一次',t=>{
  const press=inputs(t),state=suspended()
  const oldJump={air:true,queued:true,stun:.15}
  assert.equal(blockDriving(state),true)
  for(const action of [press,()=>tap('KeyF')]){
    action()
    assert.equal(takeDoorInput(state,true,oldJump),true)
    assert.equal(takeDoorInput(state,true,oldJump),false)
    action()
    assert.equal(takeDoorInput(state,false,{}),false)
    assert.equal(wasPressed('KeyF'),false)
  }
  press({repeat:true})
  assert.equal(takeDoorInput(state,true,{}),false)
  press()
  assert.equal(takeDoorInput({},false,oldJump),false)
  assert.equal(takeDoorInput({},false,{}),false)
  state.law.lockedUntil=Date.now()-100
  press()
  assert.equal(takeDoorInput(state,false,{}),true)
})

test('面板、轮盘、抽屉及无车时的旧按键不能在稍后变成下车或上车',t=>{
  const press=inputs(t)
  for(const state of [{panel:'display'},{ride:{}},{job:{}},{task:{until:1200}}]){
    press()
    assert.equal(takeDoorInput(state,true,{}),false)
    assert.equal(takeDoorInput({},true,{}),false)
  }
  for(const toggle of [setHudDrawer,open=>{quick.open=open}]){
    toggle(true)
    tap('KeyF')
    assert.equal(takeDoorInput({},true,{}),false)
    toggle(false)
    assert.equal(takeDoorInput({},true,{}),false)
  }
  press()
  takeDoorInput({},false,{}) // no vehicle in range this frame
  assert.equal(takeDoorInput({},false,{}),false)
})

test('停驾保持车辆位置与车况，撞到树木和驶入步行区不锁车，到期可驾驶',()=>{
  const state=suspended()
  const v=createVehicleState({id:'gpt-992-gt3'},'car',-420,-965,1.05)
  Object.assign(v,{speed:20,throttle:1,vx:12,vz:8,yawRate:1,condition:24,controls:{throttle:1}})
  sampleDriverInput(v,1/60,state,null,false)
  assert.equal(v.driving,false)
  assert.equal(v.paused,true)
  assert.equal(v.controls,null)
  assert.deepEqual([v.speed,v.throttle,v.vx,v.vz,v.yawRate],[0,0,0,0,0])
  Object.assign(v,{x:-418,z:-967,yaw:.82,vx:3})
  assert.ok(parkIfRestricted(v,state))
  assert.deepEqual([v.x,v.z,v.yaw,v.vx,v.condition],[-420,-965,1.05,0,24])
  for(const reason of ['tree','sidewalk']){
    const warning={law:{...state.law,reason}}
    assert.equal(blockDriving(warning),false)
    sampleDriverInput(v,1/60,warning,null,false)
    assert.equal(v.driving,true)
  }
  sampleDriverInput(v,1/60,state,null,false)
  state.law.lockedUntil=Date.now()-5
  sampleDriverInput(v,1/60,state,null,false)
  assert.equal(v.paused,false)
  assert.equal(v.driving,true)
  assert.equal(v._suspendedAt,null)
})

test('封堵提示明确二次确认操作和车辆位置，不要求停驾玩家挪车',()=>{
  assert.match(blockedExitText({},false),/再次按 F 到福田站脱困，车辆留在原地/)
  assert.match(blockedExitText({},true),/再次点「下车」.*福田站.*车辆留在原地/)
  assert.match(blockedExitText({unavailable:true},true),/稍后再试/)
})
