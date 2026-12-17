import test from 'node:test'
import assert from 'node:assert/strict'
import {startActivity, offer, advance, saveActivity} from './progress.js'
import work from './futian.json' with {type:'json'}

const options = {consent:true, epoch:7}
const start = (input=work, extra={}) => startActivity(input,{...options,...extra})
const person = {id:'0',generation:2,distance:1.4,front:0.8,free:true,clear:true,upright:true,together:true}
const frame = (cursor, extra={}) => ({epoch:7,cursor,metres:1,permitted:true,reachable:true,
  walkFree:true,ms:100,...extra})
const press = (cursor, template, seq=cursor, extra={}) => frame(cursor,{person,
  press:{epoch:7,cursor,template,seq,person,...extra}})
const gesture = (cursor, id, seq=cursor) => frame(cursor,{receipt:{
  epoch:7,cursor,seq,template:'gesture',gesture:id,status:'performed',manual:true,photo:false}})
const snap = frame(3,{receipt:{epoch:7,cursor:3,seq:3,template:'photo',status:'captured'}})
const checkIn = press(0,'checkIn')
const wave = gesture(1,'wave')
const buddy = press(2,'companion')
const afterCheck = advance(start(),checkIn).state
const afterWave = advance(afterCheck,wave).state
const afterBuddy = advance(afterWave,buddy).state

test('only explicitly approved immutable trials and selected missions', () => {
  for (const opt of [{},{epoch:7},{consent:true},{...options,mission:1},{...options,mission:-1},
    {...options,epoch:-1},{...options,epoch:'1'},{...options,consent:1}])
    assert.throws(()=>startActivity(work,opt),TypeError)
  const s = start()
  assert.ok(Object.isFrozen(s))
  assert.throws(()=>advance({...s,cursor:3},snap),TypeError)
  assert.throws(()=>saveActivity({...s,phase:'done'}),TypeError)
})

test('both paths require four separate events, finish exactly once', () => {
  for (const branch of [buddy,gesture(2,'heart')]) {
    let s = start()
    for (const f of [checkIn,wave,branch,snap]) {
      assert.equal(advance(s,frame(s.cursor)).state,s)
      const out = advance(s,f)
      assert.equal(out.command,'advance')
      assert.equal(out.state.cursor,s.cursor+1)
      s = out.state
      assert.equal(advance(s,f).state,s)
    }
    assert.equal(s.point,null)
    assert.equal(s.phase,'done')
    assert.equal(advance(s,frame(4)).command,null)
    assert.equal(start(work,{save:saveActivity(s),epoch:8}).phase,'done')
  }
})

test('shared interaction priority, discovery distance, permission, stale and repeated presses', () => {
  const s = start()
  assert.equal(offer(s,{...checkIn,atStep:true,near:true}),'task')
  assert.equal(offer(s,{...checkIn,near:true}),'place')
  assert.equal(offer(s,{...checkIn,metres:2.799}),'checkIn')
  assert.equal(offer(afterCheck,wave),'none')
  for (const delta of [{atStep:true},{near:true},{blocked:true},{walkFree:false},{permitted:1},
    {reachable:false},{metres:8},{metres:2.8},{metres:NaN},{metres:-1},{metres:'1'}]) {
    const out = advance(s,{...checkIn,...delta})
    assert.equal(out.state.cursor,0)
    assert.equal(advance(out.state,checkIn).command,null)
    assert.equal(advance(out.state,press(0,'checkIn',1)).command,'advance')
  }
  for (const delta of [{cursor:1},{epoch:6},{seq:0.2},{seq:-1},{template:'photo'},{repeat:true}])
    assert.equal(advance(s,press(0,'checkIn',0,delta)).command,null)
})

test('no early credit, auto idle, photo pose, wrong gesture, failed shutter or selected-only event', () => {
  assert.equal(advance(start(),snap).state.cursor,0)
  assert.equal(advance(afterCheck,press(1,'gesture',1,{gesture:'wave'})).command,null)
  for (const delta of [{manual:false},{photo:true},{gesture:'heart'},{status:'selected'},
    {status:'failed'},{cursor:2},{epoch:6},{seq:0}]) {
    assert.equal(advance(afterCheck,{...wave,receipt:{...wave.receipt,...delta}}).command,null)
  }
  assert.equal(advance(afterWave,gesture(2,'wave')).command,null)
  assert.equal(advance(afterBuddy,gesture(3,'selfie')).command,null)
  for (const status of ['opened','failed','selected',undefined])
    assert.equal(advance(afterBuddy,{...snap,receipt:{...snap.receipt,status}}).command,null)
  for (const [s,f] of [[afterCheck,wave],[afterWave,gesture(2,'heart')],[afterBuddy,snap]]) {
    for (const delta of [{metres:2.8},{permitted:false},{blocked:true},{reachable:false},{press:{}}])
      assert.equal(advance(s,{...f,...delta}).command,null)
  }
})

