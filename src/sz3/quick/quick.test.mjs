import test from 'node:test'
import assert from 'node:assert/strict'
import {actions,activate,available,shortcuts} from './actions.js'
import {bindQuickInput,isQuickOpen} from './input.js'

const walk={mode:'walk'}
const driving=kind=>({mode:'drive',vehicle:{kind}})
const entries=(drive=walk,car,s={},motion={},pose={},hands={})=>
  Object.fromEntries(actions(s,drive,{nearVehicleState:car},motion,pose,hands,1000).map(item=>[item.id,item]))

test('street only, excluding active panels, scripts and alternate cameras',()=>{
  assert.ok(available({},walk,{}))
  assert.ok(available({},driving('car'),{}))
  for(const s of [{panel:'map'},{panel:'phone'},{panel:'npc'},{job:{}},{ride:{}},{task:{until:1}},
    {camMode:'overlook'},{portrait:true}])assert.equal(available(s,walk,{}),false)
  for(const d of [{mode:'drive'},{mode:'garage'},{...walk,photoActive:true}])assert.equal(available({},d,{}),false)
  for(const script of [{open:true},{report:{}}])assert.equal(available({},walk,script),false)
})

test('walking, car and motorcycle dispatch through the existing events, panels and taps',()=>{
  const sent=[]
  const run=item=>activate(item,{
    emit:name=>sent.push('event '+name),panel:name=>sent.push('panel '+name),tap:key=>sent.push(key)
  })
  const w=entries(walk,{condition:1}),car=entries(driving('car')),moto=entries(driving('moto'))
  for(const item of [w.help,w.gesture,w.phone,w.talk,w.map,w.settings,w.board,w.view,car.exit,car.view,car.horn,moto.view])run(item)
  assert.deepEqual(sent,['event sz-help','event sz-gestures','panel phone','event sz-npc-talk','panel map','panel display',
    'KeyF','KeyV','KeyF','KeyC','KeyH','KeyV'])
  assert.equal(car.phone,undefined)
  assert.equal(moto.gesture,undefined)
  assert.deepEqual(shortcuts('walk').map(pair=>pair[0]),['V','Y','E','K','F','B'])
  assert.deepEqual(shortcuts('car'),[['C','视角'],['V','驾驶席'],['F','下车']])
  assert.deepEqual(shortcuts('moto'),[['V','视角'],['F','下车']])
})

test('unavailable actions do not generate edges, even on the last repair tick',()=>{
  const disabled=[
    entries().board,
    entries(walk,{condition:0,repairAt:1000}).board,
    entries(walk,{condition:90},{},{air:true}).board,
    entries(walk,null,{},{},{slide:1}).gesture,
    entries(walk,null,{},{},{},{item:'phone'}).gesture
  ]
  assert.equal(disabled[1].reason,'检修 1s')
  for(const item of disabled){
    assert.ok(item.reason)
    activate(item,{tap:assert.fail,emit:assert.fail})
  }
})

test('暂停驾驶时汽车和摩托仍可下车、看手机、切视角，步行仅禁上车与试驾',()=>{
  const s={law:{reason:'pedestrian',lockedUntil:Date.now()+60000}}
  const sent=[]
  const run=item=>activate(item,{
    emit:name=>sent.push(name),panel:name=>sent.push(name),tap:key=>sent.push(key)
  })
  for(const kind of ['car','moto']){
    const d=driving(kind),items=entries(d,null,s)
    assert.ok(available(s,d,{}))
    assert.ok(!items.help.reason&&!items.settings.reason&&!items.map.reason)
    const cameraKeys=kind==='car'?['C','V']:['V']
    assert.equal(items.view.key,cameraKeys[0])
    assert.deepEqual(shortcuts(kind,true).map(([key])=>key),[...cameraKeys,'F','B','M','O'])
    assert.ok(!entries(d,null,s,{air:true}).exit.reason)
    sent.length=0
    for(const item of [items.exit,items.phone,items.view])run(item)
    assert.deepEqual(sent,['KeyF','phone',kind==='car'?'KeyC':'KeyV'])
  }
  const w=entries(walk,{condition:100},s)
  assert.ok(available(s,walk,{}))
  assert.deepEqual(shortcuts('walk',true).map(([key])=>key),['V','Y','E','K','B','M','O'])
  sent.length=0
  for(const item of [w.board,w.trial,w.gesture,w.view,w.phone,w.map,w.settings,w.help])run(item)
  assert.deepEqual(sent,['sz-gestures','KeyV','phone','map','display','sz-help'])
  s.law.lockedUntil=Date.now()-1
  const restored=entries(walk,{condition:100},s)
  assert.ok(!restored.board.reason&&!restored.trial.reason)
})

