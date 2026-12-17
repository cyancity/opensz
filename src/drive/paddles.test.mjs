import test from 'node:test'
import assert from 'node:assert/strict'
import {drive} from './store.js'
import {createVehicleState,advanceVehicleFrame} from './physics.js'
import {bindDriveInput,wasPressed} from './input.js'
import {paddleBounds,paddleStatus} from './paddles.js'
import {sampleDriverInput,stopVehicle} from '../sz3/motoring/useDriver.js'
import {touchLayout} from '../sz3/touch/layout.js'
import {tap,hold,steering,resetTouch} from '../sz3/touch/input.js'

function road(t){
  const host=new EventTarget()
  class Key extends Event {
    constructor(name,{cancelable=true,...options}){super(name,{cancelable});Object.assign(this,options)}
  }
  const saved={window:globalThis.window,KeyboardEvent:globalThis.KeyboardEvent}
  Object.assign(globalThis,{window:host,KeyboardEvent:Key})
  const stop=bindDriveInput(host)
  const v=createVehicleState({id:'gpt-992-gt3'},'car',0,0,0)
  t.after(()=>{
    drive.photoActive=false
    resetTouch()
    sampleDriverInput(null,1/60,{},null,false)
    stop()
    for(const [key,value] of Object.entries(saved)){
      if(value===undefined)delete globalThis[key]
      else globalThis[key]=value
    }
  })
  const key=(code,extra)=>host.dispatchEvent(new Key('keydown',{code,...extra}))
  const up=code=>host.dispatchEvent(new Key('keyup',{code}))
  function tick(n=1,state={},hidden=false){
    for(let i=0;i<n;i++){
      sampleDriverInput(v,1/60,state,null,hidden)
      advanceVehicleFrame(v,1/60)
    }
  }
  return {v,key,up,tick}
}

test('键盘 ↓ 锁 M1，↑↓ 逐挡切换，同帧或跨帧同时按住只回自动',t=>{
  const {v,key,up,tick}=road(t)
  tick()
  for(const [button,gear] of [['ArrowDown',1],['ArrowUp',2],['ArrowDown',1]]){
    key(button);up(button);tick(12)
    assert.deepEqual([v.manual,v.gear,v.speed,v.steer],[true,gear,0,0])
  }
  for(const gap of [0,1])for(const first of ['ArrowUp','ArrowDown']){
    const second=first==='ArrowUp'?'ArrowDown':'ArrowUp'
    key(first);tick(gap);key(second);tick()
    assert.equal(v.manual,false)
    key(first,{repeat:true});tick(12)
    up(first);up(second);tick()
    assert.deepEqual([v.manual,v.gear,v.speed,v.steer],[false,1,0,0])
  }
})

test('步行、菜单、拍照、受限、长按和输入法残留不换挡，点按触屏和键盘共用同一挡位',t=>{
  const {v,key,tick}=road(t)
  for(const code of ['ArrowDown','ArrowUp','GearMode']){
    key(code)
    sampleDriverInput(null,1/60,{},null,false)
    assert.equal(wasPressed(code),false)
    key(code)
    tick(1,{panel:'phone'})
    drive.photoActive=true
    key(code);tick()
    drive.photoActive=false
    key(code);tick(1,{},true)
    key(code);tick(1,{law:{reason:'pedestrian',lockedUntil:Date.now()+1e4}})
    for(const extra of [{repeat:true},{ctrlKey:true},{isComposing:true},{keyCode:229}]){
      key(code,extra);tick()
    }
    assert.deepEqual([v.gear,v.manual],[1,false])
  }
  for(const code of ['KeyU','KeyE','KeyQ','ArrowLeft','ArrowRight']){
    key(code);tick()
    assert.deepEqual([v.gear,v.manual,v.speed,v.steer],[1,false,0,0])
  }
  key('ArrowDown');tick()
  assert.equal(v.manual,true)
  tap('ArrowUp');tick(20)
  assert.equal(v.gear,2)
  key('ArrowUp',{repeat:true});tick()
  assert.equal(v.gear,2)
  tap('ArrowDown');tick(20)
  assert.deepEqual([v.gear,v.manual],[1,true])
  tap('GearMode');tick()
  assert.equal(v.manual,false)
  tap('GearMode');tick()
  assert.equal(v.manual,true)
  stopVehicle(v)
  assert.equal(v.manual,false)
})

test('两指按住原油门与脚刹显示 READY，松开脚刹弹射，松油门退出',t=>{
  const {v,tick}=road(t)
  hold('KeyS','brake',true);hold('KeyW','gas',true)
  tick(12)
  assert.match(paddleStatus(v,true),/蓄力.*油门.*脚刹.*2/)
  tick(107)
  assert.equal(v.launchReady,false)
  assert.match(paddleStatus(v,true),/蓄力/)
  tick()
  assert.match(paddleStatus(v,true),/弹射 READY.*油门.*松.*脚刹/)
  assert.doesNotMatch(paddleStatus(v,true),/Shift/)
  assert.equal(v.z,0)
  hold('KeyS','brake',false)
  tick()
  assert.match(paddleStatus(v,true),/弹射起步/)
  assert.ok(v.z>0&&v.engineRpm===4000)
  hold('KeyW','gas',false)
  tick()
  assert.equal(v.launchDrive,0)
})

test('触屏后驱一挡滑行，完整的短点油门只生效一次，丢失指针不补油',t=>{
  const {v,key,tick}=road(t)
  key('ArrowDown')
  tick()
  hold('KeyW','gas',true)
  tick(40)
  hold('KeyW','gas',false)
  tick(6)
  assert.ok(v.manual&&v.gear===1&&v.speed>2&&v.throttle===0)
  for(const cancelled of [true,false]){
    const before=v.speed
    hold('KeyW','gas',true)
    hold('KeyW','gas',false,cancelled)
    tick()
    assert.equal(v.throttle,cancelled?0:1)
    assert.equal(v.speed>before,!cancelled)
    tick()
    assert.equal(v.throttle,0)
  }
})

