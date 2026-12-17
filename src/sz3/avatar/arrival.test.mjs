import test from 'node:test'
import assert from 'node:assert/strict'
import {bindPedestrians,getPedestrians,keepSpeaker,nearestPedestrian,waveBack,avoidPeople} from './crowdMotion.js'
import {createSteering,resetPedestrian} from './crowdSteering.js'
import {freeStep,canTalk} from './crowdGround.js'
import {arrivalFloor,arrivalStyle} from './arrivalScene.js'
import {SPAWN_POINT} from '../streetData.js'
import {roadZ} from '../avenue/axis.js'

import {createNotebook} from '../../npc-lab/contacts.js'
import {createEncounters,forget} from '../../npc-lab/friends/book.js'
import {requestVisit,activeVisit,endVisit,localFriend,greetLocal} from '../../npc-lab/friends/visit.js'

const config={endpoint:'https://example.invalid/v1',model:'fixture',key:'local-test-only'}
const visitor=()=>getPedestrians().find(n=>n.friendId!=null)

function setup(t,options={}){
  const old=Object.getOwnPropertyDescriptor(globalThis,'window')
  const target=new EventTarget()
  globalThis.window=target
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{value:undefined,configurable:true})
  const book=createNotebook('test-arrival')
  const cards=createEncounters(book,()=>0)
  const card=cards.exchange(cards.identify({id:'3',generation:7,look:'studio'})).person
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url)=>{
    calls.push(url)
    return Response.json({choices:[{finish_reason:'stop',message:{content:'愿意'}}]})
  })
  const dispatch=detail=>target.dispatchEvent(new CustomEvent('sz-friend-arriving',{detail}))
  const request=(patch={})=>requestVisit({target,book,id:card.id,config,confirmed:true,...patch})
  async function send(){
    const result=await request()
    assert.equal(result.status,'accepted')
    dispatch(result.detail)
    return result.detail
  }
  const messages=[]
  let time=0
  const scene={position:()=>[0,0],origin:{x:-4,z:-4},ground:()=>.075,yaw:()=>0,style:arrivalStyle,
    paused:()=>false,unavailable:()=>false,now:()=>time,notify:text=>messages.push(text),...options}
  const walkers=[{placed:false,generation:3}]
  const advance=createSteering(2,[],{place(){throw Error('visitor left the checked path')}})
  const state={walkers,active:1,free:()=>true,canTalk:()=>true,advance}
  const unbind=bindPedestrians(state,scene)
  t.after(()=>{
    unbind()
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
    if(old)Object.defineProperty(globalThis,'window',old)
    else delete globalThis.window
  })
  return {messages,scene,walkers,state,advance,unbind,target,
    send,request,book,card,dispatch,calls,
    clock:ms=>{time=ms},
    tick:(frames=1,x=0,z=0,dt=.1,driving=false)=>{
      for(let i=0;i<frames;i++)state.advance(walkers,state.active,dt,x,z,false,driving)
    }}
}

test('A card borrows one existing slot, walks in, waits and participates in ordinary interactions',async t=>{
  const {send,tick,messages,walkers,card}=setup(t)
  await send()
  tick()
  const first=visitor()
  assert.equal(first.friendId,card.id)
  assert.equal(first.look,card.look)
  assert.equal(first.id,'0')
  assert.equal(first.generation,4)
  assert.equal(walkers.length,1)
  assert.ok(Object.isFrozen(first)&&walkers[0].style.female)
  assert.ok(first.z>.4&&first.z<1.08&&!walkers[0].paused)
  assert.equal(keepSpeaker({id:'0',generation:3},0,0),false)
  tick(4)
  assert.ok(first.z>visitor().z)
  tick(20)
  const here=nearestPedestrian(0,0)
  assert.equal(here.friendId,card.id)
  assert.equal(here.status,'waiting')
  assert.equal(here.z,.48)
  assert.ok(walkers[0].paused)
  assert.equal(messages.length,1)
  assert.ok(messages[0].startsWith(card.name+'到了'))
  const pos=[0,1]
  assert.ok(avoidPeople(pos,0,0))
  assert.ok(pos[1]<here.z)
  assert.ok(keepSpeaker(here,0,0))
  tick()
  assert.equal(visitor().status,'talking')
  assert.equal(waveBack(0,0,0,1.6,here),'0')
  tick(5)
  assert.equal(visitor().status,'waving')
  tick(50,3,2)
  assert.equal(visitor().z,here.z)
  assert.equal(visitor().x,here.x)
  assert.equal(messages.length,1)
})

