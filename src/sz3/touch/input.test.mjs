import test from 'node:test'
import assert from 'node:assert/strict'
import {touch,moveStick,hold,tap,resetTouch,wantsTouch,lockRun,steering,steerTouch,turnButton,subscribeTouchMode} from './input.js'

import {bindDriveInput,wasPressed,keys,takeSteerTap} from '../../drive/input.js'

test('a layout reset cancels a pending brake while a normal tap still reaches physics',t=>{
  events(t)
  t.after(bindDriveInput(window))
  hold('Space','park',true)
  resetTouch()
  assert.equal(keys.handbrake,false)
  assert.equal(wasPressed('Space'),false)
  hold('Space','park',true)
  hold('Space','park',false)
  assert.equal(wasPressed('Space'),true)
  assert.equal(wasPressed('Space'),false)
})

function events(t){
  const originalWindow=globalThis.window, originalKeyboard=globalThis.KeyboardEvent
  const win=new EventTarget(), log=[]
  globalThis.window=win
  globalThis.KeyboardEvent=class extends Event {
    constructor(type,opts){ super(type,opts); this.code=opts.code; this.key=opts.key }
  }
  win.location={search:'?touch=1'}
  win.addEventListener('keydown',e=>log.push('+'+e.code),true)
  win.addEventListener('keyup',e=>log.push('-'+e.code))
  t.after(()=>{
    resetTouch()
    if (originalWindow===undefined) delete globalThis.window
    else globalThis.window=originalWindow
    if (originalKeyboard===undefined) delete globalThis.KeyboardEvent
    else globalThis.KeyboardEvent=originalKeyboard
  })
  return log
}

test('walking has a dead zone, a normalised diagonal and sprint hysteresis',t=>{
  const log=events(t)
  moveStick(.09,.08,false)
  assert.equal(Math.hypot(touch.x,touch.y),0)
  moveStick(1,1,false)
  assert.ok(Math.abs(Math.hypot(touch.x,touch.y)-1)<1e-8)
  assert.ok(touch.x>0 && touch.y>0 && touch.run)
  moveStick(0,.78,false)
  assert.equal(touch.run,true)
  moveStick(0,.66,false)
  assert.equal(touch.run,false)
  resetTouch()
  assert.deepEqual(touch,{x:0,y:0,run:false})
  assert.deepEqual(log,[])
})

test('steering and pedals can overlap without a stuck or prematurely released key',t=>{
  const log=events(t)
  moveStick(-1,1,true)
  hold('KeyW','pedal',true)
  hold('Space','pedal',true)
  moveStick(0,0,true)
  assert.deepEqual(log,['+KeyA','+KeyW','+Space','-KeyA'])
  hold('KeyW','pedal',false)
  resetTouch()
  resetTouch()
  assert.deepEqual(log,['+KeyA','+KeyW','+Space','-KeyA','-KeyW','-Space'])
})

test('touch override and shortcuts use direct window key edges',t=>{
  const log=events(t)
  assert.equal(wantsTouch(),true)
  window.location.search='?map=sz&touch=0'
  assert.equal(wantsTouch(),false)
  const buttons=['KeyF','KeyC','KeyV','KeyE','Space']
  buttons.forEach(tap)
  assert.deepEqual(log,buttons.flatMap(k=>['+'+k,'-'+k]))
})

test('driver thumb has no vertical pedals, analog centre retains ownership, blur cancels assist',t=>{
  const log=events(t)
  moveStick(0,.95,true)
  assert.deepEqual(log,[])
  assert.deepEqual(steering,{axis:0,active:true,assist:false})
  moveStick(-.56,-.99,true,.8)
  assert.ok(Math.abs(steering.axis+.4)<1e-5)
  hold('KeyS','brake',true)
  moveStick(.12,.99,true)
  assert.equal(steering.axis,0)
  steerTouch(0,false)
  assert.equal(steering.active,false)
  steering.assist=true
  resetTouch()
  assert.deepEqual(log,['+KeyA','+KeyS','-KeyA','-KeyS'])
  assert.deepEqual(steering,{axis:0,active:false,assist:false})
})

test('opposing direction buttons cancel and release independently',t=>{
  const log=events(t)
  turnButton(-1,true)
  turnButton(1,true)
  assert.deepEqual(steering,{axis:0,active:true,assist:false})
  turnButton(-1,false)
  assert.equal(steering.axis,1)
  turnButton(1,false)
  assert.deepEqual(log,['+KeyA','-KeyA','+KeyD','-KeyD'])
  assert.equal(steering.active,false)
})

test('方向按钮和摇杆丢失指针时不补转，手指过中线后撤销也不会回放',t=>{
  events(t)
  t.after(bindDriveInput(window))
  const car={driving:true,condition:100,brakeArmed:true}
  for(const side of [-1,1]){
    for(const cancelled of [true,false]){
      turnButton(side,true)
      turnButton(side,false,1,cancelled)
      assert.equal(takeSteerTap(car),cancelled?0:-side)
      moveStick(side,0,true)
      steerTouch(0,false,1,cancelled)
      assert.equal(takeSteerTap(car),cancelled?0:-side)
    }
    moveStick(side,0,true)
    moveStick(0,0,true)
    steerTouch(0,false,1,true)
    assert.equal(takeSteerTap(car),0)
    assert.equal(keys.left||keys.right,false)
  }
})

test('sprint engages beyond 85%, run lock moves forward and resets safely',t=>{
  events(t)
  moveStick(0,.85,false)
  assert.equal(touch.run,false)
  moveStick(0,.851,false)
  assert.equal(touch.run,true)
  lockRun(true)
  moveStick(0,0,false)
  assert.deepEqual(touch,{x:0,y:1,run:true})
  lockRun(false)
  assert.deepEqual(touch,{x:0,y:0,run:false})
  lockRun(true)
  hold('KeyZ','lean',true)
  resetTouch()
  moveStick(0,0,false)
  assert.deepEqual(touch,{x:0,y:0,run:false})
})

test('hybrid desktop starts with normal mouse HUD and switches only after real touch input',t=>{
  events(t)
  const win=window
  win.location.search=''
  win.matchMedia=q=>({matches:q!=='(pointer: coarse)'})
  win.navigator={maxTouchPoints:10,userAgent:'desktop'}
  let visible=false
  win.document={documentElement:{classList:{toggle:(name,on)=>{if(name==='city-touch')visible=on}}}}
  assert.equal(wantsTouch(),false)
  let changes=0
  const off=subscribeTouchMode(()=>changes++)
  const pointer=pointerType=>win.dispatchEvent(Object.assign(new Event('pointerdown'),{pointerType}))
  pointer('mouse')
  assert.equal(wantsTouch(),false)
  pointer('touch')
  assert.equal(visible,true)
  assert.equal(wantsTouch(),true)
  pointer('mouse')
  assert.equal(visible,false)
  off()
  pointer('touch')
  assert.equal(changes,2)
  win.navigator.platform='MacIntel'
  assert.equal(wantsTouch(),true)
  win.location.search='?touch=0'
  assert.equal(wantsTouch(),false)
  win.location.search='?touch=1'
  assert.equal(wantsTouch(),true)
})
