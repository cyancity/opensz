import test from 'node:test'
import assert from 'node:assert/strict'
import {drive} from '../../drive/store.js'
import {bindDriveInput,keys as pedals,wasPressed} from '../../drive/input.js'
import {advanceVehicleFrame,createVehicleState} from '../../drive/physics.js'
import {bindDriverPause} from '../motoring/pauseDriver.js'
import {sampleDriverInput,takeDoorInput} from '../motoring/useDriver.js'
import {attachFootInput,keys} from '../movement/useFootInput.js'
import {createWalker} from '../movement/walker.js'
import {roadZ} from '../avenue/axis.js'
import {motion} from '../contact.js'
import {getState,sz} from '../store.js'
import {lockRun,moveStick,touch} from '../touch/input.js'
import {phoneLens,photoKeys} from './state.js'

async function street(t){
  const win=new EventTarget(),doc=win.document=new EventTarget(),classes=new Set()
  doc.createElement=()=>({})
  doc.body=doc.head={appendChild(){},classList:{
    contains:name=>classes.has(name),toggle:(name,on)=>on?classes.add(name):classes.delete(name)
  }}
  doc.querySelector=()=>null
  const state=getState(),saved={scene:{...sz},drive:{...drive},panel:state.panel,motion:{...motion}}
  Object.assign(globalThis,{window:win,document:doc,addEventListener:win.addEventListener.bind(win)})
  const {bindStreetCamera,bindViewfinder}=await import('../../photoMode.js?'+t.name)
  const walker=createWalker(),yaw={current:0},pitch={current:0}
  const detach=attachFootInput({gl:{domElement:Object.assign(new EventTarget(),{style:{}})},
    moves:walker.moves,spring:{reset(){}},camYawRef:yaw,pitchRef:pitch})
  const off=bindDriveInput(win),resume=bindDriverPause(win)
  let exit
  const camera={shots:0}
  function close(){
    exit?.()
    exit=null
    state.panel=null
    phoneLens.active=false
  }
  const stop=bindStreetCamera(clean=>{
    state.panel='phone'
    phoneLens.active=true
    camera.clean=clean
    exit=bindViewfinder({keys:photoKeys,close,snap:()=>camera.shots++,
      toggleHud:()=>camera.clean=!camera.clean,release:()=>lockRun(false)})
    return true
  })
  t.after(()=>{
    close();stop();resume();off();detach();walker.dispose()
    Object.assign(sz,saved.scene)
    Object.assign(drive,saved.drive)
    Object.assign(motion,saved.motion)
    state.panel=saved.panel
    delete globalThis.window
    delete globalThis.document
    delete globalThis.addEventListener
  })
  sz.pos=[-91.55,roadZ(-91.55,1)]
  const tick=()=>walker.step(1/60,yaw,pitch,.34)
  tick()
  const key=(code,type='keydown',repeat=false)=>win.dispatchEvent(Object.assign(
    new Event(type,{cancelable:true}),{code,repeat}))
  return {key,tick,camera}
}

test('B 与 P 共享快门，按住空格只拍一次，松开再拍，退出后恢复跳跃',async t=>{
  const {key,tick,camera}=await street(t)
  key('Space')
  assert.ok(motion.queued)
  key('KeyB')
  assert.equal(camera.clean,false)
  assert.ok(!motion.queued)
  key('Space','keyup')
  key('Space');key('Space','keydown',true);key('Space')
  tick()
  assert.equal(camera.shots,1)
  assert.ok(!motion.air&&!motion.queued&&phoneLens.active)
  key('Space','keyup');key('Space')
  assert.equal(camera.shots,2)
  key('KeyB')
  assert.ok(!phoneLens.active)
  key('KeyP')
  assert.equal(camera.clean,true)
  key('Space');key('KeyG')
  assert.equal(camera.shots,3)
  assert.ok(phoneLens.active&&!camera.clean)
  key('KeyP')
  key('Space','keydown',true)
  assert.ok(!motion.queued)
  key('Space','keyup');key('Space')
  assert.ok(motion.queued)
})

test('方向键、WASD 和满幅摇杆均限速，失焦、隐藏、退出清键，不续跑',async t=>{
  const {key,tick}=await street(t)
  key('ShiftLeft');key('KeyW');key('KeyP')
  assert.ok(!keys.ShiftLeft&&!keys.KeyW)
  const stride=()=>{
    const [x,z]=sz.pos
    tick()
    assert.equal(sz.running,false)
    return Math.hypot(sz.pos[0]-x,sz.pos[1]-z)
  }
  for(const code of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD']){
    key('ShiftLeft');key(code)
    assert.ok(Math.abs(stride()-.14/60)<1e-7)
    window.dispatchEvent(new Event('blur'))
    key(code,'keydown',true)
    assert.equal(stride(),0)
  }
  moveStick(1,1,false)
  assert.ok(touch.run)
  assert.ok(Math.abs(stride()-.14/60)<1e-7)
  key('ArrowUp')
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(stride(),0)
  key('KeyW');key('Escape')
  assert.equal(photoKeys.size,0)
  key('KeyW','keydown',true)
  assert.equal(stride(),0)
  key('KeyW')
  assert.ok(stride()>.01)
})

test('车内取景不传递油门、方向、换挡、喇叭与车门输入，退出后须重新给油',async t=>{
  const {key,camera}=await street(t)
  const v=createVehicleState({id:'city-hatch'},'car',0,0,0)
  Object.assign(drive,{vehicle:v,mode:'drive'})
  const sample=()=>{
    sampleDriverInput(v,1/60,getState(),{limitKmh:60},false)
    advanceVehicleFrame(v,1/60)
  }
  key('KeyB')
  for(const code of ['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','KeyF','KeyH','Space'])key(code)
  assert.equal(wasPressed('KeyH'),false)
  assert.equal(takeDoorInput(getState(),true,motion),false)
  sample()
  assert.equal(camera.shots,1)
  assert.ok(v.paused&&!v.driving&&!v.manual&&!Object.values(pedals).some(Boolean))
  assert.deepEqual([v.throttle,v.steer,v.speed,v.x,v.z],[0,0,0,0,0])
  key('Escape');key('KeyW','keydown',true)
  sample()
  assert.ok(v.driving&&!v.throttle&&!v.handbrake&&!v.manual)
  key('KeyW','keyup');key('KeyW')
  sample()
  assert.ok(v.throttle>0)
})