test('触屏在 READY 时丢失脚刹指针，撤销同屏油门，不能当成主动松刹',t=>{
  const {v,tick}=road(t)
  hold('KeyW','gas',true)
  hold('KeyS','brake',true)
  tick(120)
  assert.equal(v.launchReady,true)
  hold('KeyS','brake',false,true)
  tick()
  assert.deepEqual([v.launchHold,v.launchDrive,v.throttle,v.speed,v.z],[0,0,0,0,0])
  assert.equal(v.launchReady,false)
  tick(30)
  assert.equal(v.z,0)
  hold('KeyW','gas',false)
  hold('KeyS','brake',true)
  hold('KeyW','gas',true)
  tick(120)
  assert.equal(v.launchReady,true)
  hold('KeyS','brake',false)
  tick()
  assert.ok(v.launchDrive>0&&v.speed>0)
})

test('触屏丢失油门指针不能倒车，仍有另一脚刹来源时不提前弹射',t=>{
  const {v,tick}=road(t)
  hold('KeyS','brake',true)
  hold('KeyW','gas',true)
  tick(120)
  assert.equal(v.launchReady,true)
  hold('KeyW','gas',false,true)
  tick(60)
  assert.ok(!v.launchReady&&!v.launchDrive&&v.z===0&&v.gear===1)
  hold('KeyS','brake',false)
  tick()
  hold('KeyS','brake',true)
  hold('KeyS','aux',true)
  hold('KeyW','gas',true)
  tick(120)
  hold('KeyS','brake',false,true)
  tick()
  assert.ok(v.launchReady&&v.z===0)
  hold('KeyS','aux',false)
  tick()
  assert.ok(v.launchDrive>0&&v.speed>0)
})

for(const interrupt of ['panel','hidden','photo','release']){
  test('触屏两指准备弹射被 '+interrupt+' 打断，恢复后松手不误弹射，再按可起步',t=>{
    const {v,tick}=road(t)
    hold('KeyW','gas',true)
    hold('KeyS','brake',true)
    tick(120)
    assert.equal(v.launchReady,true)
    if(interrupt==='release')window.dispatchEvent(new Event('sz-controls-release'))
    drive.photoActive=interrupt==='photo'
    tick(1,interrupt==='panel'?{panel:'phone'}:{},interrupt==='hidden')
    assert.ok(!v.launchReady&&!v.launchHold&&!v.launchDrive)
    drive.photoActive=false
    tick(2)
    hold('KeyS','brake',false)
    tick(2)
    hold('KeyW','gas',false)
    tick(20)
    assert.deepEqual([v.speed,v.z,v.throttle,v.brake,v.launchDrive],[0,0,0,0,0])
    hold('KeyW','gas',true)
    tick(4)
    assert.ok(v.z>0&&v.speed>0&&!v.launchDrive)
  })
}

test('自动驾驶停用锁挡和弹射，只有接管成功才换挡，单手辅助不会被误切为手动',t=>{
  const {v,key,tick}=road(t)
  key('ArrowUp');tick(12)
  assert.equal(v.manual,true)
  v.autoDriving=true
  v.controls={hold:true,brake:1,throttle:0}
  const events=[]
  v.onManualTakeover=reason=>events.push(reason)
  key('ArrowUp');tick()
  assert.deepEqual(events,['paddle'])
  assert.ok(v.autoDriving&&!v.manual)
  key('ArrowUp',{repeat:true});tick()
  assert.equal(events.length,1)
  key('KeyW');key('KeyS');tick(150)
  assert.ok(!v.launchReady&&!v.launchHold&&v.speed===0)
  window.dispatchEvent(new Event('sz-controls-release'))
  v.onManualTakeover=reason=>{
    events.push(reason)
    v.autoDriving=false
    v.controls=null
  }
  tap('ArrowUp');tick()
  assert.deepEqual(events,['paddle','paddle'])
  assert.deepEqual([v.manual,v.gear,v.autoDriving],[true,2,false])
  steering.assist=true
  tap('ArrowDown');tick()
  assert.equal(v.manual,false)
})

test('拨片与驻车、下车、视角、脚踏及方向键之间留出空隙，支持左右手和缩放',()=>{
  const sizes=[[320,480],[320,568],[360,740],[390,844],[414,600],[420,640],[412,915],
    [568,320],[640,320],[667,375],[844,390],[896,414],[768,1024],[1024,768],[1280,720]]
  for(const [w,h] of sizes)for(const mirror of [true,false])for(const buttonSize of [.6,1,1.3]){
    const layout=touchLayout(w,h,{buttonSize,stickSize:1.3,mirror,portrait:'thumbs'},true)
    const {left,right,y}=paddleBounds(w,h,layout,mirror)
    const controls={...layout.buttons,turnL:layout.turns.left,turnR:layout.turns.right}
    const slots=[left,w-right-44,mirror?w-right-95:left+51].sort((a,b)=>a-b)
    assert.ok(slots[0]>=0&&slots[2]+44<=w&&y>24&&y+24<=h)
    assert.ok(slots[2]-slots[1]>=50&&slots[1]-slots[0]>=50)
    for(const x of slots)for(const [id,b] of Object.entries(controls)){
      const top=h-b.bottom-b.height
      assert.ok(x+49<=b.left||b.left+b.width<=x-5||y+29<=top||top+b.height<=y-29,
        [w,h,mirror,buttonSize,id].join('/'))
    }
  }
})
