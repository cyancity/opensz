import test from 'node:test'
import assert from 'node:assert/strict'
import {drive,emitDrive} from '../../drive/store.js'
import {bindDriveInput,keys,wasPressed} from '../../drive/input.js'
import {createVehicleState,advanceVehicleFrame} from '../../drive/physics.js'
import {setHudDrawer,steering,resetTouch,turnButton,hold,tap} from '../touch/input.js'
import {createPilot} from '../autopilot/control.js'
import {createDriverView,selectDriverView} from './driverView.js'
import {bindDriverPause} from './pauseDriver.js'
import {sampleDriverInput,takeDoorInput,blockDriving} from './useDriver.js'

const dt=1/60,road={limitKmh:60}
class Key extends Event {
  constructor(type,{cancelable=true,...init}){super(type,{cancelable});Object.assign(this,init)}
}
function setup(t){
  const win=new EventTarget(),doc=win.document=new EventTarget()
  const elements=[],classes=new Set()
  doc.createElement=()=>({})
  doc.body=doc.head={appendChild:el=>elements.push(el),classList:{
    contains:name=>classes.has(name),
    toggle:(name,on)=>on?classes.add(name):classes.delete(name),
  }}
  doc.querySelector=selector=>doc.overlay&&selector.includes('.szscript-overlay')?doc.overlay:null
  doc.getElementsByClassName=name=>({get length(){return name==='szscript-overlay'&&doc.overlay?1:0}})
  const globals={window:win,document:doc,KeyboardEvent:Key,addEventListener:win.addEventListener.bind(win)}
  const previous={}
  for(const [name,value] of Object.entries(globals)){
    previous[name]=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
  }
  const before={...drive}
  const v=createVehicleState({id:'city-hatch'},'car',0,0,0)
  Object.assign(v,{speed:10,vz:10,driving:true})
  Object.assign(drive,{mode:'drive',vehicle:v,photoActive:false})
  const off=bindDriveInput(win),dispose=bindDriverPause(win)
  const key=(code,extra={})=>win.dispatchEvent(new Key('keydown',{code,...extra}))
  const sample=(state={})=>sampleDriverInput(v,dt,state,road,!!doc.hidden)
  t.after(()=>{
    dispose()
    resetTouch()
    setHudDrawer(false)
    off()
    Object.assign(drive,before)
    for(const [name,old] of Object.entries(previous)){
      if(old)Object.defineProperty(globalThis,name,old)
      else delete globalThis[name]
    }
  })
  return {win,doc,v,key,sample,elements}
}
function frozen(v){
  const pose=[v.x,v.z,v.yaw,v.speed,v.vx,v.vz,v.condition]
  assert.equal(v.paused,true)
  assert.equal(v.driving,false)
  assert.equal(v.controls,null)
  assert.ok(Object.values(keys).every(value=>!value))
  assert.deepEqual([v.throttle,v.brake,v.steer,steering.axis,steering.active],[0,0,0,0,false])
  advanceVehicleFrame(v,.12,[{contact:()=>assert.fail('暂停时进入碰撞检测')}],
    ()=>assert.fail('暂停时结算道路事件'))
  assert.deepEqual([v.x,v.z,v.yaw,v.speed,v.vx,v.vz,v.condition],pose)
}

test('菜单切拍照，保留座舱选择，按住油门和转向跨越退出时须重新按下',async t=>{
  const {win,doc,v,key,sample,elements}=setup(t)
  const {photo,emitPhoto}=await import('../../photoMode.js')
  const view=createDriverView()
  const camera=(toggle=false)=>selectDriverView(view,v,false,toggle,drive.photoActive)
  assert.equal(camera(true),'seat')
  key('KeyW');key('KeyD')
  sample()
  advanceVehicleFrame(v,dt)
  assert.ok(v.throttle&&v.steer<0)
  setHudDrawer(true)
  sample()
  frozen(v)
  setHudDrawer(false)
  elements.find(e=>e.id==='photo-btn').onclick(new Event('click'))
  sample()
  frozen(v)
  assert.equal(camera(),'near')
  const p=extra=>key('KeyP',{key:'p',...extra})
  p({repeat:true})
  assert.ok(photo.active)
  photo.focal=34
  emitPhoto()
  assert.equal(photo.focal,34)
  key('KeyW');key('Space');key('ArrowUp');key('KeyF')
  sample()
  frozen(v)
  assert.equal(takeDoorInput({},true,{}),false)
  key('Escape',{key:'Escape'})
  key('KeyW',{repeat:true});key('KeyD',{repeat:true})
  sample()
  assert.equal(camera(),'seat')
  const z=v.z
  advanceVehicleFrame(v,dt)
  assert.ok(v.driving&&v.z>z&&!v.throttle&&!v.steer&&!v.handbrake&&!v.manual)
  key('KeyW');key('KeyD')
  sample()
  advanceVehicleFrame(v,dt)
  assert.ok(v.throttle&&v.steer<0)
  for(const extra of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true}])p(extra)
  win.isContentEditable=true
  p()
  win.isContentEditable=false
  doc.overlay={}
  p()
  doc.overlay=null
  assert.equal(photo.active,false)
  p()
  win.dispatchEvent(new Event('dblclick'))
  sample()
  assert.ok(!photo.active&&!keys.throttle&&v.driving)
})

