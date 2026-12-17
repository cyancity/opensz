import test from 'node:test'
import assert from 'node:assert/strict'
import {bindDriveInput,keys,wasPressed} from '../../drive/input.js'
import {bindStreetKeys,dialogKey,messageKey,nextChoice,streetKey} from './keys.js'

function windowWithCard(stage='talk') {
  const win=new EventTarget()
  win.document={}
  const triggered=[],outside=[]
  const button=id=>({id,tagName:'BUTTON',click(){triggered.push(id)},focus(){win.document.activeElement=this}})
  const choices=(stage==='talk'?['hello','route','chat','friend']:['scan','back']).map(button)
  const close=button('close')
  const root={
    querySelectorAll:()=>choices,querySelector:()=>close,
    contains:el=>choices.includes(el)||el===close,
  }
  choices[0].focus()
  const stopDrive=bindDriveInput(win)
  const stopCard=bindStreetKeys(win,root,stage,key=>triggered.push(key),()=>{})
  win.addEventListener('keydown',e=>outside.push(e.code))
  const press=(code,props={})=>win.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code,...props}))
  return {win,triggered,outside,press,stopCard,stopDrive}
}

test('Arrows use the action grid. Tab cycles through close. Enter, Escape and digits belong to the active card',t=>{
  const {win,triggered,outside,press,stopCard,stopDrive}=windowWithCard()
  t.after(stopDrive)
  press('ArrowRight')
  press('ArrowDown')
  assert.equal(win.document.activeElement.id,'friend')
  press('Enter')
  press('Enter',{repeat:true})
  press('Digit4')
  press('Numpad2')
  press('Escape')
  assert.deepEqual(triggered,['friend','friend','route','back'])
  press('Tab')
  assert.equal(win.document.activeElement.id,'close')
  press('Tab',{shiftKey:true})
  assert.equal(win.document.activeElement.id,'friend')
  for(const key of ['Digit1','Digit2','Digit3','Digit5','Digit0','KeyJ','KeyF','KeyN','Space','KeyY','ArrowUp']){
    assert.equal(press(key),false)
    assert.equal(wasPressed(key),false,'no stale gameplay action '+key)
    assert.ok(Object.values(keys).every(k=>k===false))
  }
  assert.deepEqual(outside,[])
  stopCard()
  press('Digit4')
  assert.deepEqual(outside,['Digit4'])
})

test('E 和 L 都能关掉街坊卡片，Esc 一定能关',t=>{
  for(const code of ['KeyE','KeyL','Escape']){
    const {triggered,outside,press,stopCard,stopDrive}=windowWithCard()
    try{
      press(code)
      assert.equal(triggered.length,1,code+' 应该触发一个动作')
      assert.equal(['close','back'].includes(triggered[0]),true,code+' 只能关闭或返回')
      assert.deepEqual(outside,[],code+' 不应该漏给街景')
    }finally{
      stopCard()
      stopDrive()
    }
  }
})

test('A fresh WASD key exits any street card and reaches walking. Repeats and Y cannot confirm or close a scan',()=>{
  for(const stage of ['talk','scan','saved'])for(const code of ['KeyW','KeyA','KeyS','KeyD']){
    const {triggered,outside,press,stopCard,stopDrive}=windowWithCard(stage)
    try {
      press('KeyY')
      press(code,{repeat:true})
      assert.deepEqual(triggered,[])
      assert.deepEqual(outside,[])
      assert.equal(wasPressed(code),false)
      press(code)
      assert.deepEqual(triggered,['close'])
      assert.deepEqual(outside,[code])
      assert.equal(wasPressed(code),false)
      assert.ok(Object.values(keys).every(k=>!k))
    }finally{
      stopCard()
      stopDrive()
    }
  }
})

