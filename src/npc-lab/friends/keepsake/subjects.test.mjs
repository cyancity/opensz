import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {transformSync} from 'rolldown/experimental'
import {PerspectiveCamera} from 'three'
import {bindPedestrians,getPedestrians,keepSpeaker} from '../../../sz3/avatar/crowdMotion.js'
import {resetPedestrian,createSteering} from '../../../sz3/avatar/crowdSteering.js'
import {canTalk as clearSight} from '../../../sz3/avatar/crowdGround.js'
import {streetFloorAt} from '../../../sz3/geo/streetFloor.js'
import {view} from '../../../sz3/guide/camera.js'
import {phoneLens} from '../../../sz3/hand/state.js'
import {set,sz} from '../../../sz3/store.js'
import {createEncounters} from '../book.js'
import {canTalk,matchSpeaker,photoPartner,streetPair,greet,faceLens,releaseSpeaker} from './subjects.js'

const id='1234567'
const person={id:'0',generation:3,x:-91.18,y:.125,z:-195.76,yaw:1.9,look:null,status:'talking'}
const identity=Object.freeze({id,friend:true})

test('合照后按原地交谈优先刚才的朋友，只在短时间内、同代且名片未变时有效',()=>{
  const recent={person,identity,x:10,z:20,at:30}
  const walker={...person,id:'1',x:10,z:20.13}
  const book={current:p=>p===identity}
  const again=(p=[10,20],now=31,other=person,contacts=book)=>photoPartner(recent,p,now,contacts,[walker,other])
  assert.equal(again(),person)
  assert.equal(again([10.05,20.04],3530),person)
  assert.equal(again([10,20],3531),null)
  assert.equal(again([10.15,20]),null)
  assert.equal(again(undefined,29),null)
  assert.equal(again(undefined,200,{...person,generation:4}),null)
  assert.equal(again(undefined,200,person,{current:()=>false}),null)
})

test('走路可以聊天；共享单车仍为 walk 时也挡住开卡和继续聊天',()=>{
  const car={mode:'walk'}
  assert.ok(canTalk({},car,{},{}))
  for(const patch of [{mode:'drive'},{bicycle:true},{photoActive:true}])assert.ok(!canTalk({},{...car,...patch},{},{}))
  for(const patch of [{ride:{}},{camMode:'overlook'},{portrait:true},{job:{}},{task:{until:1}}])
    assert.ok(!canTalk(patch,car,{},{}))
  for(const patch of [{air:true},{stun:.5},{respawn:2}])assert.ok(!canTalk({},car,patch,{}))
  for(const patch of [{slide:.2},{slideJump:.2}])assert.ok(!canTalk({},car,{},patch))
})

test('只匹配当前名片的同一位街坊，不匹配真人房间、路过者、复用槽或倒地者',()=>{
  assert.strictEqual(matchSpeaker(person,identity,[person]),person)
  for(const change of [{id:'1'},{generation:4},{look:'summit'},{status:'recovering'},
    {friendId:'8888888'},{residentId:'7777777'},{yaw:NaN}]){
    assert.equal(matchSpeaker(person,identity,[{...person,...change}]),null)
  }
  assert.equal(matchSpeaker(person,{...identity,friend:false},[person]),null)
  assert.equal(matchSpeaker(person,{...identity,id:'peer-abc'},[person]),null)
  assert.equal(matchSpeaker(person,identity,[{id:'0',name:'游戏好友',state:person,ping:''}]),null)
  const other={...person,friendId:'3333333'}
  assert.equal(matchSpeaker(other,identity,[other]),null)
  const meeting={...person,friendId:id}
  assert.strictEqual(matchSpeaker(meeting,identity,[meeting]),meeting)
})

test('真实行人系统停步回挥、转向镜头；不传送，不改变别人，旧会话无法清除新交谈',t=>{
  const n={...person,lat:0,s:1,speed:.25}
  resetPedestrian(n,0,520)
  const walkers=[n]
  const off=bindPedestrians({active:1,walkers})
  t.after(off)
  const current={person:getPedestrians()[0],identity}
  const sz={pos:[-91.55,-195.76],stepFloor:.125}
  const state={appearance:{height:166}}
  const encounters={current:p=>p===identity}
  const pair=()=>streetPair(current,encounters,sz,state)
  assert.ok(greet(pair()))
  assert.equal(n.answer,2.68)
  const camera={x:-91.35,z:-194.81}
  const advance=createSteering(1,[],{})
  for(let i=0;i<9;i++){
    assert.ok(faceLens(pair(),camera))
    advance(walkers,1,.1,...sz.pos)
  }
  assert.ok(n.wave>.95)
  assert.ok(n.paused)
  assert.ok(Math.abs(n.yaw-Math.atan2(camera.x-n.x,camera.z-n.z))<.015)
  assert.deepEqual([n.x,n.z,sz.pos],[person.x,person.z,[-91.55,-195.76]])
  assert.ok(greet(pair()))
  assert.ok(n.answer<2)
  assert.equal(streetPair(current,{current:()=>false},sz,state),null)
  releaseSpeaker(current.person)
  assert.equal(n.chat,0)
  n.generation++
  n.chat=.6
  assert.equal(pair(),null)
  releaseSpeaker(current.person)
  assert.equal(n.chat,.6)
})

