import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import {beginGasSlide,mayPull,pullDistance,pullState} from './gasSlide.js'
import {buttonReleases,hold,moveStick,resetTouch,setHudDrawer,steering,turnButton} from './input.js'
import {bindDriveInput,keys,wasPressed} from '../../drive/input.js'
import {drive,emitDrive} from '../../drive/store.js'
import {sampleControls} from '../motoring/pauseDriver.js'
import {advanceVehicleFrame,createVehicleState} from '../../drive/physics.js'

// Invoke the actual button handlers, including capture, reset and unmount.
// Like TouchButton.test.mjs, use only native Node, without JSX or a browser.
const source=readFileSync(new URL('./TouchButton.jsx',import.meta.url),'utf8')
const body=source.slice(source.indexOf('  const timeout=useRef'),source.indexOf('  return <button'))
const bind=compileFunction(body+'\nreturn {element,down,move,...releases,keyboard}',
  ['useRef','useLayoutEffect','buttonReleases','hold','beginGasSlide','gasSlide','rect','slot','code',
    'holdKey','onHold','onLong','disabled'])

function setup(t){
  const events=[],animations=new Map(),host=new EventTarget()
  let serial=0,time=0,permitted=true
  class Key extends Event{
    constructor(type,{code,key}){super(type,{cancelable:true});Object.assign(this,{code,key,repeat:false})}
  }
  const overrides={window:host,KeyboardEvent:Key,
    requestAnimationFrame:fn=>{animations.set(++serial,fn);return serial},
    cancelAnimationFrame:id=>animations.delete(id)}
  const prior=Object.fromEntries(Object.keys(overrides).map(k=>[k,globalThis[k]]))
  const original={vehicle:drive.vehicle,mode:drive.mode,photoActive:drive.photoActive}
  Object.assign(globalThis,overrides)
  const off=bindDriveInput(host)
  host.addEventListener('keydown',e=>events.push('+'+e.code))
  host.addEventListener('keyup',e=>events.push('-'+e.code))
  const car=createVehicleState({id:'gpt-992-gt3'},'car',0,0,0)
  Object.assign(car,{driving:true,speed:5,vz:5})
  Object.assign(drive,{mode:'drive',vehicle:car,photoActive:false})
  function tick(){
    for(const [id,fn]of [...animations])if(animations.delete(id))fn()
  }
  function run(n=1){
    for(let j=0;j<n;j++){
      tick()
      time+=1000/60
      sampleControls(car,1/60,null,false,false)
      advanceVehicleFrame(car,1/60,[],null,time,time)
    }
  }
  function pedal(gas=true,width=64,capture=true){
    const effects=[],button=bind(value=>({current:value}),fn=>effects.push(fn),buttonReleases,hold,beginGasSlide,
      gas?()=>permitted:null,{width},gas?'right':'park',gas?'KeyW':'Space',true,null,null,false)
    const el=button.element.current={dataset:gas?{gasSlide:'ready'}:{},
      setPointerCapture(id){if(capture)this.owned=id},
      hasPointerCapture(id){return id===this.owned}}
    const dispose=effects.map(effect=>effect()).filter(Boolean)
    const fire=(name,id=7,up=0,dx=0,type='touch')=>button[name]({button:0,currentTarget:el,pointerId:id,
      pointerType:type,clientX:90+dx,clientY:300-up,stopPropagation(){},preventDefault(){}})
    return {el,down:(id,type)=>fire('down',id,0,0,type),
      move:(up,dx=0,id=7)=>fire('move',id,up,dx),release:(type='onPointerUp',id)=>fire(type,id),
      dispose:()=>dispose.forEach(off=>off())}
  }
  t.after(()=>{
    resetTouch()
    setHudDrawer(false)
    sampleControls(null,0,null,false,false)
    off()
    Object.assign(drive,original)
    for(const [key,v]of Object.entries(prior))if(v===undefined)delete globalThis[key];else globalThis[key]=v
    assert.equal(animations.size,0)
  })
  run()
  return {car,host,events,gas:pedal(),park:pedal(false),pedal,run,tick,animations,
    block:()=>{permitted=false},key:(down,code)=>host.dispatchEvent(new Key(down?'keydown':'keyup',{code}))}
}

