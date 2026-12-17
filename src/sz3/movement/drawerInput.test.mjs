import test from 'node:test'
import assert from 'node:assert/strict'
import {roadZ} from '../avenue/axis.js'
import {motion} from '../contact.js'
import {getState,set,sz} from '../store.js'
import {isHudDrawerOpen,setHudDrawer,touch} from '../touch/input.js'
import {attachFootInput,keys} from './useFootInput.js'
import {createWalker} from './walker.js'

function street(t){
  const globals={window:globalThis.window,document:globalThis.document}
  const oldKeys={...keys},scene={...sz},contact={...motion},stick={...touch}
  const drawer=isHudDrawerOpen(),camMode=getState().camMode
  const win=globalThis.window=new EventTarget()
  const doc=globalThis.document=new EventTarget()
  const canvas=Object.assign(new EventTarget(),{style:{}})
  const walker=createWalker(),yaw={current:0},pitch={current:0}
  const detach=attachFootInput({gl:{domElement:canvas},spring:{reset(){},push(){}},
    moves:walker.moves,camYawRef:yaw,pitchRef:pitch})
  t.after(()=>{
    doc.pointerLockElement=null
    detach()
    walker.dispose()
    setHudDrawer(drawer)
    set({camMode})
    Object.assign(sz,scene)
    Object.assign(motion,contact)
    Object.assign(touch,stick)
    for(const code in keys)delete keys[code]
    Object.assign(keys,oldKeys)
    for(const [name,value] of Object.entries(globals)){
      if(value===undefined)delete globalThis[name]
      else globalThis[name]=value
    }
  })
  sz.pos=[-91.55,roadZ(-91.55,1)]
  set({camMode:'third'})
  const tick=()=>walker.step(1/60,yaw,pitch,.34)
  tick()
  function key(code,type='keydown',repeat=false){
    const e=Object.assign(new Event(type,{cancelable:true}),{code,repeat})
    Object.defineProperty(e,'target',{value:doc.activeElement||canvas})
    win.dispatchEvent(e)
    return e.defaultPrevented
  }
  return {key,tick,canvas,yaw}
}

test('开菜单清除旧按键，关闭后忽略长按连发，重新按下立即恢复步行和视角',t=>{
  const {key,tick}=street(t)
  const start=[...sz.pos]
  key('KeyW')
  key('Space')
  assert.ok(keys.KeyW&&motion.queued)
  document.activeElement={tagName:'BUTTON',closest:q=>q.includes('button')}
  setHudDrawer(true)
  assert.ok(!keys.KeyW&&!motion.queued)
  for(const code of ['Space','Enter','Escape','ArrowUp','KeyV','ShiftLeft']){
    assert.equal(key(code),false)
    assert.ok(!keys[code])
  }
  // 抽屉打开后迟到的摇杆值也不能穿透逐帧采样。
  touch.y=1
  tick()
  assert.deepEqual(sz.pos,start)
  assert.equal(getState().camMode,'third')
  setHudDrawer(false)
  for(const code of ['KeyW','ArrowUp','KeyV','ShiftLeft'])key(code,'keydown',true)
  tick()
  assert.deepEqual(sz.pos,start)
  assert.equal(getState().camMode,'third')
  for(const code of ['KeyW','ArrowUp','KeyV','ShiftLeft'])key(code,'keyup')
  assert.equal(key('ArrowUp'),true)
  tick()
  assert.deepEqual(sz.pos,start)
  key('KeyW')
  tick()
  assert.ok(sz.pos[1]<start[1]&&!sz.running)
  key('KeyV')
  assert.equal(getState().camMode,'first')
  document.activeElement={isContentEditable:true}
  key('KeyW','keyup')
  key('ArrowUp','keyup')
  key('KeyV','keyup')
  key('KeyV')
  assert.ok(!keys.ArrowUp&&!keys.KeyW&&!keys.KeyV)
  assert.equal(getState().camMode,'first')
})

test('菜单阻止锁定鼠标转向，失焦后长按连发不能恢复移动',t=>{
  const {key,canvas,yaw}=street(t)
  document.pointerLockElement=canvas
  const move=()=>document.dispatchEvent(Object.assign(new Event('mousemove'),{movementX:40,movementY:0}))
  setHudDrawer(true)
  move()
  assert.equal(yaw.current,0)
  setHudDrawer(false)
  move()
  assert.notEqual(yaw.current,0)
  key('KeyW')
  window.dispatchEvent(new Event('blur'))
  key('KeyW','keydown',true)
  assert.ok(!keys.KeyW)
  key('KeyW','keyup')
  key('KeyW')
  assert.ok(keys.KeyW)
})