test('交谈、扫码交友、合影挪步转镜头和保存时街坊站住，退出或走远后沿原路继续走',async t=>{
  const hooks=registerHooks({load(url,context,next){
    if(url.endsWith('.css'))return {format:'module',shortCircuit:true,source:''}
    if(!url.endsWith('.jsx'))return next(url,context)
    const source=transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code
    return {format:'module',shortCircuit:true,source}
  }})
  t.after(()=>hooks.deregister())
  const {beginPortrait}=await import('./runtime.jsx')
  t.mock.timers.enable({apis:['setInterval','setTimeout']})
  globalThis.window=new EventTarget()
  globalThis.document=new EventTarget()
  const camera=view.camera=new PerspectiveCamera(48,16/9,.01,2000)
  const scene={...sz},lens={...phoneLens}
  t.after(()=>{
    phoneLens.guest?.cancel()
    Object.assign(phoneLens,lens)
    Object.assign(sz,scene)
    view.camera=null
    set({panel:null})
    delete globalThis.window
    delete globalThis.document
  })
  const n={...person,sw:0,s:1,lat:0,speed:.25,dir:1,yaw:0,y:streetFloorAt(person.x,person.z)}
  resetPedestrian(n,0,520)
  const walkers=[n]
  t.after(bindPedestrians({active:1,walkers,canTalk:clearSight}))
  const advance=createSteering(1,[{len:10}],{place(p){
    p.x=person.x+p.lat;p.z=person.z+p.s-1;p.y=n.y;p.yaw=0
    return true
  }})
  const encounters=createEncounters()
  const speaker=getPedestrians()[0]
  const current={person:speaker,identity:encounters.identify(speaker)}
  function step(held){
    const {x,z}=n
    t.mock.timers.tick(50)
    advance(walkers,1,.05,...sz.pos)
    assert.ok(Math.hypot(x-n.x,z-n.z)<.02,'恢复行走不能瞬移')
    if(held){
      assert.ok(n.paused)
      assert.ok(Math.hypot(n.x-speaker.x,n.z-speaker.z)<.05)
    }
  }
  function stand(distance,anchor=n){
    sz.pos=[anchor.x-distance,anchor.z]
    sz.stepFloor=streetFloorAt(...sz.pos)
  }
  stand(.37)
  for(let i=0;i<40;i++){
    if(i%4===0)assert.ok(keepSpeaker(speaker,...sz.pos))
    step(true)
  }
  current.identity=(await encounters.confirm(current.identity,()=>keepSpeaker(speaker,...sz.pos))).person
  assert.ok(current.identity.friend)
  function invite(){
    let handed=false
    assert.equal(beginPortrait(current,encounters,()=>{handed=true}),'')
    assert.ok(handed&&n.chat)
    Object.assign(phoneLens,{active:true,selfie:true})
    return phoneLens.guest
  }
  const guest=invite(),model={visible:true,rotation:{}}
  const session=guest.frame().props.session
  const key=new Event('keydown')
  window.dispatchEvent(Object.assign(key,{code:'KeyA'}))
  for(let i=0;i<120;i++){
    stand(.37+1.12*Math.min(i/80,1),speaker)
    phoneLens.yaw=.3*Math.sin(i/15)
    assert.ok(guest.aim(camera,{ax:sz.pos[0],az:sz.pos[1],base:sz.stepFloor,lens:phoneLens,model}))
    step(true)
    assert.equal(phoneLens.guest,guest)
  }
  const image='data:image/jpeg;base64,'+Buffer.from([255,216,255,...Array(150).fill(0),255,217]).toString('base64')
  assert.ok(guest.finish(guest.shutter(),image),session.read().line)
  phoneLens.active=false
  assert.ok(session.verify(image,{complete:true,isConnected:true,naturalWidth:640,naturalHeight:360,getAttribute:()=>image}))
  assert.ok(await session.save(image))
  window.dispatchEvent(new Event('blur'))
  for(let i=0;i<60;i++)step(true)
  set({panel:null})
  guest.cancel()
  for(let i=0;i<40;i++)step(false)
  assert.ok(!n.paused&&n.z>speaker.z+.3)
  stand(.37)
  assert.ok(keepSpeaker(speaker,...sz.pos))
  invite()
  stand(1.61)
  const before=n.z
  for(let i=0;i<80;i++)step(false)
  assert.equal(phoneLens.guest,undefined)
  assert.ok(!n.paused&&n.z>before+.2)
})