test('An open exchange requires a new deliberate confirmation. Modified shortcuts and IME remain native',t=>{
  const {triggered,outside,press,stopCard,stopDrive}=windowWithCard('scan')
  t.after(stopDrive)
  t.after(stopCard)
  press('Digit4')
  press('Digit4',{repeat:true})
  press('Enter',{repeat:true})
  press('Enter',{isComposing:true})
  press('KeyF',{ctrlKey:true})
  press('KeyK',{metaKey:true})
  assert.deepEqual(triggered,[])
  assert.deepEqual(outside,['Enter','KeyF','KeyK'])
  press('Enter')
  press('ArrowDown')
  press('NumpadEnter')
  assert.deepEqual(triggered,['scan','back'])
  assert.equal(streetKey({code:'KeyK'}),'contacts')
  assert.equal(streetKey({code:'KeyL'}),'close')
  assert.equal(streetKey({code:'KeyE'}),'close')
  assert.equal(nextChoice(3,'ArrowDown',5,true),4)
  assert.equal(nextChoice(4,'ArrowDown',5,true),0)
})

test('Only a fresh plain Enter sends a message. Shift+Enter, shortcuts and IME keep their defaults',()=>{
  let sent=0
  function press(props={}) {
    let prevented=false
    messageKey({key:'Enter',...props,preventDefault(){prevented=true}},()=>{sent++})
    return prevented
  }
  for(const props of [
    {shiftKey:true},{altKey:true},{ctrlKey:true},{metaKey:true},{ctrlKey:true,shiftKey:true},
    {isComposing:true},{nativeEvent:{isComposing:true}},{keyCode:229},{nativeEvent:{keyCode:229}},
    {key:'ArrowDown'},{defaultPrevented:true},
  ])assert.equal(press(props),false,JSON.stringify(props))
  assert.equal(sent,0)
  assert.equal(press(),true)
  assert.equal(press({repeat:true}),true)
  assert.equal(sent,1)
})

test('The focused chat log scrolls natively while its read-aloud buttons retain arrow navigation',()=>{
  const log={matches:selector=>selector.includes('[role="log"]'),closest:()=>null}
  let focused=log,prevented=0
  const buttons=[0,1].map(()=>({
    matches:()=>false,closest:()=>null,getClientRects:()=>[{}],focus(){focused=this},
  }))
  const pane={querySelectorAll(selector){
    assert.equal(selector,'.szd-chat button:enabled')
    return buttons
  }}
  const press=key=>dialogKey({key,target:focused,currentTarget:pane,preventDefault(){prevented++}})
  for(const key of ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','PageDown','PageUp','Home','End']){
    assert.equal(press(key),false,key)
    assert.equal(focused,log)
  }
  assert.equal(prevented,0)
  focused=buttons[0]
  assert.equal(press('ArrowDown'),true)
  assert.equal(focused,buttons[1])
  assert.equal(prevented,1)
})

test('Address book arrows select a visible result without taking over text editing or IME',()=>{
  let focus=-1,prevented=0
  const results=[0,1,2].map((n)=>({
    closest:()=>true,matches:()=>false,
    getClientRects:()=>n===1?[]:[{}],focus:()=>{focus=n},
  }))
  const e={
    key:'ArrowDown',currentTarget:{querySelectorAll(selector){
      assert.equal(selector,'.szd-results button:enabled')
      return results
    }},
    target:results[0],preventDefault:()=>{prevented++},
  }
  assert.equal(dialogKey(e),true)
  assert.equal(focus,2)
  e.target=results[2]
  assert.equal(dialogKey(e),true)
  assert.equal(focus,0)
  e.target={matches:sel=>sel==='input',closest:sel=>sel==='.szd-contacts'}
  for(const key of ['ArrowLeft','ArrowRight'])assert.equal(dialogKey({...e,key}),false)
  assert.equal(dialogKey({...e,nativeEvent:{isComposing:true}}),false)
  assert.equal(dialogKey({...e,key:'ArrowUp'}),true)
  assert.equal(focus,2)
  assert.equal(dialogKey(e),true)
  assert.equal(focus,0)
  e.target={matches:sel=>sel.includes('textarea')}
  assert.equal(dialogKey(e),false)
  assert.equal(dialogKey({...e,isComposing:true}),false)
  assert.equal(prevented,4)
})