test('Preflight rejects duplicate BYOK requests before walking, while waiting, and until expiry',async t=>{
  const {target,clock,tick,send,unbind,messages,card}=setup(t)
  const ready=(id=card.id)=>target.dispatchEvent(new CustomEvent('sz-friend-check',{detail:{id},cancelable:true}))
  assert.equal(ready(),true)
  assert.equal(visitor(),undefined)
  await send()
  assert.equal(ready(),false)
  assert.equal(ready('1000000'),false)
  tick(24)
  assert.equal(ready(),false)
  assert.equal(messages.length,1)
  clock(1800000)
  assert.equal(ready(),true)
  await send()
  assert.equal(ready(),false)
  unbind()
  assert.equal(ready(),true)
})

test('Forged, copied and replayed events cannot create, replace or extend a visit',async t=>{
  const {dispatch,request,card,tick,clock,messages,state,advance}=setup(t)
  for(const id of [null,undefined,{},[0],-1,0,'0','7',8,999999,'12345678','0000000',' 1','1.0','1e6',card.id]){
    dispatch({...card,id})
  }
  assert.equal(state.advance,advance)
  const {status,detail}=await request()
  assert.equal(status,'accepted')
  assert.ok(Object.isFrozen(detail))
  dispatch({...detail})
  dispatch({...detail,name:'冒名',role:'冒名',look:'cycle'})
  assert.equal(state.advance,advance)
  dispatch(detail)
  tick(25)
  assert.equal(visitor().friendId,card.id)
  assert.equal(visitor().look,card.look)
  clock(1799999)
  dispatch(detail)
  dispatch({id:'1000001'})
  tick()
  assert.equal(visitor().friendId,card.id)
  assert.equal(messages.length,1)
  clock(1800000)
  tick()
  dispatch(detail)
  assert.equal(visitor(),undefined)
  assert.equal(state.advance,advance)
  assert.deepEqual(arrivalStyle(card),arrivalStyle(card))
  assert.equal(arrivalStyle({id:'0',look:null}).look,'summit')
  assert.equal(arrivalStyle({id:'7',look:null}).look,'cycle')
  assert.equal(arrivalStyle({...card,look:null,role:'摄影师'}).look,'pier')
})

test('Actual Futian pavement supports a visit while carriageways and occupied ground do not',async t=>{
  const {x,z}=SPAWN_POINT
  const {state,tick,send,scene,request,calls}=setup(t,{origin:SPAWN_POINT,ground:arrivalFloor})
  for(const dir of [-1,1]){
    scene.position=()=>[x,roadZ(x,dir)]
    assert.equal((await request()).status,'unsuitable')
  }
  assert.equal(calls.length,0)
  scene.position=()=>[x,z]
  for(const dir of [-1,1])assert.equal(arrivalFloor(state,x,roadZ(x,dir)),0)
  assert.ok(arrivalFloor(state,x,z)>0)
  state.free=()=>false
  assert.equal(arrivalFloor(state,x,z),0)
  state.free=freeStep
  state.canTalk=canTalk
  await send()
  for(let i=0;i<25;i++){
    tick(1,x,z)
    const n=visitor()
    assert.ok(n&&Math.hypot(n.x-x,n.z-z)>.4)
    assert.equal(n.y,arrivalFloor(state,n.x,n.z))
  }
})

test('Safe endpoints cannot skip a forbidden strip, a wall, or the protected spawn radius',async t=>{
  const {scene,state,tick,request,calls}=setup(t)
  const reject=async()=>{
    assert.equal((await request()).status,'unsuitable')
    tick()
    assert.equal(visitor(),undefined)
    assert.equal(calls.length,0)
  }
  scene.ground=(_,x,z)=>Math.abs(Math.hypot(x,z)-.7)<.03?0:.075
  await reject()
  scene.ground=(_,x,z)=>Math.abs(x)<.01&&z>=0?.075:0
  scene.origin={x:0,z:1.08}
  await reject()
  scene.origin={x:0,z:0}
  state.canTalk=()=>false
  await reject()
})

