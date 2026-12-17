import test from 'node:test'
import assert from 'node:assert/strict'
import {bindCursor} from './cursorSession.js'
import {bindOrbit} from './orbitInput.js'
import {bindQuickInput,isQuickOpen} from './input.js'
import {createDriverLook} from '../motoring/driverLook.js'

function street(t,{locked=false,quickFirst=false}={}){
  const win=new EventTarget(),doc=win.document=new EventTarget()
  const s={mode:'car',phone:false,panel:false,requests:0,capture:null,releases:0,now:0}
  const canvas={dataset:{},isConnected:true,
    setPointerCapture(id){s.capture=id},
    hasPointerCapture:id=>s.capture===id,
    releasePointerCapture(){s.capture=null},
    requestPointerLock(){s.requests++;return s.reply?.()}
  }
  function grant(element=canvas){
    doc.pointerLockElement=element
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  Object.assign(doc,{pointerLockElement:locked?canvas:null,hasFocus:()=>true,
    body:{classList:{contains:()=>false}},querySelector:()=>null,exitPointerLock:()=>grant(null)})
  win.MutationObserver=class{observe(){} disconnect(){}}
  win.requestAnimationFrame=fn=>{s.frame=fn;return 1}
  win.cancelAnimationFrame=()=>{s.frame=null}
  win.addEventListener('sz-controls-release',()=>s.releases++)
  const car=createDriverLook(),walk=createDriverLook(),mode=()=>s.mode
  const quick=()=>bindQuickInput(win,{canvas:()=>canvas,mode,allowed:()=>!s.panel,
    release(){},changed(){},wheel:()=>null})
  let controls
  if(quickFirst)controls=quick()
  const cursor=bindCursor(win,canvas,{panel:()=>s.panel,phone:()=>s.phone,paused:isQuickOpen,
    reset(){car.reset();walk.reset()}})
  const orbit=bindOrbit(win,canvas,{mode,car,walk,blocked:cursor.blocked})
  if(!quickFirst)controls=quick()
  t.after(()=>{controls.dispose();orbit.dispose();cursor.dispose()})
  function fire(type,extra={},trusted=true){
    const e=Object.assign(new Event(type,{cancelable:true}),{clientX:0,clientY:0,button:0,
      ...(type.startsWith('pointer')?{pointerId:1,pointerType:'mouse'}:{}),...extra})
    Object.defineProperties(e,{target:{value:canvas},isTrusted:{value:trusted},timeStamp:{value:s.now}})
    win.dispatchEvent(e)
    return e
  }
  function click(extra={},trusted=true){
    fire('pointerdown',extra)
    fire('pointerup',extra)
    fire('click',extra,trusted)
  }
  return Object.assign(s,{doc,car,walk,cursor,grant,fire,click})
}

for(const mode of ['car','walk']){
  test(mode+' 面板开关立即释放右拖捕获，不广播手刹或键盘释放',t=>{
    const s=street(t)
    s.mode=mode
    s.fire('pointerdown',{button:2})
    s.fire('pointermove',{buttons:2,clientX:90})
    assert.equal(s.capture,1)
    assert.notEqual(s[mode].step(0).yaw,0)
    s.panel=true
    s.cursor.sync()
    assert.equal(s.capture,null)
    s.panel=false
    s.cursor.sync()
    s.fire('pointermove',{buttons:2,clientX:130})
    assert.equal(s[mode].step(0).yaw,0)
    assert.equal(s.releases,0)
    s.fire('pointerdown',{button:2})
    s.fire('pointermove',{buttons:2,clientX:-10})
    assert.ok(s[mode].step(0).yaw>0)
  })
}

test('锁鼠松手滤掉余移，连续小幅转头超过阈值后照常等待回正',t=>{
  const {fire,car}=street(t,{locked:true})
  fire('pointerdown',{button:2})
  fire('mousemove',{buttons:2,movementX:80})
  const angle=car.step(0).yaw
  fire('pointerup',{button:2})
  fire('mousemove',{buttons:0,movementX:1})
  assert.equal(car.step(0).yaw,angle)
  const returning=car.step(1/60).yaw
  assert.ok(returning>angle)
  fire('mousemove',{buttons:0,movementX:1})
  fire('mousemove',{buttons:0,movementX:1})
  const turn=car.step(0).yaw
  assert.ok(turn<returning)
  for(let i=0;i<6;i++)assert.equal(car.step(.1).yaw,turn)
  assert.ok(car.step(.1).yaw>turn)
})

test('锁鼠主动大幅转头和自由鼠标触屏微调均立即生效',t=>{
  const s=street(t,{locked:true})
  s.fire('pointerdown',{button:2})
  s.fire('pointerup',{button:2})
  s.fire('mousemove',{buttons:0,movementY:50})
  assert.notEqual(s.car.step(0).pitch,0)
  s.fire('pointerdown',{button:2})
  s.fire('pointerup',{button:2})
  s.now=51
  s.fire('mousemove',{buttons:0,movementX:1})
  assert.notEqual(s.car.step(0).yaw,0)
  s.grant(null)
  s.fire('pointerdown',{button:2})
  s.fire('pointerup',{button:2})
  s.fire('pointerdown',{pointerType:'touch'})
  s.fire('pointermove',{pointerType:'touch',clientX:1})
  assert.notEqual(s.car.step(0).yaw,0)
})

test('旧宿主无 Promise，Esc 后超时才抵达的授权也要归还',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const s=street(t)
  s.click()
  s.fire('keydown',{key:'Escape'})
  t.mock.timers.tick(900)
  s.grant()
  assert.equal(s.doc.pointerLockElement,null)
  s.click()
  assert.equal(s.requests,2)
  s.grant()
  assert.ok(s.doc.pointerLockElement)
})