test('unbound auto arrival is local to selected route and one cursor per frame', () => {
  const steps = Array(3).fill(work.missions[0].steps[0])
  const input = {...work,missions:[...work.missions,{title:'重复点',steps}],activities:[
    work.activities[0],{mission:1,step:2,template:'photo'}]}
  let s = start(input,{mission:1})
  assert.equal(advance(s,frame(0,{metres:2.8})).state,s)
  s = advance(s,frame(0)).state
  assert.equal(s.cursor,1)
  assert.equal(advance(s,frame(0)).state,s)
  s = advance(s,frame(1)).state
  assert.equal(s.cursor,2)
  assert.equal(s.binding.template,'photo')
  assert.equal(advance(s,frame(2)).state,s)
  assert.throws(()=>start(input,{save:saveActivity(s)}),TypeError)
})

test('companion is present, in the same generation, close, upright, facing and visible', () => {
  for (const distance of [0.8,2])
    assert.equal(offer(afterWave,{...buddy,person:{...person,distance,front:0.5}}),'companion')
  for (const delta of [{distance:0.79},{distance:2.01},{distance:NaN},{front:0.49},{front:1.1},
    {upright:false},{clear:false},{together:false},{id:'1'},{generation:3}])
    assert.equal(advance(afterWave,{...buddy,person:{...person,...delta}}).command,null)
  assert.equal(advance(afterWave,{...buddy,person:null}).command,null)
})

const pairWork = {...work,activities:[{mission:0,step:0,template:'wavePair'}]}
const pair = start(pairWork)
const begin = press(0,'wavePair',1)
const playing = advance(pair,begin).state
const ack = {epoch:7,cursor:0,seq:1,status:'bothEnded'}
const end = frame(0,{ms:2780,ack,lease:1,person:{...person,free:false}})

test('wavePair needs a locked partner and two natural endings, not elapsed time', () => {
  assert.equal(offer(pair,begin),'wavePair')
  assert.equal(offer(pair,{...begin,person:{...person,free:false}}),'none')
  assert.equal(advance(pair,begin).command,'startPair')
  assert.equal(playing.phase,'playing')
  assert.equal(advance(playing,{...end,cursor:1}).state,playing)
  for (const stale of [undefined,{...ack,seq:2},{...ack,cursor:1},{...ack,epoch:8}])
    assert.equal(advance(playing,{...end,ack:stale}).state.phase,'playing')
  const out = advance(playing,end)
  assert.equal(out.command,'releaseAndAdvance')
  assert.equal(out.state.cursor,1)
  assert.equal(advance(out.state,end).command,null)
})

test('wavePair releases on interruption, retries need a fresh press, stop is terminal', () => {
  for (const delta of [{ms:2779},{ms:3601},{lease:2},{blocked:true},{reachable:false},{permitted:false},
    {near:true},{metres:2.8},{person:null},{person:{...person,generation:3}},{ack:{...ack,status:'failed'}}]) {
    const out = advance(playing,{...end,...delta})
    assert.equal(out.command,'release')
    assert.equal(out.state.cursor,0)
    assert.equal(advance(out.state,begin).command,null)
    assert.equal(advance(out.state,press(0,'wavePair',2)).command,'startPair')
  }
  const later = advance(playing,{...end,ms:3000,ack:null}).state
  assert.equal(advance(later,end).command,'release')
  const stop = advance(playing,{epoch:7,stop:true})
  assert.equal(stop.command,'release')
  assert.equal(stop.state.phase,'disposed')
  assert.equal(advance(stop.state,end).command,null)
  assert.equal(advance(stop.state,{epoch:7,stop:true}).command,null)
})

test('round trip restores only prefix, no leases, authorization or identity from previous trial', () => {
  const save = JSON.parse(JSON.stringify(saveActivity(playing)))
  assert.deepEqual(save,{version:2,work:pairWork,mission:0,completed:[]})
  const fresh = start(pairWork,{save,epoch:8})
  assert.equal(fresh.phase,'ready')
  assert.equal(advance(fresh,begin).state,fresh)
  assert.equal(advance(fresh,end).state,fresh)
  assert.throws(()=>startActivity(pairWork,{save,epoch:8}),TypeError)
  const legacy = {version:1,work,mission:0,steps:[true,true,false,false]}
  assert.equal(start(work,{save:legacy}).cursor,2)
  assert.equal(start(work,{save:saveActivity(afterBuddy)}).cursor,3)
})
