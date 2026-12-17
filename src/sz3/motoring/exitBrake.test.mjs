import test from 'node:test'
import assert from 'node:assert/strict'
import {drive,emitDrive} from '../../drive/store.js'
import {bindDriveInput} from '../../drive/input.js'
import {createVehicleState,advanceVehicleFrame} from '../../drive/physics.js'
import {getState,sz} from '../store.js'
import {tap,hold,resetTouch,steering,steerTouch,setHudDrawer} from '../touch/input.js'
import {laneAt} from '../avenue/axis.js'
import {avenueTrees} from '../collision/avenueLayout.js'
import {doors} from './access.js'
import {sampleDriverInput,takeDoorInput,parkIfRestricted} from './useDriver.js'
import {bindDriverPause} from './pauseDriver.js'

const dt=1/60
const gt='gpt-992-gt3'
function speedAt(v,speed){
  Object.assign(v,{speed,vx:speed*Math.sin(v.yaw),vz:speed*Math.cos(v.yaw)})
}
function setup(t,mobile=false){
  const win=new EventTarget()
  win.location={search:mobile?'?touch=1':'?touch=0'}
  const before={...drive},pos=sz.pos
  class Key extends Event{
    constructor(type,init){super(type,init);this.code=init.code}
  }
  globalThis.window=win
  globalThis.KeyboardEvent=Key
  const detach=bindDriveInput(win),unbind=bindDriverPause(win)
  t.mock.method(globalThis,'setTimeout',()=>1)
  t.after(()=>{
    unbind()
    resetTouch()
    detach()
    Object.assign(drive,before)
    sz.pos=pos
    delete globalThis.KeyboardEvent
    delete globalThis.window
  })
  function seat(speed,id=gt,{x,z,yaw}=laneAt(16,1,2)){
    const v=createVehicleState({id},'car',x*5,z*5,yaw)
    Object.assign(v,{driving:true,bound:2000})
    speedAt(v,speed)
    Object.assign(drive,{vehicle:v,mode:'drive',vehicles:[v]})
    sz.pos=[x,z]
    emitDrive()
    return v
  }
  let ms=0
  function frame(state=getState(),hidden=false){
    const v=drive.vehicle
    ms+=dt*1000
    sampleDriverInput(v,dt,state,{limitKmh:60},hidden)
    advanceVehicleFrame(v,dt,[],null,ms,ms)
    sz.pos=[v.x/5,v.z/5]
    doors([{state:v,model:v.model}],null,takeDoorInput(state,true,{}),ms)
  }
  return {seat,frame,win}
}

test('100 km/h 下车逐帧使用各车型脚刹，减到低速后仍刹至零，落点随停车位置更新',t=>{
  const {seat,frame}=setup(t)
  for(const id of [gt,'city-hatch']){
    const v=seat(100/3.6,id),{x,z}=v
    tap('KeyF')
    frame()
    assert.equal(drive.vehicle,v)
    assert.match(getState().toast.text,/刹车.*再按 F.*油门/)
    const start=v.speed
    let frames=1
    while(drive.vehicle&&frames<240){
      const speed=v.speed
      frame()
      frames++
      assert.ok(Math.abs(v.speed-Math.max(0,speed-v.spec.stopAccel*dt))<.021)
      if(drive.vehicle)assert.ok(v.hold&&v.brake===1&&!v.throttle&&!v.handbrake)
    }
    assert.equal(drive.mode,'walk')
    assert.deepEqual([v.speed,v.vx,v.vz,v.controls,v.hold],[0,0,0,null,false])
    assert.ok(Math.hypot(sz.pos[0]*5-v.x,sz.pos[1]*5-v.z)<7)
    const distance=Math.hypot(v.x-x,v.z-z)
    assert.ok(Math.abs(distance-start*start/(2*v.spec.stopAccel)-100/3.6*dt)<.01)
    t.diagnostic(id+' '+frames+' 帧 / '+distance.toFixed(3)+' m')
  }
})

test('倒车同样脚刹到零，不反向起步，侧滑不能凭纵向速度开门',t=>{
  const {seat,frame}=setup(t)
  const v=seat(-8)
  tap('KeyF')
  frame()
  assert.equal(drive.vehicle,v)
  for(let i=0;i<90&&drive.vehicle;i++){
    const speed=v.speed
    frame()
    assert.ok(v.speed<=0&&v.speed>speed)
  }
  assert.equal(drive.mode,'walk')
  const slide=seat(0)
  slide.vx=12
  doors([],null,true,0)
  assert.equal(drive.vehicle,slide)
  assert.equal(slide.vx,12)
  assert.equal(slide.controls.brake,1)
})

