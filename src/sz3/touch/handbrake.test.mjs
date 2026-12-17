import test from 'node:test'
import assert from 'node:assert/strict'
import {bindDriveInput,keys,wasPressed} from '../../drive/input.js'
import {advanceVehicleFrame,createVehicleState} from '../../drive/physics.js'
import {drive,emitDrive} from '../../drive/store.js'
import {makeTrails,sampleTrails} from '../motoring/skidTrail.js'
import {bindDriverPause,sampleControls} from '../motoring/pauseDriver.js'
import {buttonReleases,hold,resetTouch,setHudDrawer,tap} from './input.js'

function setup(t){
  const host=new EventTarget()
  const old={window:globalThis.window,KeyboardEvent:globalThis.KeyboardEvent}
  class Key extends Event{
    constructor(type,{code,key,repeat=false}){
      super(type,{cancelable:true})
      Object.assign(this,{code,key,repeat})
    }
  }
  Object.assign(globalThis,{window:host,KeyboardEvent:Key})
  const off=bindDriveInput(host)
  t.after(()=>{
    setHudDrawer(false)
    resetTouch()
    sampleControls(null,0,null,false,false)
    off()
    for(const [name,value] of Object.entries(old)){
      if(value===undefined)delete globalThis[name]
      else globalThis[name]=value
    }
  })
  const key=(down,code='Space',repeat=false)=>
    host.dispatchEvent(new Key(down?'keydown':'keyup',{code,repeat}))
  const car=createVehicleState({id:'gpt-992-gt3'},'car',0,0,0)
  Object.assign(car,{driving:true,speed:22,vz:22})
  const trail=makeTrails()
  let frame=0
  function run(n=1){
    for(let i=0;i<n;i++){
      const now=++frame/60
      sampleControls(car,1/60,null,false,false)
      advanceVehicleFrame(car,1/60,[],null,now*1000,now*1000)
      sampleTrails(trail,car,now,0)
    }
  }
  run()
  return {key,car,run,trail,host}
}

const park=down=>hold('Space','park',down)
function press(slot='park'){
  const currentTarget={dataset:{ptr:'7'}}
  const handlers=buttonReleases(cancelled=>hold('Space',slot,false,cancelled))
  hold('Space',slot,true)
  return (name,pointerId=7)=>handlers[name]({currentTarget,pointerId})
}

for(const first of ['键盘','触屏']){
  test('双端按住手刹，先松'+first+'后仍锁止，松完解除',t=>{
    const {car,trail,key,run}=setup(t)
    park(true)
    run(12)
    key(true)
    run(12)
    const [lift,last]=first==='键盘'?[key,park]:[park,key]
    lift(false)
    run(36)
    const before=trail.pairs
    run(12)
    assert.ok(keys.handbrake&&car.handbrake&&car.rearLock>.95)
    assert.ok(trail.pairs>before)
    last(false)
    run(36)
    assert.deepEqual([keys.handbrake,car.handbrake,car.rearLock],[false,false,0])
  })
}

for(const cancel of ['onPointerCancel','onLostPointerCapture']){
  test(cancel+' 在采样前撤销按下，后续抬手不触发短刹或烟印',t=>{
    const {run,car,trail}=setup(t)
    const end=press()
    end(cancel,8)
    assert.equal(keys.handbrake,true)
    end(cancel)
    end('onPointerUp')
    assert.equal(keys.handbrake,false)
    run(4)
    assert.deepEqual([car.handbrake,car.rearLock,trail.pairs,trail.smoke],[false,0,0,0])
  })
}

test('正常抬手后隐式释放捕获，下一次取消也保留首个轻点的 1/15 秒制动',t=>{
  const {run,car,trail}=setup(t)
  const end=press()
  end('onPointerUp')
  end('onLostPointerCapture')
  press()('onPointerCancel')
  run()
  assert.ok(car.handbrake&&Math.abs(car.brakeTap-3/60)<1e-8)
  run(3)
  assert.ok(car.handbrake&&car.rearLock>.9&&trail.pairs>0&&trail.smoke>0)
  run()
  assert.equal(car.handbrake,false)
})

test('取消一个触点只移除该持有者，全部取消才撤销未采样的手刹',t=>{
  setup(t)
  for(const first of ['onPointerCancel','onPointerUp']){
    const a=press(),b=press('second')
    a(first)
    assert.equal(keys.handbrake,true)
    b('onLostPointerCapture')
    assert.equal(keys.handbrake,false)
    assert.equal(wasPressed('Space'),first==='onPointerUp')
    assert.equal(wasPressed('Space'),false)
  }
})

test('触控取消、重置均保留键盘的按住和待采样短按',t=>{
  const {key,run,car}=setup(t)
  key(true)
  press()('onPointerCancel')
  park(true)
  resetTouch()
  assert.equal(keys.handbrake,true)
  key(false)
  assert.equal(keys.handbrake,false)
  run(4)
  assert.ok(car.handbrake&&car.rearLock>.9)
  run()
  assert.equal(car.handbrake,false)
})

test('失焦、界面切换后旧来源不会复活，空格连发不能借触屏接管',t=>{
  const {key,host}=setup(t)
  for(const clear of [
    ()=>host.dispatchEvent(new Event('blur')),
    ()=>host.dispatchEvent(new Event('sz-controls-release')),
    ()=>{setHudDrawer(true);setHudDrawer(false)},
  ]){
    key(true)
    park(true)
    clear()
    assert.equal(keys.handbrake,false)
    assert.equal(wasPressed('Space'),false)
    park(true)
    assert.equal(keys.handbrake,true)
    assert.equal(key(true,'Space',true),true)
    park(false)
    assert.equal(keys.handbrake,false)
    key(false)
    assert.equal(wasPressed('Space'),true)
  }
  tap('Space')
  resetTouch()
  assert.equal(wasPressed('Space'),false)
})

test('换车废弃双来源，旧触点随后丢失捕获不会释放新车的键盘手刹',t=>{
  const {key,host,car}=setup(t)
  const before={mode:drive.mode,vehicle:drive.vehicle}
  Object.assign(drive,{mode:'drive',vehicle:car})
  const off=bindDriverPause(host)
  t.after(()=>{off();Object.assign(drive,before)})
  key(true)
  const end=press()
  drive.vehicle=createVehicleState({id:'city-hatch'},'car',0,0,0)
  emitDrive()
  assert.equal(keys.handbrake,false)
  assert.equal(wasPressed('Space'),false)
  key(false)
  key(true)
  end('onLostPointerCapture')
  assert.equal(keys.handbrake,true)
  key(false)
  assert.equal(keys.handbrake,false)
  assert.equal(wasPressed('Space'),true)
})

test('方向键不控车，字母键、触屏转向各自松开，未采样的键盘短按不被触控覆盖',t=>{
  const {key}=setup(t)
  key(true,'ArrowLeft')
  assert.equal(keys.left,false)
  key(true,'KeyA')
  hold('KeyA','turn',true)
  key(false,'KeyA')
  assert.equal(keys.left,true)
  hold('KeyA','turn',false)
  assert.equal(keys.left,false)
  key(false,'ArrowLeft')
  assert.equal(keys.left,false)
  key(true)
  key(false)
  press()('onLostPointerCapture')
  assert.equal(wasPressed('Space'),true)
  assert.equal(wasPressed('Space'),false)
})
