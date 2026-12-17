import test from 'node:test'
import assert from 'node:assert/strict'
import {bikeKeys,controlLayout,motorMode,touchMode,vehicleAvailable} from './bicycle.js'
import {nearbyActions} from './nearby.js'
import {touchLayout} from './layout.js'
import {touchDefaults} from './preferences.js'
import {hold,moveStick,resetTouch,setHudDrawer,steering,tap,touch} from './input.js'
import {bindDriveInput,wasPressed} from '../../drive/input.js'
import {drive,emitDrive,onDrive} from '../../drive/store.js'
import {attachFootInput,keys} from '../movement/useFootInput.js'
import {newMoves} from '../movement/slide.js'
import {getState,set} from '../store.js'

test('F 在汽车和共享单车间更新，机动停驾时仍可骑车和下车',()=>{
  const state={pos:[0,-202],nearVehicle:'试驾车',nearVehicleState:{kind:'car',condition:100}}
  const car=nearbyActions(state,false)
  assert.ok(vehicleAvailable(car,false)&&!vehicleAvailable(car,true))
  state.nearVehicleState={kind:'bicycle',condition:100}
  const bike=nearbyActions(state,false,car)
  assert.notEqual(car,bike)
  assert.ok(bike.bicycle&&vehicleAvailable(bike,true))
  assert.equal(nearbyActions(state,false,bike),bike)
  state.nearVehicle=null
  state.nearVehicleState.condition=0
  assert.equal(nearbyActions(state,false,bike),bike)
  assert.equal(bike.seconds,0)
  state.nearVehicleState=null
  const gone=nearbyActions(state,false,bike)
  assert.ok(!gone.bicycle&&!vehicleAvailable(gone,false))
  assert.equal(touchMode({mode:'drive',vehicle:{kind:'car'},bicycle:true}),'car')
  assert.equal(motorMode('bicycle'),false)
  assert.equal(motorMode('moto'),true)
})

const sizes=[[320,535],[335,703],[344,844],[375,812],[390,844],[430,932],[600,820],
  [768,1024],[568,320],[667,375],[788,335],[844,390],[1180,820]]
const centre=rect=>[rect.left+rect.width/2,rect.bottom+rect.height/2]
test('骑行保留双轴摇杆，五键随左右手镜像，横竖屏最小 44px 且分离 12px',()=>{
  assert.deepEqual(bikeKeys.map(k=>[k.label,k.code,!!k.holdKey]),[
    ['刹车','Space',true],['冲刺','ShiftLeft',true],['抬轮','KeyC',true],
    ['视角','KeyV',false],['下车','KeyF',false],
  ])
  assert.ok(bikeKeys.every(k=>k.description&&k.icon))
  for(const [w,h] of sizes)for(const buttonSize of [.6,1,1.3])for(const steer of ['stick','tilt','buttons']){
    const prefs={...touchDefaults,buttonSize,stickSize:buttonSize,steer,portrait:'assist'}
    const bike=controlLayout(w,h,prefs,'bicycle')
    const mirror=controlLayout(w,h,{...prefs,mirror:true},'bicycle')
    const walk=touchLayout(w,h,prefs,false)
    assert.deepEqual(controlLayout(w,h,prefs,'walk'),walk)
    assert.deepEqual(controlLayout(w,h,prefs,'car'),touchLayout(w,h,prefs,true))
    assert.deepEqual(bike.zone,walk.zone)
    assert.deepEqual(bike.pad,walk.pad)
    assert.ok(!bike.assist&&!bike.turns)
    assert.equal(Object.keys(bike.buttons).length,5)
    assert.ok(bike.buttons.car.bottom>bike.buttons.left.bottom)
    const rects=bikeKeys.map(k=>bike.buttons[k.slot])
    for(const [i,a] of rects.entries()){
      const b=mirror.buttons[bikeKeys[i].slot]
      assert.ok(a.width>=44&&a.width===a.height)
      assert.ok(a.left>=bike.zone.width&&a.left+a.width<=w&&a.bottom>=0&&a.bottom+a.height<=h)
      assert.ok(b.left>=0&&b.left+b.width<=mirror.zone.left)
      assert.ok(Math.abs(a.left+b.left+a.width-w)<1e-6)
      const [x,y]=centre(a)
      for(const other of rects.slice(i+1)){
        const [u,v]=centre(other)
        assert.ok(Math.hypot(x-u,y-v)-(a.width+other.width)/2>=11.999)
      }
    }
  }
})