test('CSS distance scales with the live key, clamps and rejects diagonal or sideways jitter',()=>{
  assert.deepEqual([44,52,64,76,96].map(pullDistance),[16,16.64,20.48,24,24])
  for(const width of [44,54,64,76,90]){
    const limit=pullDistance(width)
    for(const dx of [-30,30]){
      assert.equal(pullState(false,45,dx,limit),false)
      assert.equal(pullState(false,46,dx,limit),true)
    }
    assert.equal(pullState(false,limit,0,limit),false)
    assert.equal(pullState(false,limit+.1,0,limit),true)
    assert.equal(pullState(true,limit/2+.01,18,limit),true)
    assert.equal(pullState(true,limit/2,0,limit),false)
    assert.equal(pullState(false,NaN,0,limit),false)
  }
})
test('one captured gas thumb can pull, return, and pull again while the other thumb steers',t=>{
  const {gas,events,run,car}=setup(t)
  moveStick(-1,0,true)
  gas.move(32)
  gas.down()
  gas.down(8)
  gas.move(46,0,8)
  gas.move(20)
  gas.move(24,17)
  gas.move(-44)
  assert.deepEqual(events,['+KeyA','+KeyW'])
  gas.move(22)
  gas.move(75)
  gas.release('onPointerCancel',8)
  assert.equal(gas.el.dataset.gasSlide,'held')
  run(12)
  assert.deepEqual([car.throttle,car.handbrake,car.controls.steer,car.brake],[1,true,1,0])
  gas.move(11)
  assert.equal(keys.handbrake,true)
  gas.move(10)
  run()
  assert.equal(gas.el.dataset.gasSlide,'ready')
  assert.deepEqual([car.throttle,car.handbrake,car.controls.steer],[1,false,1])
  gas.move(28)
  gas.release()
  gas.release('onLostPointerCapture')
  assert.deepEqual(events,['+KeyA','+KeyW','+Space','-Space','+Space','-Space','-KeyW'])
  assert.equal(keys.throttle,false)
  assert.equal(keys.handbrake,false)
  assert.equal(keys.left,true)
})

test('a continuous two-thumb pull sustains a full turn and the reverse turn after a brief centre crossing',t=>{
  const {gas,run,car}=setup(t)
  moveStick(-1,0,true)
  gas.down()
  gas.move(30)
  for(const sign of [1,-1]){
    if(sign===-1){
      moveStick(0,0,true)
      run(6)
      assert.ok(car.powerSlide>0)
      moveStick(1,0,true)
    }
    let angle=0,frames=0
    while(angle*sign<Math.PI*2&&frames++<360){
      const start=car.yaw
      run()
      const delta=car.yaw-start
      angle+=Math.atan2(Math.sin(delta),Math.cos(delta))
    }
    assert.ok(angle*sign>=Math.PI*2&&car.powerSlide>0&&car.drifting)
    assert.ok(car.speed>1&&car.speed<13.5)
    t.diagnostic((sign===1?'左':'右')+'转 360° 用 '+frames+' 帧，末速 '+car.speed.toFixed(2)+' m/s')
  }
  gas.move(0)
  run()
  assert.ok(!car.handbrake&&car.throttle>0)
  gas.release()
})

test('the standalone handbrake, slide and physical Space have independent lifetimes',t=>{
  const {gas,park,key,run,events}=setup(t)
  for(const slideFirst of [true,false]){
    gas.down()
    if(slideFirst)gas.move(24)
    park.down(9)
    if(!slideFirst)gas.move(24)
    run(8)
    if(slideFirst)gas.move(0)
    else park.release('onPointerUp',9)
    assert.ok(keys.handbrake&&keys.throttle)
    if(slideFirst)park.release('onPointerUp',9)
    else gas.move(0)
    assert.ok(!keys.handbrake&&keys.throttle)
    gas.release()
  }
  assert.equal(events.filter(e=>e==='+Space').length,2)
  key(true,'Space')
  gas.down()
  gas.move(33)
  gas.release()
  assert.equal(keys.handbrake,true)
  key(false,'Space')
  assert.equal(keys.handbrake,false)
})
test('cancel before sampling withdraws the pull and a new real tap still works',t=>{
  const {gas,car,run,events}=setup(t)
  for(const action of ['onPointerCancel','onLostPointerCapture']){
    gas.down()
    gas.move(30)
    gas.release(action)
    gas.release()
    gas.move(30)
    assert.ok(!keys.handbrake&&!keys.throttle&&!wasPressed('Space'))
    run()
    assert.ok(!car.handbrake&&!car.throttle)
  }
  gas.down()
  gas.move(30)
  gas.release()
  run()
  assert.ok(car.handbrake&&!car.throttle)
  run(5)
  assert.ok(!car.handbrake)
  assert.equal(events.filter(x=>x==='+Space').length,3)
})

