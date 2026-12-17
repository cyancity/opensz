import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera} from 'three'
import {bindPedestrians,nearestPedestrian,getPedestrians,keepSpeaker,waveBack} from './crowdMotion.js'
import {resetPedestrian} from './crowdSteering.js'
import {directions,streetLine,isTap,pointedPerson} from './streetTalk.js'

test('A tap has bounded duration and displacement and ignores a different pointer',()=>{
  const point={id:5,time:500,x:210,y:188}
  const end={pointerId:5,timeStamp:870,clientX:213,clientY:192}
  assert.equal(isTap(point,end),true)
  for(const changed of [{timeStamp:1060},{clientX:216},{pointerId:9}]){
    assert.equal(isTap(point,{...end,...changed}),false)
  }
  assert.equal(isTap(null,end),false)
})
test('NPC pointing rejects a blocked view, misses, distant or recovering pedestrians and behind-camera clicks',()=>{
  const view=new PerspectiveCamera(58,2,.015,500)
  view.position.set(0,.26,1)
  view.updateMatrixWorld(true)
  const rect={width:800,height:400,top:17,left:12}
  const far={x:0,y:.08,z:-1.14,height:.36}
  const close={...far,z:-.48}
  const pick=(who,clear=()=>true,x=412,y=217)=>pointedPerson(who,[0,0],view,rect,x,y,clear)
  assert.equal(pick([far,close]),close)
  assert.equal(pick([close,far]),close)
  assert.equal(pick([close,far],v=>v===far),far)
  assert.equal(pick([close],()=>false),null)
  assert.equal(pick([close],()=>true,463,217),null)
  assert.equal(pick([close],()=>true,412,295),null)
  assert.equal(pick([{...close,status:'recovering'},{...far,z:-2},{...close,z:1.4}]),null)
})
test('The selected speaker replies even behind the player. A replacement never inherits the conversation',t=>{
  const a={x:0,z:.18,yaw:0,lat:0},b={x:0,z:-.86,yaw:0,lat:0}
  resetPedestrian(a);resetPedestrian(b)
  let clear=true
  const state={active:2,walkers:[a,b],canTalk:()=>clear}
  t.after(bindPedestrians(state))
  const person=getPedestrians()[1]
  assert.equal(keepSpeaker(person,0,0),true)
  assert.equal(waveBack(0,0,0,1.6,person),'1')
  assert.ok(b.answer>0&&!a.answer)
  assert.equal(keepSpeaker(person,0,1),false)
  clear=false
  assert.equal(keepSpeaker(person,0,0),false)
  assert.equal(nearestPedestrian(0,0),null)
  clear=true
  resetPedestrian(b)
  assert.equal(keepSpeaker(person,0,0),false)
  assert.equal(waveBack(0,0,0,1.6,person),null)
  assert.equal(b.chat,0)
})
test('Directions use world north, scene units and honest straight-line distances. Offline replies rotate',()=>{
  const describe=(x,z)=>directions([0,0],{pos:[x,z],label:'福田站'})
  assert.match(describe(0,-30),/北边，直线约 150 米/)
  assert.match(describe(200,200),/东南边，直线约 1.4 公里/)
  assert.match(describe(-3,0),/西边/)
  assert.match(describe(.5,.5),/福田站附近/)
  const who={id:'1',look:'summit'}
  assert.notEqual(streetLine(who,0),streetLine(who,1))
  assert.equal(streetLine(who,0),streetLine({...who},0))
})
