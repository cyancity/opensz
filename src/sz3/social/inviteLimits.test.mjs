import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,invite,fresh} from './circleFixture.mjs'

test('host cannot approve stale requests or re-share a link after returning from sleep',t=>{
  const {c,host,tick}=setup(t)
  const socket=host()
  assert.ok(c.canShare(invite))
  socket.emit({op:'pending',id:3,name:6})
  assert.equal(c.read().pending.length,1)
  const sent=socket.sent.length
  c.away()
  assert.equal(c.canShare(invite),false)
  tick(121000)
  c.foreground()
  assert.equal(c.read().invite,'')
  assert.equal(c.read().expiry,0)
  assert.equal(c.canShare(invite),false)
  assert.deepEqual(c.read().pending,[])
  assert.equal(c.command('allow',{id:3}),false)
  assert.equal(c.command('deny',{id:3}),false)
  assert.equal(socket.sent.slice(sent).some(p=>['allow','deny'].includes(p.op)),false)
  assert.ok(c.command('refresh'))
  socket.emit({op:'invite',invite:fresh})
  assert.ok(c.canShare(fresh))
  assert.equal(c.canShare(invite),false)
  c.leave()
  assert.equal(c.canShare(fresh),false)
})

test('a delayed button cannot authorize a new request even with an identical name and seat',t=>{
  const {c,host}=setup(t)
  const event={op:'pending',id:3,name:6}
  host().emit(event)
  const old=c.read().pending[0]
  c.leave()
  const room=host()
  room.emit(event)
  const current=c.read().pending[0]
  assert.notEqual(current,old)
  const sent=room.sent.length
  assert.equal(c.command('allow',old),false)
  assert.equal(c.command('deny',{...current}),false)
  c.away()
  assert.equal(c.command('allow',current),false)
  c.foreground()
  assert.equal(c.command('allow',current),true)
  assert.deepEqual(room.sent.slice(sent).filter(m=>['allow','deny'].includes(m.op)),[{op:'allow',id:3}])
  assert.equal(c.command('allow',current),false)
})

test('sharing revalidates the exact current code even before the next timer tick',t=>{
  const {c,host}=setup(t)
  const socket=host()
  const expiry=c.read().expiry
  socket.emit({op:'invite',invite:fresh})
  assert.equal(c.canShare(invite),false)
  assert.ok(c.canShare(fresh))
  t.mock.timers.setTime(expiry)
  assert.equal(c.canShare(fresh),false)
  assert.equal(c.read().invite,'')
})
