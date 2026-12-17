import test from 'node:test'
import assert from 'node:assert/strict'
import {
  attachTerraceLook,createTerracePad,frameTerraceWalk,terraceAction,terraceControls
} from './terrace.js'

const fire=(el,name,props={})=>el.dispatchEvent(Object.assign(new Event(name),props))

function device(){
  const state={panel:null,appearance:{height:180}}
  const host=Object.assign(new EventTarget(),{document:new EventTarget()})
  const c=terraceControls({},{}),walk=c.walk
  const pad=createTerracePad({current:c},()=>state,host)
  const press=(pointerId,key='KeyW',currentTarget={})=>pad.press({pointerId,currentTarget},key)
  return {host,walk,c,state,pad,press}
}

function scene(t){
  const doc=Object.assign(new EventTarget(),{
    pointerLockElement:null,body:{classList:{contains:()=>false}},
    exitPointerLock(){this.pointerLockElement=null}
  })
  const el=Object.assign(new EventTarget(),{
    requests:0,style:{touchAction:'auto'},setPointerCapture(){},
    requestPointerLock(){this.requests++;doc.pointerLockElement=this}
  })
  for(const [name,value] of [['window',new EventTarget()],['document',doc]]){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name]})
  }
  return {el,doc}
}

test('触屏短拖合成双击不能锁鼠标，双模设备随时能用实体鼠标双击',t=>{
  const {el,doc}=scene(t)
  const {c,state}=device()
  const off=attachTerraceLook(el,c,'walk',()=>state,()=>{})
  const pointer={button:0,pointerType:'touch',isPrimary:true,pointerId:6,clientX:20,clientY:50}
  const touchClick={detail:2,sourceCapabilities:{firesTouchEvents:true}}
  const yaw=c.walk.yaw
  fire(el,'dblclick',touchClick)
  assert.equal(el.requests,0)
  fire(el,'pointerdown',pointer)
  fire(el,'pointermove',{...pointer,clientX:25})
  fire(el,'pointerup',pointer)
  assert.ok(c.walk.yaw>yaw)
  fire(el,'dblclick',{detail:2})
  fire(el,'dblclick',{detail:2,pointerType:'touch'})
  assert.equal(el.requests,0)
  const mouse={...pointer,pointerType:'mouse',pointerId:1}
  fire(el,'pointerdown',mouse)
  fire(el,'pointerup',mouse)
  fire(el,'dblclick',touchClick)
  assert.equal(el.requests,0)
  fire(el,'dblclick',{detail:2})
  assert.equal(el.requests,1)
  assert.equal(doc.pointerLockElement,el)
  const before=c.walk.yaw
  fire(doc,'mousemove',{movementX:12,movementY:1})
  assert.ok(c.walk.yaw>before)
  off()
  assert.equal(doc.pointerLockElement,null)
  assert.equal(el.style.touchAction,'auto')
  fire(el,'dblclick',{detail:2})
  assert.equal(el.requests,1)
})

test('展台和设置页保持不锁鼠标，触摸释放后不会继续转向',t=>{
  const {el}=scene(t),{c,state}=device()
  for(const view of ['stage','inside','walk','detail']){
    state.panel=view==='stage'?null:'display'
    const off=attachTerraceLook(el,c,view,()=>state,()=>{})
    fire(el,'dblclick',{detail:2,pointerType:'mouse'})
    assert.equal(el.requests,0)
    off()
  }
  state.panel=null
  const off=attachTerraceLook(el,c,'walk',()=>state,()=>{})
  const pointer={button:0,pointerType:'touch',pointerId:17,clientX:48,clientY:72}
  const yaw=c.walk.yaw
  fire(el,'pointerdown',pointer)
  fire(el,'pointercancel',pointer)
  fire(el,'pointermove',{...pointer,clientX:57})
  assert.equal(c.walk.yaw,yaw)
  off()
})

test('竖屏点单后，拒绝显式指针捕获仍能沿原通道前进、松手和入座',()=>{
  for(const hz of [10,30,60,120])for(const name of ['InvalidStateError','NotFoundError']){
    const {host,walk,c,state,press}=device()
    const pass={paid:true}
    Object.assign(walk,{x:13.0245,z:-.8632,yaw:Math.PI,pitch:-.2499})
    const camera={position:{set(){}}},look={set(){}}
    const frame=()=>frameTerraceWalk(camera,look,c,{x:0,y:0},1/hz,state,pass,assert.fail)
    let attempt=0
    press(12,'KeyW',{setPointerCapture(){attempt++;throw new DOMException('capture denied',name)}})
    assert.equal(attempt,1)
    assert.ok(walk.keys.has('KeyW'))
    for(let i=0;i<.8*hz;i++)frame()
    fire(host,'pointerup',{pointerId:12})
    assert.equal(walk.keys.size,0)
    assert.ok(Math.abs(walk.z-2.2408)<1e-8)
    const end=walk.z
    assert.equal(frame(),'坐下喝咖啡')
    assert.equal(walk.z,end)
    assert.notEqual(terraceAction(walk,{paid:false}).label,'坐下喝咖啡')
  }
})

test('系统隐式捕获不重复请求，按住同一方向时每根手指独立释放',()=>{
  const {walk,press,host}=device()
  const calls=[]
  const el={hasPointerCapture:id=>id===7,setPointerCapture:id=>calls.push(id)}
  press(7,'KeyW',el)
  press(8,'KeyW',el)
  press(9,'KeyD',el)
  assert.deepEqual(calls,[8,9])
  fire(host,'pointercancel',{pointerId:8})
  fire(host,'pointerup',{pointerId:21})
  assert.deepEqual([...walk.keys],['KeyW','KeyD'])
  fire(host,'lostpointercapture',{pointerId:9})
  assert.deepEqual([...walk.keys],['KeyW'])
  fire(host,'pointerup',{pointerId:7})
  assert.equal(walk.keys.size,0)
  walk.keys.add('KeyW')
  fire(host,'lostpointercapture',{pointerId:7})
  assert.ok(walk.keys.has('KeyW'))
})

test('失焦、切后台、离开页面或卸载时不粘键，重进可再次操作',()=>{
  for(const event of ['blur','pagehide','visibilitychange','dispose']){
    const {host,walk,pad,press}=device()
    walk.keys.add('KeyD')
    press(2,'KeyW')
    press(3,'KeyA')
    if(event==='dispose')pad.dispose()
    else if(event==='visibilitychange'){
      host.document.hidden=true
      fire(host.document,event)
      host.document.hidden=false
    }else fire(host,event)
    assert.deepEqual([...walk.keys],['KeyD'])
    pad.dispose()
    press(2,'KeyS')
    fire(host,'pointerup',{pointerId:2})
    assert.deepEqual([...walk.keys],['KeyD'])
  }
})

test('任何面板或座位占用时按方向键都不移动，也不保留上一次触摸',()=>{
  const {state,walk,press}=device()
  press(2)
  state.panel='display'
  press(3,'KeyA')
  assert.equal(walk.keys.size,0)
  state.panel=null
  walk.seat={x:13,z:2}
  press(4)
  assert.equal(walk.keys.size,0)
})
