import {afterEach,test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {quality} from '../../perf/settings.js'
import {FOOT_PITCH,makeLookSpring,MAX_PITCH_STEP,tiltPitch} from '../../perf/look.js'
import {phoneLens,turnLens} from '../hand/state.js'
import {getState} from '../store.js'
import {bindOrbit} from '../quick/orbitInput.js'
import {createDriverLook} from '../motoring/driverLook.js'
import {createDriveFocus,stepDriveFocus} from '../driveFocus.js'
import {placeDriver,turnDriver} from '../motoring/driverView.js'
import {attachFootInput} from './useFootInput.js'
import {footLook} from './footLook.js'
import {aimOnFoot} from './aimOnFoot.js'
import {settlePitch} from './cameraPitch.js'

const settings={...quality},lens={...phoneLens}
const dt=1/60
afterEach(()=>{
  Object.assign(quality,settings)
  delete phoneLens.basePitch
  Object.assign(phoneLens,lens)
})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`)
function checkStep(before,after,direction){
  const delta=(after-before)*direction
  assert.ok(delta>=-1e-10&&delta<=MAX_PITCH_STEP+1e-10,`${before} → ${after}`)
}

test('自然、柔和、线性在上下减速带连续收速，有限行程到边，反向立即离开',()=>{
  for(const curve of ['natural','soft','linear'])for(const sign of [-1,1]){
    let p=0,last=.01
    for(let i=0;i<200;i++){
      const next=tiltPitch(p,sign*.01,-.72,.60,curve)
      const step=(next-p)*sign
      assert.ok(step>=0&&step<=last+1e-12)
      assert.ok(next>=-.72&&next<=.60)
      last=step;p=next
    }
    assert.equal(p,sign>0?.60:-.72)
    near(tiltPitch(p,-sign*.001,-.72,.60,curve),p-sign*.001)
  }
})

function rig(t){
  const win=new EventTarget(),doc=win.document=new EventTarget()
  const canvas=Object.assign(new EventTarget(),{style:{}})
  const frames=[]
  win.requestAnimationFrame=fn=>frames.push(fn)
  const prev={window:globalThis.window,document:globalThis.document}
  Object.assign(globalThis,{window:win,document:doc})
  const camera=new PerspectiveCamera(55,16/9,.01,500)
  camera.rotation.order='YXZ'
  const state=getState(),mode=state.camMode
  state.camMode='third'
  const spring=makeLookSpring(),pitch={current:1.51},yaw={current:0}
  const detach=attachFootInput({gl:{domElement:canvas},spring,pitchRef:pitch,camYawRef:yaw,moves:{}})
  doc.pointerLockElement=canvas
  t.after(()=>{
    doc.pointerLockElement=null
    detach()
    state.camMode=mode
    Object.assign(globalThis,prev)
  })
  function frame(){
    aimOnFoot(camera,{visible:true},{current:null},{height:0},-91.55,-195.51,0,.34,.32,
      {reduce:{matches:false}},spring,dt,dt,0,1,0,null,false,0,state,pitch,{yaw:0})
    settlePitch(camera,state.camMode,dt)
    frames.splice(0).forEach(fn=>fn())
    return Math.asin(camera.getWorldDirection(new Vector3()).y)
  }
  const move=movementY=>doc.dispatchEvent(Object.assign(new Event('mousemove'),{movementX:0,movementY}))
  return {win,canvas,frame,move,pitch,camera,frames}
}

test('锁鼠从仰到俯跨过贴地段，真实相机逐帧跟手，异常包丢弃且不补帧',t=>{
  const {frame,move,pitch}=rig(t)
  quality.rebound=1
  const [low,high]=FOOT_PITCH.third
  let last=frame()
  // 存储值 1.51 超出环绕范围，画面只到第三人称仰视上限。
  near(last,high)
  for(let i=0;i<130;i++){
    move(i===3?2048:i>=10&&i<18?.25:13)
    if(i===3)move(9000)
    const value=frame()
    checkStep(last,value,-1)
    assert.ok(value>=low-1e-8&&value<=high+1e-8)
    assert.ok(Math.abs(value-pitch.current)<.019)
    last=value
  }
  near(last,low)
  move(9999);move(-1)
  assert.ok(frame()>last)
})

test('最大回弹下快拖转微调，回落不能带着视线反转',()=>{
  for(const fps of [30,60,120])for(const sign of [1,-1]){
    const spring=makeLookSpring()
    let last=0
    for(let i=0;i<30;i++){
      const dy=(i<10?.105:.0007)*sign
      spring.push(0,dy)
      const {y}=spring.step(1/fps,1)
      assert.ok((dy+y-last)*sign>0)
      last=y
    }
  }
})

test('街景叠加步行仰角后没有隐藏越界量，自拍独立限位',t=>{
  const {frame}=rig(t)
  Object.assign(phoneLens,{active:true,selfie:false,pitch:0})
  near(frame(),1.45)
  turnLens(phoneLens,0,2)
  near(frame(),1.45)
  turnLens(phoneLens,0,-.01)
  near(frame(),1.44)
  Object.assign(phoneLens,{selfie:true,pitch:0})
  turnLens(phoneLens,0,-2)
  near(phoneLens.pitch,-.72)
  turnLens(phoneLens,0,.01)
  near(phoneLens.pitch,-.71)
})

test('座舱锁鼠与追尾触屏大包限幅，跨机位和连续切换沿实际视线平滑收敛',t=>{
  const {win,canvas,camera,frame,frames}=rig(t)
  let last=frame()
  const car=createDriverLook(),v={kind:'car',yaw:0,x:0,z:0,speed:0},focus=createDriveFocus()
  const orbit=bindOrbit(win,canvas,{mode:()=>'car',car,blocked:()=>false,walk:footLook})
  t.after(()=>orbit.dispose())
  car.start()
  const fire=(type,data)=>{
    const event=Object.assign(new Event(type),data)
    Object.defineProperty(event,'target',{value:canvas})
    win.dispatchEvent(event)
  }
  fire('mousemove',{movementY:9000})
  checkStep(0,car.step(0).pitch,-1)
  assert.ok(car.step(0).pitch<0)
  win.document.pointerLockElement=null
  fire('pointerdown',{button:0,pointerId:1,pointerType:'touch',clientX:0,clientY:0})
  for(const mode of ['seat','near','seat','far']){
    let target
    for(let i=0;i<60;i++){
      frames.splice(0).forEach(fn=>fn())
      const before=car.step(0).pitch
      if(mode==='near'&&!i)fire('pointermove',{pointerId:1,clientX:0,clientY:9999})
      const look=car.step(dt)
      if(mode==='near'&&!i){
        checkStep(before,look.pitch,-1)
        assert.ok(look.pitch<before)
      }
      if(mode==='seat'){
        placeDriver(camera,v)
        turnDriver(camera,look)
      }else{
        const f=stepDriveFocus(focus,v,dt,mode==='far',false,()=>false,()=>1,look)
        camera.position.set(f.x,f.y,f.z)
        camera.lookAt(f.lookX,f.lookY,f.lookZ)
      }
      target=camera.rotation.x
      settlePitch(camera,mode,dt)
      checkStep(last,camera.rotation.x,Math.sign(target-last))
      if(!i)assert.ok(Math.abs(camera.rotation.x-target)>1e-4)
      last=camera.rotation.x
    }
    near(last,target)
  }
})