test('A new obstruction stops travel. A busy neighbour is never displaced',async t=>{
  const {scene,tick,send,walkers,messages,request,calls}=setup(t)
  await send();tick()
  const start=visitor().z
  scene.ground=(_,x,z)=>z<start?0:.075
  tick(29)
  assert.equal(visitor().z,start)
  tick(2)
  assert.equal(visitor(),undefined)
  assert.match(messages.at(-1),/不适合/)
  Object.assign(walkers[0],{x:0,z:10,placed:true,chat:1,face:0})
  scene.ground=()=>.075
  assert.equal((await request()).status,'unsuitable')
  assert.equal(visitor(),undefined)
  assert.equal(walkers[0].z,10)
  assert.equal(calls.length,1)
})

test('Pause defers placement and freezes travel. Distance and wall clock clean up even while paused',async t=>{
  let paused=true
  const {send,tick,clock}=setup(t,{paused:()=>paused})
  await send();tick()
  assert.equal(visitor(),undefined)
  paused=false
  tick()
  const {x,z}=visitor()
  paused=true
  tick(3,x+12,z)
  assert.equal(visitor().z,z)
  tick(1,x+12.001,z)
  assert.equal(visitor(),undefined)
  paused=false
  await send();tick()
  paused=true
  clock(1800000);tick()
  assert.equal(visitor(),undefined)
})

test('Driving, recycled generations, pagehide and scene disposal release only the owned visitor',async t=>{
  const {send,tick,state,walkers,advance,target,unbind,request}=setup(t)
  await send();tick(1,0,0,.1,true)
  assert.equal(visitor(),undefined)
  await send();tick()
  const old=visitor()
  resetPedestrian(walkers[0])
  walkers[0].chat=1
  tick()
  assert.equal(visitor(),undefined)
  assert.ok(walkers[0].placed)
  assert.equal(keepSpeaker(old,0,0),false)
  walkers[0].placed=false
  await send();tick()
  assert.ok(visitor())
  target.dispatchEvent(new Event('pagehide'))
  assert.equal(visitor(),undefined)
  await send();tick()
  unbind()
  assert.equal(walkers[0].placed,false)
  assert.equal((await request()).status,'unavailable')
  assert.equal(state.advance,advance)
  assert.deepEqual(getPedestrians(),[])
})

test('An occupied waiting spot is released and no friend identity leaks into the next generation',async t=>{
  const {send,tick,state,walkers,advance}=setup(t)
  await send();tick(25)
  const old=visitor()
  state.free=()=>false
  tick(7)
  assert.equal(state.advance,advance)
  assert.equal(visitor(),undefined)
  resetPedestrian(walkers[0])
  assert.equal('friendId' in getPedestrians()[0],false)
  assert.equal(keepSpeaker(old,0,0),false)
})

test('A new scene supersedes the previous listener, even if it unmounts out of order',async t=>{
  const {send,tick,scene,state,advance,unbind,card}=setup(t)
  await send();tick()
  const next={...state,walkers:[{placed:false}],advance}
  const release=bindPedestrians(next,scene)
  t.after(release)
  unbind()
  assert.equal(state.advance,advance)
  assert.equal(state.walkers[0].placed,false)
  await send()
  next.advance(next.walkers,1,.1,0,0)
  assert.equal(visitor().friendId,card.id)
  assert.equal(state.advance,advance)
  release()
  assert.equal(next.advance,advance)
})

