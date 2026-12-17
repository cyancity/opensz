import test from 'node:test'
import assert from 'node:assert/strict'
import {bindDriveInput,keys} from '../../drive/input.js'
import {advanceVehicleFrame,createVehicleState} from '../../drive/physics.js'
import {drive,emitDrive} from '../../drive/store.js'
import {createPilot} from '../autopilot/control.js'
import {setHudDrawer,tap} from '../touch/input.js'
import {bindDriverPause} from './pauseDriver.js'
import {sampleDriverInput,takeDoorInput} from './useDriver.js'

const makeCar=()=>createVehicleState({id:'city-hatch'},'car',0,0,0)
function setup(t){
  const before={...drive},car=makeCar()
  const host=new EventTarget(),dt=1/20
  class Key extends Event {
    constructor(type,{cancelable,...init}){super(type,{cancelable});Object.assign(this,init)}
  }
  const saved={window:globalThis.window,KeyboardEvent:globalThis.KeyboardEvent}
  globalThis.window=host
  globalThis.KeyboardEvent=Key
  Object.assign(drive,{vehicle:car,mode:'drive',photoActive:false})
  const off=bindDriveInput(host),dispose=bindDriverPause(host)
  const pilot=createPilot({host,blocked:()=>false,notify:()=>{},
    plan:()=>({points:[{},{}],distance:100}),
    follow:()=>({step:()=>({controls:{throttle:.5},status:'driving',remaining:100,turn:0})})})
  t.after(()=>{
    pilot.leave()
    setHudDrawer(false)
    dispose()
    off()
    Object.assign(drive,before)
    for(const [key,value] of Object.entries(saved)){
      if(value===undefined)delete globalThis[key]
      else globalThis[key]=value
    }
  })
  let time=0
  function frame(){
    const v=drive.vehicle
    time+=dt
    sampleDriverInput(v,dt,{},null,false)
    pilot.tick(v,dt,time,{},keys,{active:false})
    advanceVehicleFrame(v,dt,[])
  }
  function auto(){
    assert.equal(pilot.start(car,{},{pos:[0,20]}),'')
    frame()
    car.speed=car.vz=12
    car.autoBrake()
    frame()
  }
  function press(code,extra={},target=host){
    const e=new Key('keydown',{code,cancelable:true,...extra})
    Object.defineProperty(e,'target',{value:target})
    host.dispatchEvent(e)
    return e.defaultPrevented
  }
  frame()
  return {host,car,frame,auto,press}
}

test('界面、输入法和失去焦点后的连发均不能撤掉紧急制动，重新按键立即接管',t=>{
  const {host,car,frame,auto,press}=setup(t)
  auto()
  const control=selector=>({closest:list=>list.split(',').includes(selector)})
  for(const selector of ['button','[role=button]','[data-paddle]','summary']){
    assert.equal(press('Space',{},control(selector)),false)
    assert.equal(press('Space',{repeat:true}),false)
  }
  for(const selector of ['[role=textbox]','.szd-chat','[role=dialog]','input']){
    assert.equal(press('KeyW',{},control(selector)),false)
  }
  for(const extra of [{isComposing:true},{keyCode:229},{ctrlKey:true},{altKey:true},{metaKey:true}]){
    assert.equal(press('KeyW',extra),false)
  }
  const cancelled=new KeyboardEvent('keydown',{code:'KeyS',cancelable:true})
  cancelled.preventDefault()
  host.dispatchEvent(cancelled)
  press('KeyF',{repeat:true})
  assert.equal(takeDoorInput({},true,{}),false)
  frame()
  assert.deepEqual([car.autoDriving,car.brake,car.handbrake],[true,1,false])
  setHudDrawer(true)
  press('KeyW')
  frame()
  setHudDrawer(false)
  frame()
  press('KeyW',{repeat:true})
  frame()
  assert.deepEqual([car.autoDriving,car.brake,keys.throttle],[true,1,false])
  host.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))
  press('KeyW')
  assert.equal(car.autoDriving,false)
  frame()
  assert.equal(car.throttle,1)
})

test('抽屉打开即阻断接管，关闭后的触控短按首帧接管并仅拉一次手刹',t=>{
  const {car,auto,frame}=setup(t)
  auto()
  setHudDrawer(true)
  tap('Space')
  assert.equal(car.autoDriving,true)
  frame()
  setHudDrawer(false)
  tap('Space')
  assert.equal(car.autoDriving,false)
  assert.equal(keys.handbrake,false)
  frame()
  assert.equal(car.handbrake,true)
  frame()
  assert.equal(car.handbrake,false)
})

test('重新打开抽屉、换车、步行再上车均作废恢复时的手刹短按',t=>{
  const {car,frame}=setup(t)
  setHudDrawer(true)
  frame()
  setHudDrawer(false)
  tap('Space')
  setHudDrawer(true)
  setHudDrawer(false)
  frame()
  assert.equal(car.handbrake,false)
  const other=makeCar()
  other.brakeArmed=true
  tap('Space')
  drive.vehicle=other
  frame()
  assert.equal(other.handbrake,false)
  Object.assign(drive,{mode:'walk',vehicle:null})
  emitDrive()
  tap('Space')
  Object.assign(drive,{mode:'drive',vehicle:car})
  emitDrive()
  frame()
  assert.equal(car.handbrake,false)
})

test('自动紧急制动时按 F 仍立即交还控制权，车门只收到一次按下',t=>{
  const {car,auto}=setup(t)
  auto()
  tap('KeyF')
  assert.equal(car.autoDriving,false)
  assert.equal(takeDoorInput({},true,{}),true)
  assert.equal(takeDoorInput({},true,{}),false)
})
