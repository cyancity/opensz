import test from 'node:test'
import assert from 'node:assert/strict'
import {createStreetPulse} from './streetPulse.js'
import {pose,setup} from './circleFixture.mjs'

test('the street can publish a live pose before the partner models or a steady GPU cadence arrive',async t=>{
  const {c,direct,tick}=setup(t)
  const pulse=createStreetPulse()
  let reads=0
  const walk=()=>{reads++;return pose({x:25+reads*.1})}
  const render=(ms,backup=true,hidden=false)=>{tick(ms);return pulse.sample(c,walk,Date.now(),hidden,backup)}
  assert(!render(0))
  const leave=pulse.enter()
  assert(!render(0))
  const link=await direct()
  assert(!render(400,true,true))
  assert.equal(reads,0)
  assert(render(400))
  assert.equal(link.sent.at(-1).op,'state')
  assert.equal(link.sent.at(-1).value.x,25.1)
  assert(!render(5,false))
  assert(render(80,false))
  assert(!render(100))
  assert(render(300))
  assert.equal(link.sent.at(-1).value.x,25.3)
  leave()
  assert(!render(500))
  assert.equal(reads,3)
  const stale=pulse.enter(),latest=pulse.enter()
  stale()
  assert(render(500))
  latest()
  assert(!render(500))
  pulse.enter()
  c.leave()
  assert(!render(500))
})

test('fallback sampling never bypasses the direct channel pause or static pose deduplication',async t=>{
  const {c,direct,tick}=setup(t)
  const pulse=createStreetPulse(),link=await direct()
  pulse.enter()
  const send=()=>{tick(400);pulse.sample(c,pose,Date.now(),false,true)}
  const count=()=>link.sent.filter(e=>e.op==='state'&&e.value.scene==='street').length
  send();send();send()
  assert.equal(count(),1)
  c.away()
  send();send()
  assert.equal(count(),1)
  c.foreground()
  send()
  assert.equal(count(),2)
})