test('Ending keeps the card, old handles are harmless and removal retires the new visitor immediately',async t=>{
  const {book,card,send,tick,target,dispatch,request}=setup(t)
  const ended=[]
  target.addEventListener('sz-friend-ended',event=>ended.push(event.detail.id))
  const old=await send()
  tick(30)
  assert.ok(visitor())
  const first=activeVisit(target)
  assert.equal(endVisit({...first},target),false)
  assert.equal(endVisit(first,target),true)
  assert.ok(book.read(card.id).friend)
  assert.equal(visitor(),undefined)
  const next=await send()
  assert.equal(endVisit(first,target),false)
  tick(30)
  assert.ok(visitor())
  forget(book,card.id)
  assert.equal(visitor(),undefined)
  assert.deepEqual(ended,[card.id,card.id])
  assert.equal(activeVisit(target),null)
  dispatch(old);dispatch(next);tick()
  assert.equal(visitor(),undefined)
  assert.equal((await request()).status,'stranger')
})

test('A local named resident can be greeted for free. Directions and taps belong to that person only',async t=>{
  const {book,walkers,state,target,calls,messages,request}=setup(t)
  const resident={id:'32',generation:1,residentId:'8573003',look:'north'}
  const cards=createEncounters(book,()=>.11)
  const {person}=cards.exchange(cards.identify(resident))
  const id=person.id
  assert.equal(id,resident.residentId)
  Object.assign(walkers[0],{...resident,placed:true,x:-4,z:0})
  const pending=[],greet=[]
  target.requestAnimationFrame=fn=>pending.push(fn)
  target.addEventListener('sz-npc-local-friend',e=>greet.push(e.detail))
  assert.equal((await request({id,config:null})).status,'nearby')
  assert.equal((await request({id})).status,'nearby')
  assert.match(localFriend(id,book).hint,/右边约 20 米/)
  assert.ok(greetLocal(id,book))
  pending.shift()()
  assert.match(messages.pop(),/右边约 20 米/)
  walkers[0].x=-1
  state.canTalk=()=>false
  assert.ok(!localFriend(id,book).talk)
  assert.ok(greetLocal(id,book))
  pending.shift()()
  assert.equal(greet.length,0,'no talking through a wall')
  state.canTalk=()=>true
  assert.ok(localFriend(id,book).talk)
  assert.ok(greetLocal(id,book))
  pending.shift()()
  assert.deepEqual(greet,[{id}])
  assert.ok(greetLocal(id,book))
  forget(book,id)
  pending.shift()()
  assert.equal(greet.length,1)
  assert.equal(localFriend(id,book),null)
  assert.equal(calls.length,0)
})

test('A visitor cannot take a reserved resident slot or impersonate a matching old random card',async t=>{
  const {book,walkers,calls,request,card}=setup(t)
  Object.assign(walkers[0],{placed:true,x:0,z:10,residentId:'8573003'})
  assert.equal((await request()).status,'unsuitable')
  walkers[0].residentId=card.id
  assert.equal((await request()).status,'conflict')
  assert.equal(localFriend(card.id,book),null)
  assert.equal(greetLocal(card.id,book),false)
  assert.equal(calls.length,0)
})

test('A resident walking in during approval, handoff or the first frame is never cloned',async t=>{
  const {book,walkers,request,dispatch,state,advance,calls,tick}=setup(t)
  const resident={id:'33',generation:1,residentId:'8573008',look:'metro'}
  const cards=createEncounters(book,()=>.12)
  const id=cards.exchange(cards.identify(resident)).person.id
  assert.equal(id,resident.residentId)
  // A second empty slot would otherwise let the invitation create a clone.
  walkers.push({placed:false})
  state.active=2
  const arrive=()=>Object.assign(walkers[1],{...resident,placed:true,x:1,z:0,chat:1,face:0})
  const pending=request({id})
  arrive()
  assert.equal((await pending).status,'cancelled')
  walkers[1].placed=false
  const approved=await request({id})
  assert.equal(approved.status,'accepted')
  arrive()
  dispatch(approved.detail)
  assert.equal(state.advance,advance)
  walkers[1].placed=false
  const accepted=await request({id})
  dispatch(accepted.detail)
  assert.equal(activeVisit()?.id,id)
  arrive()
  tick()
  assert.equal(activeVisit(),null)
  assert.equal(visitor(),undefined)
  assert.equal(walkers[1].residentId,id)
  assert.equal(calls.length,3)
})