for(const quickFirst of [true,false]){
  test((quickFirst?'轮盘':'街景')+'先绑定，慢回执、双击、Esc 和再次单击共用一次在途请求',t=>{
    t.mock.timers.enable({apis:['setTimeout']})
    const s=street(t,{quickFirst})
    s.reply=()=>new Promise(()=>{})
    s.click({detail:1})
    t.mock.timers.tick(900)
    s.click({detail:2})
    s.fire('dblclick')
    assert.equal(s.requests,1)
    s.fire('keydown',{key:'Escape'})
    s.fire('dblclick')
    s.grant()
    assert.equal(s.doc.pointerLockElement,null)
    s.click()
    assert.equal(s.requests,2)
    s.grant()
    assert.ok(s.doc.pointerLockElement)
  })
}

test('拒绝后兼容双击不重试，下一次真实单击恢复',async t=>{
  const s=street(t)
  s.mode='moto'
  s.reply=()=>Promise.reject(Error('denied'))
  s.click()
  await Promise.resolve()
  s.fire('dblclick')
  assert.equal(s.requests,1)
  s.reply=null
  s.click()
  assert.equal(s.requests,2)
})

test('同一指针越过 5px 后折返仍是拖动，其他指针不取消边界内抖动',t=>{
  const s=street(t)
  s.fire('pointerdown')
  s.fire('pointermove',{buttons:1,clientX:4,clientY:4})
  s.fire('pointermove',{buttons:1})
  s.fire('pointerup')
  s.fire('click')
  s.fire('dblclick')
  assert.equal(s.requests,0)
  s.fire('pointerdown')
  s.fire('pointermove',{pointerId:2,pointerType:'touch',clientX:80})
  s.fire('pointercancel',{pointerId:2,pointerType:'touch'})
  s.fire('pointermove',{buttons:1,clientX:3,clientY:4})
  s.fire('pointerup')
  s.fire('click')
  assert.equal(s.requests,1)
})

test('NPC 命中早于弹框挂载时，紧随的点击不锁鼠',t=>{
  const s=street(t)
  s.mode='walk'
  s.fire('pointerdown')
  s.fire('pointerup')
  s.fire('sz-npc-opened')
  s.fire('click')
  s.fire('dblclick')
  assert.equal(s.requests,0)
  s.click()
  assert.equal(s.requests,1)
})

test('手机、触屏合成、编辑与伪造输入均不抓鼠标，桌面独立双击可锁定',t=>{
  const s=street(t)
  s.phone=true
  s.click()
  s.fire('dblclick')
  s.phone=false
  s.click({pointerType:'touch'})
  s.fire('dblclick')
  s.fire('dblclick',{sourceCapabilities:{firesTouchEvents:true}})
  s.doc.activeElement={tagName:'INPUT'}
  s.click()
  s.fire('dblclick')
  s.doc.activeElement=null
  s.click({},false)
  s.fire('dblclick',{},false)
  s.fire('dblclick',{},false)
  assert.equal(s.requests,0)
  s.fire('dblclick')
  assert.equal(s.requests,1)
})
