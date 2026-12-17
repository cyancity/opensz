import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reliableTap} from './reliableTap.js'

function rig(){
  const events=new Map()
  const button={
    clicks:0,disabled:false,isConnected:true,
    getBoundingClientRect:()=>({left:0,right:56,top:0,bottom:56}),
    addEventListener:(k,v,opts)=>{events.set(k,v);assert.equal(opts.passive,k!=='touchend')},
    removeEventListener:(k,v)=>{assert.equal(events.get(k),v);events.delete(k)},
    click(){this.clicks++}
  }
  const cleanup=reliableTap(button)
  const fire=(key,x,id=9,fields={})=>{
    let blocked=false
    events.get('touch'+key)?.({
      changedTouches:[{clientX:x,clientY:28,identifier:id}],cancelable:true,
      preventDefault(){blocked=true},...fields,
    })
    return blocked
  }
  return {button,fire,cleanup}
}
test('a second thumb can tap a HUD control while the joystick is held, without a duplicate native click',()=>{
  const {fire,button,cleanup}=rig()
  fire('start',26)
  assert.equal(fire('end',26,11),false)
  assert.equal(fire('end',30),true)
  assert.equal(fire('end',30),false)
  assert.equal(button.clicks,1)
  cleanup()
  fire('start',26)
  assert.equal(fire('end',26),false)
})
test('a drag, cancellation, ambiguous tap or disabled button does not trigger the HUD',()=>{
  const {fire,button}=rig()
  for(const key of ['move','cancel','start']){
    fire('start',26);fire(key,47);fire('end',26)
  }
  fire('start',52);fire('end',58)
  fire('start',26);fire('end',26,9,{cancelable:false})
  fire('start',26);fire('end',26,9,{defaultPrevented:true})
  for(const key of ['disabled','isConnected']){
    fire('start',26)
    button[key]=!button[key]
    fire('end',26)
    button[key]=!button[key]
  }
  assert.equal(button.clicks,0)
})
