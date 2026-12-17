import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import {buttonReleases} from './input.js'
import {reliableTap} from './reliableTap.js'

// Exercise the component's handlers in Node without compiling JSX. Keep the
// refs and the native touch listeners mounted when the gesture slot changes.
const source=readFileSync(new URL('./TouchButton.jsx',import.meta.url),'utf8')
const body=source.slice(source.indexOf('  const timeout=useRef'),source.indexOf('  return <button'))
const bind=compileFunction(body+`
  return {element,down,...releases,keyboard,click}
`,['useRef','useLayoutEffect','buttonReleases','reliableTap','onLong','onTap',
  'setTimeout','clearTimeout','vibrateTouch','holdKey','onHold','disabled','slot','code'])

function setup(){
  const refs=[],actions=[]
  let handlers,more=false,timer
  const el=Object.assign(new EventTarget(),{
    dataset:{},isConnected:true,setPointerCapture(){},
    getBoundingClientRect:()=>({left:0,top:0,right:56,bottom:56}),
    click(){handlers.click({currentTarget:el,detail:0})}
  })
  function render(){
    let i=0
    const ref=value=>refs[i++]??={current:value}
    const effects=[]
    const expand=()=>{actions.push('long');more=true;render()}
    const tap=()=>{actions.push(more?'back':'tap');more=false;render()}
    handlers=bind(ref,fn=>effects.push(fn),buttonReleases,reliableTap,more?undefined:expand,tap,
      (fn,ms)=>{assert.equal(ms,420);timer=fn;return fn},
      fn=>{if(timer===fn)timer=null},()=>{},false,null,false,'gesture',undefined)
    if(!handlers.element.current){
      handlers.element.current=el
      for(const effect of effects)effect()
    }
  }
  render()
  const pointer=(name,id=2)=>handlers[name]({
    currentTarget:el,button:0,pointerId:id,stopPropagation(){}
  })
  function touch(name,id=12,bubbles=true){
    const event=new Event(name,{cancelable:true,bubbles})
    event.changedTouches=[{identifier:id,clientX:20,clientY:20}]
    el.dispatchEvent(event)
    return event.defaultPrevented
  }
  return {
    actions,el,pointer,touch,
    expire(){const fire=timer;timer=null;fire?.()},
    native(id=2){handlers.click({currentTarget:el,detail:1,nativeEvent:{pointerId:id}})},
    key(code){
      handlers.keyboard({type:'keydown',code,currentTarget:el})
      if(code==='Enter')el.click()
      handlers.keyboard({type:'keyup',code,currentTarget:el})
      if(code==='Space')el.click()
    }
  }
}

test('short press activates once despite implicit capture loss and duplicate click',()=>{
  const r=setup()
  r.pointer('down')
  r.pointer('onPointerUp')
  r.pointer('onLostPointerCapture')
  r.expire()
  assert.deepEqual(r.actions,[])
  r.native()
  r.native()
  assert.deepEqual(r.actions,['tap'])
})

test('short touch uses the real reliableTap click and ignores a second native click',()=>{
  const r=setup()
  r.pointer('down')
  r.touch('touchstart')
  r.pointer('onPointerUp')
  assert.equal(r.touch('touchend'),true)
  r.native()
  assert.deepEqual(r.actions,['tap'])
})

test('an interrupted touchend bubble cannot leave the button swallowing assistive clicks',()=>{
  const r=setup()
  r.pointer('down')
  r.touch('touchstart')
  r.expire()
  r.pointer('onPointerUp')
  assert.equal(r.touch('touchend',12,false),true)
  assert.deepEqual(r.actions,['long'])
  r.el.click()
  assert.deepEqual(r.actions,['long','back'])
})

for(const tail of ['none','native','touch']){
  test(`long press with ${tail} tail leaves the first independent activation available`,()=>{
    for(const code of ['Enter','Space',null]){
      const r=setup()
      r.pointer('down')
      if(tail==='touch')r.touch('touchstart')
      r.expire()
      r.pointer('onPointerUp')
      r.pointer('onLostPointerCapture')
      if(tail==='touch')assert.equal(r.touch('touchend'),true)
      if(tail!=='none')r.native()
      assert.deepEqual(r.actions,['long'])
      assert.equal(r.el.dataset.ptr,undefined)
      if(code)r.key(code)
      else r.el.click()
      assert.deepEqual(r.actions,['long','back'])
    }
  })
}

for(const end of ['onPointerCancel','onLostPointerCapture']){
  test(`${end} aborts a pending or completed long press without blocking access`,()=>{
    for(const long of [false,true]){
      const r=setup()
      r.pointer('down')
      r.touch('touchstart')
      if(long)r.expire()
      r.pointer(end)
      r.expire()
      r.pointer('onPointerUp')
      r.touch('touchend')
      r.native()
      assert.equal(r.el.dataset.ptr,undefined)
      assert.deepEqual(r.actions,long?['long']:[])
      r.el.click()
      assert.deepEqual(r.actions,long?['long','back']:['tap'])
    }
  })
}

test('a second pointer cannot end the long press or consume a subsequent tap',()=>{
  const r=setup()
  r.pointer('down')
  r.pointer('down',3)
  r.pointer('onPointerCancel',3)
  r.native(3)
  r.expire()
  r.pointer('onPointerUp')
  r.native()
  assert.deepEqual(r.actions,['long'])
  r.pointer('down',4)
  r.pointer('onPointerUp',4)
  r.native(3)
  assert.deepEqual(r.actions,['long'])
  r.native(4)
  assert.deepEqual(r.actions,['long','back'])
})

test('overlapping touches on one button cannot return in either release order',()=>{
  for(const order of [[2,3],[3,2]]){
    const r=setup()
    r.pointer('down',2)
    r.touch('touchstart',12)
    r.expire()
    r.pointer('down',3)
    r.touch('touchstart',13)
    for(const id of order){
      r.pointer('onPointerUp',id)
      r.touch('touchend',id+10)
      r.native(id)
    }
    assert.deepEqual(r.actions,['long'])
    r.pointer('down',4)
    r.touch('touchstart',14)
    r.pointer('onPointerUp',4)
    assert.equal(r.touch('touchend',14),true)
    r.native(4)
    assert.deepEqual(r.actions,['long','back'])
  }
})