test('drawer, blur, rotation, vehicle changes, photo and teardown retire the old owner without replay',t=>{
  const {car,gas,host,tick,animations}=setup(t)
  for(const interrupt of [
    ()=>host.dispatchEvent(new Event('blur')),
    ()=>host.dispatchEvent(new Event('sz-controls-release')),
    ()=>{setHudDrawer(true);setHudDrawer(false)},
    ()=>resetTouch(),
    ()=>{drive.photoActive=true;emitDrive();drive.photoActive=false;emitDrive()},
    ()=>{drive.vehicle={...car};emitDrive();drive.vehicle=car;emitDrive()},
    ()=>{drive.mode='walk';emitDrive();drive.mode='drive';emitDrive()},
    ()=>gas.dispose()
  ]){
    gas.down()
    gas.move(37)
    assert.ok(keys.throttle&&keys.handbrake)
    interrupt()
    tick()
    gas.move(50)
    assert.ok(!keys.throttle&&!keys.handbrake&&!wasPressed('Space'))
    assert.equal(gas.el.dataset.ptr,undefined)
    assert.equal(gas.el.dataset.gasSlide,'ready')
    assert.equal(animations.size,0)
  }
})

test('incident, forced stop and restriction release active combinations even with a stationary finger',t=>{
  const {gas,car,tick,block}=setup(t)
  for(const change of [{incident:{}},{controls:{hold:true}},{paused:true},{condition:0},{autoDriving:true},
    {hitStopUntil:Infinity},{_suspendedAt:{}},{driving:false}]){
    const old={...car}
    gas.down();gas.move(26)
    assert.ok(keys.handbrake)
    Object.assign(car,change)
    tick()
    Object.assign(car,old)
    for(const key in change)if(!(key in old))delete car[key]
    gas.move(34)
    assert.ok(!keys.throttle&&!keys.handbrake&&!wasPressed('Space'))
  }
  gas.down();gas.move(26);block();tick()
  assert.ok(!keys.throttle&&!keys.handbrake)
})

test('scheduled repair allows the gas gesture above 30% and cancels it at the limp threshold',t=>{
  const {gas,car,tick}=setup(t)
  Object.assign(car,{repairAt:performance.now()+30000,condition:31})
  assert.equal(mayPull(car),true)
  gas.down();gas.move(30);tick()
  assert.ok(keys.throttle&&keys.handbrake)
  car.condition=30
  tick()
  assert.ok(!keys.throttle&&!keys.handbrake)
  assert.equal(mayPull(car),false)
  car.condition=100
  assert.equal(mayPull(car),true)
  assert.equal(gas.el.dataset.ptr,undefined)
})

test('no capture, mouse, auto takeover, assist, ineligible vehicle and exit cancellation stay plain gas',t=>{
  const {gas,host,car,pedal,events}=setup(t)
  for(const change of [{kind:'moto'},{kind:'bicycle'},{incident:{}},{condition:30},{limp:true},
    {controls:{hold:true}},{autoDriving:true}]){
    assert.equal(mayPull({...car,...change}),false)
  }
  const trial=(p,type)=>{
    p.down(7,type)
    p.move(60)
    assert.ok(keys.throttle&&!keys.handbrake)
    p.release()
  }
  trial(pedal(true,64,false),'touch')
  trial(gas,'mouse')
  steering.assist=true
  trial(gas,'touch')
  steering.assist=false
  for(const change of [{autoDriving:true},{controls:{hold:true}}]){
    Object.assign(car,change)
    host.addEventListener('keydown',()=>{car.autoDriving=false;car.controls=null},{once:true})
    trial(gas,'touch')
  }
  assert.ok(!events.includes('+Space'))
})

test('direction buttons and a custom small or large pedal keep their own thresholds',t=>{
  const {pedal,car,run}=setup(t)
  turnButton(-1,true)
  for(const [w,d] of [[44,16],[94,24]]){
    const gas=pedal(true,w)
    gas.down();gas.move(d)
    assert.equal(keys.handbrake,false)
    gas.move(d+1);run(8)
    assert.ok(keys.handbrake&&car.throttle&&car.controls.steer>0)
    gas.move(0);run()
    assert.ok(!keys.handbrake&&car.throttle&&car.controls.steer>0)
    gas.release()
  }
})
