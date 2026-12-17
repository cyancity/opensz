import test from 'node:test'
import assert from 'node:assert/strict'
import {startGesture,stopGesture} from '../../avatar/gestures.js'
import {benches,endSeats,seatNear} from '../../avatar/seats.js'
import {reliableTap} from '../../touch/reliableTap.js'
import {gardens,terraceAction,terraceMove,terraceSpawn,terraceKey} from '../../../cars/terrace.js'
import {streetPlace,roofPlace,samePlace} from './places.js'
import {bindStill,wasStillEscape} from './session.js'

function street(){
  const state={hp:100,money:200,task:{id:'test'},delivery:{deadlineAt:1000}}
  const sz={pos:[2,4]},drive={mode:'walk'},pose={},motion={}
  const read=()=>streetPlace(state,sz,drive,pose,motion)
  return {state,sz,drive,pose,motion,read}
}

test('real shelter seats, end seats and sitting in place use the existing gesture',()=>{
  for(const board of [benches[0],endSeats[0],null]){
    const {state,sz,drive,pose,motion,read}=street()
    if(board)sz.pos=[board.x,board.z]
    const seat=board?seatNear(...sz.pos):null
    if(board)assert.ok(seat)
    assert.equal(read(),null)
    startGesture('sit',{seat},pose)
    const before=structuredClone({state,sz,drive,pose,motion})
    const a=read()
    assert.ok(samePlace(a,read()))
    assert.deepEqual({state,sz,drive,pose,motion},before)
    sz.pos[0]+=.001
    assert.ok(!samePlace(a,read()))
    stopGesture(pose)
    assert.equal(read(),null)
  }
})

test('car proximity uses metres, not the boarding radius or camera lean',()=>{
  const {sz,pose,read}=street()
  pose.lean=1
  assert.equal(read(),null)
  const car={kind:'car',speed:0,x:13,z:20}
  sz.nearVehicleState=car
  const a=read()
  assert.equal(a.anchor,car)
  for(const patch of [{kind:'bicycle'},{kind:'moto'},{driving:true},{x:13.1},{speed:-1}]){
    sz.nearVehicleState={...car,...patch}
    assert.equal(read(),null)
  }
  sz.nearVehicleState={...car}
  assert.ok(!samePlace(a,read()))
})

test('interruptions revoke even a stale sit pose',()=>{
  for(const [field,patches] of Object.entries({
    state:[{panel:'phone'},{panel:'display'},{portrait:true},{ride:{}},{route:{}},{job:{}},
      {task:{until:1}},{hp:0},{camMode:'overlook'}],
    sz:[{moving:true},{running:true}],drive:[{mode:'drive'},{vehicle:{}},{bicycle:true},{photoActive:true}],
    pose:[{wheelOpen:true},{streetCardOpen:true},{photo:true},{slide:1}],
    motion:[{air:true},{stun:1},{respawn:1},{queued:true}]
  }))for(const patch of patches){
    const env=street()
    startGesture('sit',{},env.pose)
    Object.assign(env[field],patch)
    assert.equal(env.read(),null,field+JSON.stringify(patch))
  }
})

test('public walk, free terrace bench, standing up and same-view reset',()=>{
  const p=terraceSpawn(),controls={current:{walk:p}}
  const read=()=>roofPlace('walk',controls)
  for(const view of ['city','plot','lift','stage','inside','detail'])assert.equal(roofPlace(view,controls),null)
  const a=read()
  p.yaw+=.1
  p.pitch-=.1
  assert.ok(samePlace(a,read()))
  terraceKey(p,'KeyW',{})
  assert.equal(read(),null)
  p.keys.clear()
  controls.current.walk=terraceSpawn()
  assert.ok(!samePlace(a,read()))
  controls.current.walk=p
  const [x,z,width,side=-1]=gardens[0],pass={paid:false}
  Object.assign(p,{x:x+width*.21,z:z+3*side})
  terraceMove(p,0,-side*5,pass)
  const action=terraceAction(p,pass)
  assert.equal(action.type,'sit')
  p.seat={x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch}
  Object.assign(p,action.seat)
  const seated=read()
  assert.equal(seated.anchor,p.seat)
  assert.equal(terraceAction(p,pass).type,'stand')
  p.seat=null
  assert.ok(!samePlace(seated,read()))
})

function harness(scene='street'){
  const win=new EventTarget(),doc=win.document=new EventTarget()
  const events=[],frames=new Map()
  let seq=0
  const env=street(),p=terraceSpawn()
  startGesture('sit',{},env.pose)
  const h={win,doc,events,frames,env,p,view:'walk',focused:true}
  doc.hasFocus=()=>h.focused
  doc.querySelector=()=>h.modal
  doc.body={classList:{contains:()=>h.photo}}
  win.requestAnimationFrame=fn=>{frames.set(++seq,fn);return seq}
  win.cancelAnimationFrame=id=>frames.delete(id)
  win.MutationObserver=class{
    constructor(fn){h.observe=fn}
    observe(){}
    disconnect(){h.observe=null}
  }
  const read=()=>scene==='street'?env.read():roofPlace(h.view,{current:{walk:p}})
  const session=bindStill(win,read,active=>events.push(active))
  function step(){
    for(const [id,fn] of [...frames]){frames.delete(id);fn()}
  }
  function key(code,options={}){
    const e=Object.assign(new Event('keydown',{cancelable:true}),{code,...options})
    win.dispatchEvent(e)
    assert.equal(e.defaultPrevented,false)
    return e
  }
  return Object.assign(h,session,{step,key})
}