test('手机下车保留转向，按住的油门不取消，新油门或再次下车取消，单手辅助不覆盖脚刹',t=>{
  const {seat,frame}=setup(t,true)
  const v=seat(16)
  hold('KeyW','pedal',true)
  steerTouch(.4)
  tap('KeyF')
  frame()
  assert.match(getState().toast.text,/再点「下车」.*油门/)
  frame()
  assert.ok(v.brake===1&&!v.throttle&&v.steer<0)
  const angle=v.steer
  steerTouch(0,false)
  frame()
  assert.ok(v.steer>angle&&v.brake===1,'松开转向后刹车不应锁住方向')
  hold('KeyW','pedal',false)
  hold('KeyW','pedal',true)
  frame()
  assert.ok(v.throttle===1&&!v.brake)
  hold('KeyW','pedal',false)
  tap('KeyF')
  frame()
  tap('KeyF')
  frame()
  assert.equal(drive.vehicle,v)
  assert.match(getState().toast.text,/取消/)
  frame()
  assert.equal(v.brake,0)
  steering.assist=true
  frame()
  steerTouch(.25)
  tap('KeyF')
  frame()
  assert.doesNotMatch(getState().toast.text,/油门| F/)
  frame()
  assert.ok(v.brake===1&&v.hold&&!v.throttle)
  tap('KeyW')
  frame()
  assert.equal(drive.vehicle,v)
  assert.match(getState().toast.text,/取消/)
})

test('失焦、隐藏、面板、换车、退出、故障、撞停或停驾清除请求，不在恢复时下车',t=>{
  const {seat,frame,win}=setup(t)
  for(const reason of ['blur','hidden','panel','drawer','change','leave','fault','impact','suspend']){
    const v=seat(12)
    tap('KeyF')
    frame()
    assert.equal(v.controls.brake,1)
    if(reason==='blur'){
      win.dispatchEvent(new Event('blur'))
      win.dispatchEvent(new Event('focus'))
    }else if(reason==='hidden')frame({},true)
    else if(reason==='panel')frame({panel:'phone'})
    else if(reason==='drawer'){
      setHudDrawer(true)
      setHudDrawer(false)
    }
    else if(reason==='change'||reason==='leave'){
      if(reason==='change')seat(0)
      else Object.assign(drive,{mode:'walk',vehicle:null})
      emitDrive()
      Object.assign(drive,{mode:'drive',vehicle:v})
      emitDrive()
    }else if(reason==='fault')v.condition=0
    else if(reason==='impact')v.hitStopUntil=1e6
    else parkIfRestricted(v,{law:{reason:'pedestrian',lockedUntil:Date.now()+60000}})
    frame()
    assert.equal(v.controls,null,reason)
    assert.equal(drive.vehicle,v,reason)
    speedAt(v,0)
    frame()
    assert.equal(drive.vehicle,v,reason)
    tap('KeyF')
    frame()
    assert.equal(drive.mode,'walk',reason)
  }
})

test('树旁低速直接下车，制动后车门受阻须等第二次明确求助',t=>{
  const {seat,frame}=setup(t)
  const tree=avenueTrees(1).find(p=>p.palm&&p.x>-101&&p.x<-91)
  const slow=seat(1.5,gt,{x:tree.x,z:tree.z-.265,yaw:Math.PI/2})
  doors([],null,true,0)
  assert.equal(drive.mode,'walk')
  assert.equal(slow.speed,0)
  const v=seat(3)
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    drive.vehicles.push({x:v.x+i*3,z:v.z+j*3,yaw:0,spec:{width:3,length:3}})
  steering.assist=true
  steerTouch(.2)
  frame()
  assert.ok(v.throttle>0)
  steerTouch(0,false)
  tap('KeyF')
  frame()
  for(let i=0;i<40;i++)frame()
  assert.equal(v.speed,0)
  assert.ok(!v.controls?.throttle)
  assert.equal(drive.vehicle,v)
  assert.match(getState().toast.text,/再次按 F.*福田站/)
  const parked=[v.x,v.z]
  tap('KeyF')
  frame()
  assert.equal(drive.mode,'walk')
  assert.match(getState().toast.text,/福田站安全下车/)
  assert.deepEqual([v.x,v.z],parked)
})