function fixture(t,win=new EventTarget(),radial){
  const doc=new EventTarget()
  const log=[],canvas={isConnected:true,requestPointerLock(){log.push('request')}}
  const scene={kind:'walk',enabled:true,modal:false}
  const wheel={contains:el=>el===wheel,close:()=>log.push('close')}
  win.document=doc
  doc.body={classList:{contains:()=>false}}
  doc.querySelector=()=>scene.modal
  doc.pointerLockElement=canvas
  doc.exitPointerLock=()=>{log.push('exit');doc.pointerLockElement=null}
  const controls=bindQuickInput(win,{
    canvas:()=>canvas,mode:()=>scene.kind,allowed:()=>scene.enabled,wheel:()=>wheel,radial,
    changed:(open,resume,locked)=>Object.assign(scene,{open,resume,locked}),
    release:()=>{
      log.push(isQuickOpen()?'clear-open':'clear-closed')
      win.dispatchEvent(new Event('sz-controls-release'))
    }
  })
  t.after(()=>{controls.dispose();assert.equal(isQuickOpen(),false)})
  function fire(type,props={},target=canvas){
    const event=Object.assign(new Event(type,{cancelable:true}),props)
    Object.defineProperty(event,'target',{value:target})
    win.dispatchEvent(event)
    return event.defaultPrevented
  }
  return {doc,win,scene,log,fire,controls,canvas,wheel}
}

test('legacy locked middle click releases input once, Esc never requests relock',t=>{
  const {doc,log,fire,scene,controls,canvas}=fixture(t)
  const button=1
  assert.equal(fire('pointerdown',{button,pointerType:'mouse'}),true)
  doc.dispatchEvent(new Event('pointerlockchange'))
  assert.equal(controls.ready(),true)
  fire('mousedown',{button})
  assert.equal(fire('auxclick',{button}),true)
  assert.deepEqual(log,['clear-open','exit'])
  assert.equal(fire('keydown',{code:'KeyF'}),true)
  assert.equal(fire('keydown',{key:'Escape'}),true)
  assert.equal(isQuickOpen(),false)
  assert.equal(scene.resume,false)
  assert.deepEqual(log,['clear-open','exit','clear-open','close','clear-closed'])
  assert.equal(controls.restore,undefined)
  doc.pointerLockElement=canvas
  doc.dispatchEvent(new Event('pointerlockchange'))
  assert.ok(scene.locked&&!scene.resume)
})

test('without the radial adapter, unlocked, map, chat, pen, modified clicks and foreign locks pass through',t=>{
  const {doc,scene,fire,log,canvas}=fixture(t)
  const map={},chat={isContentEditable:true}
  for(const button of [1,2]){
    for(const target of [map,chat]){
      doc.pointerLockElement=target
      assert.equal(fire('pointerdown',{button},target),false)
      assert.equal(fire('contextmenu',{button},target),false)
    }
    doc.pointerLockElement=null
    assert.equal(fire('mousedown',{button}),false)
    doc.pointerLockElement=canvas
    doc.activeElement=chat
    assert.equal(fire('pointerdown',{button}),false)
    doc.activeElement=null
    scene.modal=true
    assert.equal(fire('pointerdown',{button}),false)
    scene.modal=false
    for(const extra of [{pointerType:'touch'},{pointerType:'pen'},{ctrlKey:true},{button:0}]){
      assert.equal(fire('pointerdown',{button,...extra}),false)
    }
  }
  assert.deepEqual(log,[])
})