for(const scene of ['street','roof']){
  test(scene+' touch recovery leaves drag, camera and movement events intact',()=>{
    const h=harness(scene)
    const button=new EventTarget()
    button.isConnected=true
    button.getBoundingClientRect=()=>({top:0,left:0,right:90,bottom:44})
    button.click=h.stop
    const cleanup=reliableTap(button)
    function touch(type,x){
      const e=new Event('touch'+type,{cancelable:true})
      e.changedTouches=[{identifier:1,clientX:x,clientY:12}]
      button.dispatchEvent(e)
      return e.defaultPrevented
    }
    h.start()
    touch('start',20)
    touch('move',50)
    assert.equal(touch('end',20),false)
    assert.deepEqual(h.events,[true])
    touch('start',20)
    assert.equal(touch('end',21),true)
    assert.deepEqual(h.events,[true,false])
    cleanup()
    h.start()
    touch('start',20)
    assert.equal(touch('end',20),false)
    h.doc.closest=()=>null
    h.doc.dispatchEvent(new Event('pointerdown'))
    assert.equal(h.events.at(-1),true)
    h.doc.closest=selector=>selector.includes(scene==='street'?'.sz-touch-zone':'.rg-dpad button')
    const down=new Event('pointerdown',{cancelable:true})
    h.doc.dispatchEvent(down)
    assert.equal(down.defaultPrevented,false)
    assert.equal(h.events.at(-1),false)
    h.dispose()
  })

  test(scene+' enters only on demand and exits without claiming the cursor or keys',()=>{
    const h=harness(scene)
    const lock=h.doc.pointerLockElement={}
    for(const option of ['isComposing','repeat','ctrlKey','altKey','shiftKey','metaKey']){
      h.key('Backslash',{[option]:true})
    }
    h.doc.activeElement={tagName:'TEXTAREA'}
    h.key('Backslash')
    h.doc.activeElement=null
    h.key('KeyP')
    assert.deepEqual(h.events,[])
    assert.equal(h.frames.size,0)
    h.key('Backslash')
    h.step()
    assert.equal(h.start(),false)
    assert.equal(h.frames.size,1)
    const esc=h.key('Escape')
    assert.equal(wasStillEscape(esc),scene==='roof')
    assert.ok(!wasStillEscape(h.key('Escape')))
    assert.equal(h.doc.pointerLockElement,lock)
    assert.equal(h.frames.size,0)
    assert.equal(h.observe,null)
    assert.deepEqual(h.events,[true,false])
    h.start()
    h.key('Backslash')
    h.start()
    h.stop()
    assert.deepEqual(h.events,[true,false,true,false,true,false])
    h.dispose()
  })

  test(scene+' lifecycle loss never re-enters automatically',()=>{
    const h=harness(scene)
    for(const [target,event] of [[h.win,'blur'],[h.win,'pagehide'],[h.win,'popstate'],
      [h.win,'hashchange'],[h.doc,'visibilitychange'],[h.doc,'pointerlockchange']]){
      assert.ok(h.start())
      target.dispatchEvent(new Event(event))
      h.win.dispatchEvent(new Event('focus'))
      h.step()
      assert.equal(h.events.at(-1),false)
    }
    h.start()
    h.dispose()
    h.key('Backslash')
    assert.equal(h.start(),false)
    assert.equal(h.frames.size,0)
    assert.equal(h.observe,null)
  })

  test(scene+' dialogs, walk, camera and scene changes restore HUD',()=>{
    const h=harness(scene)
    h.modal=true
    assert.equal(h.start(),false)
    h.modal=false
    h.start()
    h.observe([{type:'attributes',target:{matches:s=>s.includes('dialog[open]')}}])
    assert.equal(h.events.at(-1),false)
    h.start()
    h.observe([{type:'childList',addedNodes:[{nodeType:1,matches:()=>false,querySelector:()=>true}]}])
    assert.equal(h.events.at(-1),false)
    h.start()
    h.modal=true
    assert.ok(!wasStillEscape(h.key('Escape')))
    h.modal=false
    for(const code of ['KeyW','ArrowRight','KeyP','KeyV','KeyF']){
      assert.ok(h.start())
      h.key(code)
      assert.equal(h.events.at(-1),false)
    }
    h.start()
    h.photo=true
    h.step()
    assert.equal(h.events.at(-1),false)
    h.photo=false
    h.start()
    if(scene==='street')h.env.drive.mode='drive'
    else h.view='city'
    h.step()
    assert.equal(h.events.at(-1),false)
    h.dispose()
  })
}
