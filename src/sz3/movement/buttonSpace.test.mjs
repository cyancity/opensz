import test from 'node:test'
import assert from 'node:assert/strict'
import {bindDriveInput,keys as car,wasPressed} from '../../drive/input.js'
import {drive} from '../../drive/store.js'
import {motion} from '../contact.js'
import {getState} from '../store.js'
import {newMoves} from './slide.js'
import {attachFootInput,keys} from './useFootInput.js'

// Node 没有 DOM 树，按驾驶捕获、按钮处理、步行冒泡的顺序注册监听。
function setup(t,driving=false){
  const saved={window:globalThis.window,document:globalThis.document}
  const {mode,vehicle}=drive,state=getState(),panel=state.panel
  const oldKeys={...keys},oldMotion={...motion}
  const host=globalThis.window=new EventTarget()
  globalThis.document=new EventTarget()
  state.panel=null
  drive.mode=driving?'drive':'walk'
  drive.vehicle=driving?{kind:'car'}:null
  const moves=newMoves()
  const unbind=bindDriveInput(host)
  const events=[]
  for(const type of ['keydown','keyup'])host.addEventListener(type,e=>{
    if(!e.target.mic)return
    events.push([type,e.defaultPrevented])
    if(type==='keydown'&&!e.repeat&&e.code==='Space')e.preventDefault()
  })
  const detach=attachFootInput({
    gl:{domElement:Object.assign(new EventTarget(),{style:{}})},spring:{reset(){}},
    moves,camYawRef:{current:0},pitchRef:{current:0}
  })
  t.after(()=>{
    detach()
    unbind()
    Object.assign(drive,{mode,vehicle})
    state.panel=panel
    Object.assign(motion,oldMotion)
    for(const code in keys)delete keys[code]
    Object.assign(keys,oldKeys)
    for(const [name,value] of Object.entries(saved)){
      if(value===undefined)delete globalThis[name]
      else globalThis[name]=value
    }
  })
  function send(target,code='Space',type='keydown',repeat=false){
    const event=Object.assign(new Event(type,{cancelable:true}),{code,repeat})
    if(target)Object.defineProperty(event,'target',{value:target})
    host.dispatchEvent(event)
    return event.defaultPrevented
  }
  function idle(){
    assert.equal(car.handbrake,false)
    assert.equal(wasPressed('Space'),false)
    assert.ok(!keys.Space)
    assert.equal(moves.queued,0)
    assert.equal(motion.queued,false)
    assert.equal(motion.launch,null)
  }
  return {send,events,idle}
}

function control(tagName,selector=tagName.toLowerCase()){
  return {tagName,closest(list){return list.split(/,\s*/).includes(selector)?this:null}}
}
const mic={...control('BUTTON'),mic:true}

for(const driving of [true,false]){
  test((driving?'驾驶':'步行')+'时话筒独占空格，按住、松开均不产生游戏输入',t=>{
    const {send,events,idle}=setup(t,driving)
    send(mic)
    idle()
    send(mic,'Space','keydown',true)
    idle()
    send(mic,'Space','keyup')
    idle()
    assert.deepEqual(events,[['keydown',false],['keydown',false],['keyup',false]])
  })
}

test('同行按钮、按钮内图标和键盘控件保留空格与回车默认行为',t=>{
  const {send,idle}=setup(t)
  const open={...control('BUTTON'),'aria-label':'打开同行'}
  const icon={tagName:'svg',closest:list=>open.closest(list)}
  for(const target of [open,icon,control('DIV','[role=button]'),control('SUMMARY'),control('SPAN','[data-paddle]')]){
    for(const code of ['Space','Enter']){
      assert.equal(send(target,code),false)
      idle()
      assert.equal(send(target,code,'keyup'),false)
    }
  }
})

test('焦点离开话筒后长按重复不接管，重新按空格可跳跃，换焦点松手仍清键',t=>{
  const {send,idle}=setup(t)
  send(mic)
  send(null,'Space','keydown',true)
  idle()
  send(null,'Space','keyup')
  assert.equal(send(null),true)
  assert.equal(motion.queued,true)
  assert.equal(keys.Space,true)
  send(mic,'Space','keyup')
  assert.equal(keys.Space,false)
  assert.equal(car.handbrake,false)
})

test('话筒有焦点时仍可驾驶并使用 F、V，回到街景可拉手刹',t=>{
  const {send}=setup(t,true)
  send(mic)
  send(mic,'KeyW')
  assert.equal(car.throttle,true)
  for(const code of ['KeyF','KeyV']){
    send(mic,code)
    assert.equal(wasPressed(code),true)
    assert.equal(wasPressed(code),false)
    send(mic,code,'keyup')
  }
  send(mic,'Space','keyup')
  assert.equal(car.throttle,true)
  send(mic,'KeyW','keyup')
  assert.equal(car.throttle,false)
  assert.equal(send(null),true)
  assert.equal(car.handbrake,true)
  assert.equal(wasPressed('Space'),true)
  send(null,'Space','keydown',true)
  assert.equal(car.handbrake,true)
  assert.equal(wasPressed('Space'),false)
  send(null,'Space','keyup')
  assert.equal(car.handbrake,false)
})