test('wheel click stays local, outside cancels, a HUD click remains usable',t=>{
  const {doc,fire,wheel,canvas,scene}=fixture(t)
  fire('mousedown',{button:1})
  fire('blur',{},wheel)
  assert.equal(fire('pointerdown',{button:0},wheel),false)
  assert.ok(isQuickOpen())
  assert.equal(fire('pointerdown',{button:0}),true)
  assert.ok(!scene.resume&&!isQuickOpen())
  doc.pointerLockElement=canvas
  fire('mousedown',{button:1})
  assert.equal(fire('pointerdown',{button:0},{}),false)
  assert.ok(!scene.resume&&!isQuickOpen())
})

test('drive double-click targets only the street, stale commands and chat input pass through',t=>{
  const {doc,scene,controls,fire,canvas,log}=fixture(t)
  doc.pointerLockElement=null
  fire('dblclick',{button:0})
  scene.kind='bicycle'
  fire('dblclick',{button:0})
  scene.kind='car'
  fire('dblclick',{button:0},{})
  fire('dblclick',{button:0})
  assert.deepEqual(log,['request'])
  doc.pointerLockElement=canvas
  assert.ok(fire('pointerdown',{button:1}))
  scene.enabled=false
  assert.equal(controls.ready(),false)
  assert.equal(fire('contextmenu',{button:2}),false)
  assert.equal(fire('keydown',{key:'Escape'},{isContentEditable:true}),false)
  assert.equal(isQuickOpen(),false)
})

test('lock failure, page blur and unmount cannot strand the input guard',t=>{
  const {doc,win,fire,controls,canvas,scene}=fixture(t)
  doc.exitPointerLock=()=>{throw Error('unsupported')}
  assert.ok(fire('mousedown',{button:1}))
  assert.ok(!isQuickOpen()&&!scene.resume)
  doc.exitPointerLock=()=>{doc.pointerLockElement=null}
  assert.ok(fire('mousedown',{button:1}))
  fire('blur',{},win)
  assert.ok(!isQuickOpen()&&!scene.resume)
  doc.pointerLockElement=canvas
  assert.ok(fire('mousedown',{button:1}))
  controls.dispose()
  doc.pointerLockElement=canvas
  assert.equal(fire('mousedown',{button:1}),false)
  assert.equal(isQuickOpen(),false)
})

test('drive capture cannot carry throttle or a queued F across the wheel boundary',async t=>{
  const win=new EventTarget()
  // Register the actual driver first, as in the street bundle.
  const original=Object.getOwnPropertyDescriptor(globalThis,'addEventListener')
  let driver
  try{
    globalThis.addEventListener=win.addEventListener.bind(win)
    driver=await import('../../drive/input.js?quick-test')
  }finally{
    if(original)Object.defineProperty(globalThis,'addEventListener',original)
    else delete globalThis.addEventListener
  }
  const chosen=[]
  const {fire}=fixture(t,win,{
    items:()=>[{id:'view'}],aim:()=>{},choose:id=>chosen.push(id)
  })
  fire('keydown',{code:'KeyW'})
  fire('keydown',{code:'KeyF'})
  assert.equal(driver.keys.throttle,true)
  fire('mousedown',{button:1})
  fire('mouseup',{button:1})
  assert.equal(driver.keys.throttle,false)
  assert.equal(driver.wasPressed('KeyF'),false)
  fire('keydown',{code:'KeyW',repeat:true})
  fire('keydown',{code:'KeyF'})
  assert.equal(driver.keys.throttle,false)
  assert.equal(driver.wasPressed('KeyF'),false)
  assert.ok(fire('keydown',{key:'ArrowRight',code:'ArrowRight'}))
  assert.equal(driver.keys.right,false)
  assert.equal(driver.wasPressed('ArrowRight'),false)
  assert.ok(fire('keydown',{key:'Enter'}))
  assert.deepEqual(chosen,['view'])
  assert.equal(isQuickOpen(),false)
  fire('keydown',{code:'KeyF'})
  assert.equal(driver.wasPressed('KeyF'),true)
  assert.equal(driver.wasPressed('KeyF'),false)
})