function install(t){
  const old={window:globalThis.window,document:globalThis.document,KeyboardEvent:globalThis.KeyboardEvent}
  const saved={mode:drive.mode,bicycle:drive.bicycle,vehicle:drive.vehicle}
  const camMode=getState().camMode
  const moves=newMoves(),canvas=Object.assign(new EventTarget(),{style:{}})
  Object.assign(globalThis,{window:new EventTarget(),document:new EventTarget(),
    KeyboardEvent:class extends Event{
      constructor(type,options){super(type,options);Object.assign(this,{code:options.code,key:options.key})}
    }})
  Object.assign(drive,{mode:'walk',bicycle:false,vehicle:null})
  const detach=bindDriveInput(window)
  let off
  t.after(()=>{
    setHudDrawer(false)
    resetTouch()
    off?.()
    detach()
    Object.assign(drive,saved)
    set({camMode})
    for(const [key,value] of Object.entries(old)){
      if(value===undefined)delete globalThis[key]
      else globalThis[key]=value
    }
  })
  off=attachFootInput({gl:{domElement:canvas},moves,spring:{reset(){}},
    camYawRef:{current:0},pitchRef:{current:0},portrait:{}})
  return moves
}

test('真实步行键路由接收单车输入，按住抬轮持续保持且不滑铲，持续刹车不跳跃，退出清空',t=>{
  const moves=install(t)
  const modes=[]
  t.after(onDrive(()=>modes.push(touchMode(drive))))
  const press=(code,down)=>{
    const button=bikeKeys.find(k=>k.code===code)
    if(button.holdKey)hold(code,button.slot,down)
    else tap(code)
  }
  tap('KeyF')
  assert.equal(wasPressed('KeyF'),true)
  drive.bicycle=true
  emitDrive()
  moveStick(.25,.55,false)
  assert.ok(touch.x>0&&touch.y>0&&!touch.run&&!steering.active)
  press('ShiftLeft',true)
  assert.ok(keys.ShiftLeft)
  press('KeyC',true)
  assert.ok(keys.cycleLift&&keys.KeyC)
  assert.equal(moves.speed,0)
  press('KeyC',false)
  assert.ok(keys.cycleLift&&!keys.KeyC)
  press('Space',true)
  assert.ok(keys.Space&&keys.ShiftLeft)
  assert.equal(moves.queued,0)
  press('ShiftLeft',false)
  assert.ok(keys.Space&&!keys.ShiftLeft)
  press('Space',false)
  assert.equal(keys.Space,false)
  const previous=getState().camMode
  press('KeyV')
  assert.notEqual(getState().camMode,previous)
  press('KeyV')
  assert.equal(getState().camMode,previous)
  moveStick(0,1,false)
  assert.ok(touch.run)
  press('ShiftLeft',true)
  press('KeyC',true)
  press('Space',true)
  setHudDrawer(true)
  assert.ok(!keys.Space&&!keys.ShiftLeft&&!keys.KeyC&&!keys.cycleLift)
  assert.deepEqual(touch,{x:0,y:0,run:false})
  assert.equal(wasPressed('Space'),false)
  setHudDrawer(false)
  moveStick(0,-.65,false)
  assert.ok(touch.y<0)
  press('KeyF')
  assert.ok(wasPressed('KeyF')&&!wasPressed('KeyF'))
  resetTouch()
  drive.bicycle=false
  emitDrive()
  assert.deepEqual(modes,['bicycle','walk'])
  assert.deepEqual(touch,{x:0,y:0,run:false})
})