test('脚本编辑器和离线报告阻断驾驶、上下车与拨片，关闭后新触控生效',t=>{
  const {v,doc,sample}=setup(t)
  for(const surface of ['city-script','szscript-report']){
    hold('KeyW','pedal',true)
    turnButton(-1,true)
    sample()
    advanceVehicleFrame(v,dt)
    assert.ok(v.throttle&&v.steer>0)
    doc.overlay={className:'szscript-overlay',child:surface}
    sample()
    frozen(v)
    assert.ok(blockDriving({}))
    tap('KeyF');tap('ArrowDown');tap('KeyH')
    assert.equal(takeDoorInput({},true,{}),false)
    assert.equal(wasPressed('KeyH'),false)
    doc.overlay=null
    sample()
    advanceVehicleFrame(v,dt)
    assert.ok(!blockDriving({})&&v.driving&&!v.throttle&&!v.steer&&!v.manual)
  }
  tap('KeyF')
  assert.ok(takeDoorInput({},true,{}))
})

test('窗口失焦、隐藏与拍照重叠，恢复必须等所有遮挡解除，单手辅助重新点按才起步',t=>{
  const {win,doc,v,sample,key}=setup(t)
  steering.assist=true
  turnButton(1,true)
  sample()
  assert.ok(v.controls.throttle>0)
  win.dispatchEvent(new Event('blur'))
  frozen(v)
  key('KeyW')
  sample()
  frozen(v)
  drive.photoActive=true
  emitDrive()
  win.dispatchEvent(new Event('focus'))
  sample()
  frozen(v)
  doc.hidden=true
  drive.photoActive=false
  emitDrive()
  sample()
  frozen(v)
  doc.hidden=false
  sample()
  assert.ok(v.driving&&steering.assist&&v.controls.hold&&!v.controls.throttle)
  turnButton(-1,true)
  sample()
  assert.ok(v.controls.throttle>0&&v.controls.steer>0)
  win.dispatchEvent(new Event('blur'))
  win.dispatchEvent(new Event('focus'))
  sample()
  assert.ok(v.driving&&v.controls.hold&&!v.controls.throttle)
})

test('摩托暂停清除外部轴输入，恢复后重新提交的油门和转向仍能驱动车辆',t=>{
  setup(t)
  const v=drive.vehicle=createVehicleState({id:'bike'},'moto',0,0,0)
  const axes=Object.freeze({throttle:.65,steer:-.4})
  function step(){
    sampleDriverInput(v,dt,{},road,false)
    advanceVehicleFrame(v,dt)
  }
  v.controls=axes
  step()
  assert.ok(v.throttle===.65&&v.steer<0)
  drive.photoActive=true
  step()
  frozen(v)
  drive.photoActive=false
  step()
  assert.equal(v.throttle,0)
  v.controls=axes
  step()
  assert.ok(v.throttle===.65&&v.steer<0)
})

test('脚本打断正在执行的导航，退出不自行给油，允许从地图重新发起',t=>{
  const {win,doc,v,sample}=setup(t)
  const pilot=createPilot({host:win,blocked:()=>false,notify:()=>{},
    plan:()=>({points:[{},{}],distance:100}),
    follow:()=>({step:()=>({controls:{throttle:1},status:'driving',remaining:90})})})
  t.after(pilot.leave)
  const start=()=>assert.equal(pilot.start(v,{},{pos:[5,0]}),'')
  const tick=()=>pilot.tick(v,dt,1,{},keys,steering)
  v.speed=v.vz=0
  start()
  sample();tick()
  assert.equal(v.controls.throttle,1)
  doc.overlay={}
  sample();tick()
  frozen(v)
  doc.overlay=null
  sample();tick()
  advanceVehicleFrame(v,dt)
  assert.ok(!pilot.owner()&&!v.throttle&&!v.speed)
  sample({panel:'map'})
  start()
  sample();tick()
  assert.equal(v.controls.throttle,1)
})
