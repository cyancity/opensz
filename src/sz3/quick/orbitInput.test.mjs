import test from 'node:test'
import assert from 'node:assert/strict'
import {bindOrbit} from './orbitInput.js'
import {bindCursor} from './cursorSession.js'

function stage(){
  const canvas={isConnected:true,dataset:{},hasPointerCapture:()=>true,releasePointerCapture(){}}
  const win=new EventTarget(),doc=win.document=new EventTarget()
  const api={win,doc,canvas,mode:'walk',paused:false,hidden:false,choice:false,phone:false}
  win.MutationObserver=class {observe(){}disconnect(){}}
  win.cancelAnimationFrame=()=>{}
  win.requestAnimationFrame=fn=>{api.frame=fn;return 1}
  doc.body={classList:{contains:()=>false}}
  doc.hasFocus=()=>!api.hidden
  doc.querySelector=()=>api.choice
  doc.exitPointerLock=()=>{
    doc.pointerLockElement=null
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  canvas.requestPointerLock=()=>{
    doc.pointerLockElement=canvas
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  const calls=[]
  function camera(name){
    return Object.fromEntries(['start','move','end','reset'].map(key=>[key,
      (...args)=>calls.push([name,key,...args])]))
  }
  const handlers=bindOrbit(win,canvas,{walk:camera('foot'),car:camera('car'),
    blocked:()=>api.paused,mode:()=>api.mode})
  const fire=(type,props={})=>{
    const e=new Event(type,{cancelable:true})
    Object.defineProperty(e,'target',{value:type==='blur'||type==='focus'?win:canvas})
    Object.assign(e,{clientX:0,clientY:0,button:2,buttons:2,pointerType:'mouse',pointerId:1},props)
    win.dispatchEvent(e)
  }
  const session=()=>bindCursor(win,canvas,{panel:()=>api.choice,phone:()=>api.phone,
    reset:handlers.reset,paused:()=>api.paused})
  return Object.assign(api,{handlers,fire,calls,session})
}
test('while locked, relative right drag is consumed exactly once, including beyond screen',()=>{
  const {doc,canvas,calls,handlers,fire}=stage()
  doc.pointerLockElement=canvas
  fire('pointerdown')
  fire('pointermove',{clientX:20})
  fire('mousemove',{movementX:2910,movementY:-32})
  fire('pointerup')
  fire('mousemove',{movementX:12,movementY:0})
  assert.deepEqual(calls,[['foot','start'],['foot','move',2910,-32],['foot','end']])
  handlers.dispose()
})
test('right drag, middle wheel and additional touch never steer or leak to the other camera',()=>{
  const s=stage()
  s.fire('pointerdown',{button:1})
  s.fire('pointermove',{buttons:4,clientX:51})
  assert.equal(s.calls.length,0)
  s.mode='car'
  s.fire('pointerdown',{pointerType:'touch',button:0})
  s.fire('pointermove',{pointerId:2,buttons:1,clientX:-101})
  s.fire('pointermove',{buttons:1,clientX:75})
  s.fire('pointerup',{button:0})
  assert.deepEqual(s.calls,[['car','move',75,0,true]])
  s.fire('pointerdown')
  s.fire('pointermove',{clientX:117})
  assert.deepEqual(s.calls.at(-1),['car','move',117,0,false])
  s.fire('blur')
  const at=s.calls.length
  s.fire('pointermove',{clientX:221})
  assert.equal(s.calls.length,at)
  s.handlers.dispose()
})
test('modal and tab transitions return to the previous pointer lock, explicit release stays free',()=>{
  const s=stage()
  s.canvas.requestPointerLock()
  const c=s.session()
  s.choice=true;c.sync()
  assert.equal(s.doc.pointerLockElement,null)
  s.choice=false;c.sync();s.frame()
  assert.equal(s.doc.pointerLockElement,s.canvas)
  s.fire('blur')
  assert.equal(s.doc.pointerLockElement,null)
  s.fire('focus');s.frame()
  assert.equal(s.doc.pointerLockElement,s.canvas)
  s.doc.exitPointerLock()
  s.fire('blur');s.fire('focus');s.frame()
  assert.equal(s.doc.pointerLockElement,null)
  c.dispose();s.handlers.dispose()
})
test('HUD pointerdown can close the wheel before the menu click without a frame of mouse capture',()=>{
  const s=stage()
  s.canvas.requestPointerLock()
  const c=s.session()
  s.choice=true;c.sync()
  const press=Object.assign(new Event('pointerdown'),{button:0,pointerId:71,pointerType:'mouse'})
  s.win.dispatchEvent(press)
  s.choice=false;c.sync();s.frame()
  assert.equal(s.doc.pointerLockElement,null)
  s.fire('pointerup',{button:0,pointerId:71})
  s.choice=true;c.sync();s.frame()
  assert.equal(s.doc.pointerLockElement,null)
  s.choice=false;c.sync();s.frame()
  assert.equal(s.doc.pointerLockElement,s.canvas)
  s.fire('keydown',{key:'Escape'})
  assert.equal(s.doc.pointerLockElement,null)
  s.fire('focus')
  s.frame()
  assert.equal(s.doc.pointerLockElement,null)
  c.dispose();s.handlers.dispose()
})
test('failed capture on returning to game leaves a click hint, without a lock loop',()=>{
  const s=stage()
  s.canvas.requestPointerLock()
  const c=s.session()
  s.choice=true;c.sync()
  let retries=0
  s.canvas.requestPointerLock=()=>{retries++;throw new Error('activation required')}
  s.choice=false;c.sync();s.frame()
  assert.equal(s.canvas.dataset.resume,'click')
  c.sync();c.sync()
  assert.equal(retries,1)
  c.dispose();s.handlers.dispose()
  assert.equal(s.canvas.dataset.resume,undefined)
})
