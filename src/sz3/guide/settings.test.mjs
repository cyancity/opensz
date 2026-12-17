import test from 'node:test'
import assert from 'node:assert/strict'
import {getTouchSettings,subscribeTouchSettings,setTouchSettings} from '../touch/preferences.js'
import {drive} from '../../drive/store.js'
import {sz,act,getState,set,atStep} from '../store.js'

test('live preferences separate lessons, ambient markers and requested vehicle feedback',async t=>{
  let frame,tip,toast=null
  const controls={dataset:{portrait:'false'}}
  const settings=getTouchSettings()
  const mock={
    addEventListener(){},
    localStorage:{setItem(){}},
    window:Object.assign(new EventTarget(),{location:{search:'?touch=0'}}),
    document:Object.assign(new EventTarget(),{
      querySelector:selector=>selector==='.szhud-toast' ? toast : selector==='.sz-touch' ? controls : null,
      querySelectorAll:()=>[]
    }),
    requestAnimationFrame:fn=>{frame=fn;return 1},
    cancelAnimationFrame:()=>{frame=null},
    getComputedStyle:()=>({paddingTop:'0',paddingBottom:'0',paddingLeft:'0',paddingRight:'0'})
  }
  const original=new Map(Object.keys(mock).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]))
  const fleet=drive.vehicles
  const initial=getState(),start=sz.pos
  const previousTarget=sz.nearVehicleState,previousBike=drive.bicycle
  let dispose
  t.after(()=>{
    dispose?.()
    drive.vehicles=fleet
    sz.pos=start
    set(initial)
    sz.nearVehicleState=previousTarget
    drive.bicycle=previousBike
    setTouchSettings(settings)
    for (const [key,descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor)
      else delete globalThis[key]
    }
  })
  for (const [key,value] of Object.entries(mock))
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value})
  const {mountGuide}=await import('./runtime.js')
  const badge={dataset:{kind:'car'},hidden:true,style:{setProperty(){}},lastElementChild:{},toggleAttribute(){}}
  const layer={clientWidth:375,clientHeight:812,querySelectorAll:()=>[badge],
    style:{setProperty(){}},toggleAttribute(){}}
  const vehicle={x:sz.pos[0]*5,z:sz.pos[1]*5+4,condition:100}
  drive.vehicles=[vehicle]
  dispose=mountGuide(layer,value=>{tip=value},{getTouchSettings,subscribeTouchSettings})
  let now=performance.now()
  frame(now)
  assert.equal(tip.id,'move')
  assert.equal(badge.hidden,false)
  assert.match(tip.text,/WASD/)
  window.location.search='?touch=1'
  frame(now+=300)
  assert.match(tip.text,/左下摇杆区.*外圈/)
  setTouchSettings({mirror:true})
  assert.match(tip.text,/右下摇杆区.*外圈/)
  controls.dataset.portrait='true'
  frame(now+=100)
  assert.match(tip.text,/避开按键.*下方.*摇杆/)
  assert.doesNotMatch(tip.text,/左下|右下/)
  setTouchSettings({stick:'fixed'})
  assert.match(tip.text,/^拖动摇杆.*外圈/)
  setTouchSettings(settings)
  window.location.search='?touch=0'
  frame(now+=300)
  assert.match(tip.text,/WASD/)
  setTouchSettings({contextTips:false})
  assert.equal(tip.id,'move')
  assert.equal(badge.hidden,true)
  setTouchSettings({onboarding:false,contextTips:true})
  assert.equal(tip,null)
  assert.equal(badge.hidden,false)
  // The F target wins over the nearby car. No boarding marker while riding.
  sz.nearVehicleState={kind:'bicycle'}
  frame(now+=100)
  assert.equal(tip,null)
  assert.equal(badge.hidden,true)
  setTouchSettings({onboarding:true})
  assert.equal(tip.id,'bike')
  sz.nearVehicleState=null
  drive.bicycle=true
  frame(now+=100)
  assert.equal(tip,null)
  assert.equal(badge.hidden,true)
  drive.bicycle=false
  setTouchSettings({onboarding:false})
  assert.equal(badge.hidden,false)
  setTouchSettings({contextTips:false})
  assert.equal(badge.hidden,true)
  // Close the first question without answering. The acceptance notice must
  // remain actionable until the player leaves or the requested car arrives.
  assert.ok(act({type:'accept',id:'welcome'}))
  const task=getState().task,accepted=getState().toast
  set({panel:'step'})
  frame(now+=100)
  set({panel:null})
  frame(now+=100)
  assert.ok(atStep())
  assert.match(getState().toast.text,/按 E 继续核卡/)
  sz.pos=[start[0]+5,start[1]]
  frame(now+=100)
  assert.equal(getState().toast,null)
  sz.pos=start
  set({toast:{text:'已接单 · 前往福田站'}})
  frame(now+=100)
  assert.equal(getState().toast,null)
  set({toast:accepted})
  toast={dataset:{arrival:'false'}}
  const arrive=()=>window.dispatchEvent(new CustomEvent('sz-car-arrived',{detail:{vehicle,name:'跑车'}}))
  vehicle.condition=0
  arrive()
  assert.equal(getState().toast,accepted)
  assert.equal(tip,null)
  assert.equal(badge.hidden,true)
  vehicle.condition=100
  arrive()
  assert.equal(getState().toast,null)
  assert.equal(getState().task,task)
  assert.equal(tip.id,'arrival')
  assert.match(tip.text,/跑车已到.*4m$/)
  assert.equal(badge.hidden,false)
  assert.match(badge.lastElementChild.textContent,/上车/)
  const other={text:'已购买瓶装水'}
  set({toast:other})
  arrive()
  assert.equal(getState().toast,other)
  setTouchSettings({onboarding:true})
  assert.match(tip.text,/按 F 上车/)
  drive.vehicles=[{...vehicle,condition:0},vehicle]
  vehicle.z+=21
  setTouchSettings({onboarding:false})
  assert.match(tip.text,/25m/)
  assert.match(badge.lastElementChild.textContent,/找车/)
  vehicle.condition=0
  frame(now+=100)
  assert.equal(tip,null)
  assert.equal(badge.hidden,true)
  vehicle.condition=100
  dispose()
  dispose=null
  assert.equal(frame,null)
  tip=null
  setTouchSettings({contextTips:true})
  arrive()
  assert.equal(tip,null)
})
