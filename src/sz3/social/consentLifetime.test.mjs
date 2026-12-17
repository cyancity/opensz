// Each final assertion describes the expected behaviour after a fix.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setup, pose, fresh, welcome, roster } from './circleFixture.mjs'
import { makePermit } from '../../cars/memento/permit.js'
import { rooftopSignal } from './roomRules.js'

test('街面 · 两次检查间走出合影范围再返回，旧同意应失效', async t => {
  const { c, direct } = setup(t)
  const pc = await direct()
  c.publish(pose({ x: 0 }))
  const move = x => pc.data('state', pose({ x }))
  move(2.3)
  assert.ok(c.portrait.ask())
  const [, id, born] = pc.sent.at(-1).value
  pc.data('portrait', [2, id, born, born + 24000])
  const shot = c.read().portrait
  assert.ok(c.portrait.allowed(shot))

  // Advance the mock clock without inserting extra circle.expire() calls.
  t.mock.timers.tick(100)
  move(2.6)
  assert.equal(c.portrait.nearby(), false)
  t.mock.timers.tick(100)
  move(2.3)
  assert.equal(c.portrait.nearby(), true)
  t.mock.timers.tick(200)
  c.expire()
  assert.equal(c.portrait.expose(shot), false)
})

test('天台 · 断线撤销合影后，房间恢复首帧不得重发旧同意', t => {
  const { c, host, sockets, tick } = setup(t)
  const socket = host()
  const permit = makePermit(() => Date.now())
  const here = pose({ scene: 'roof', x: 0, z: 0, gesture: 0 })
  const observe = () => permit.observe(c.read(), c.frames('roof'), here)
  function receive(gesture) {
    socket.emit({ op: 'state', id: 2, state: { ...here, x: 2, gesture } })
    observe()
  }
  receive(0)
  tick(150)
  receive(18)
  assert.equal(permit.getState().phase, 'incoming')
  assert.ok(permit.allow(permit.getState().ticket))
  c.publish(permit.outgoing(here))
  assert.equal(socket.sent.at(-1).state.gesture, 23)

  socket.drop()
  observe()
  assert.equal(permit.getState().phase, 'idle')
  tick(1000) // Longer than the 900 ms roof signal lease.
  const next = sockets.at(-1)
  next.open()
  next.emit({ ...welcome, ticket: fresh, people: roster.people })
  assert.equal(c.read().stage, 'live')
  assert.equal(next.sent.some(m => m.op === 'state' && rooftopSignal(m.state)), false)
})

test('房间 · 最后一位访客撤回申请，待确认提示应同时消失', t => {
  const { c, host, tick } = setup(t)
  const socket = host()
  socket.emit({ op: 'pending', id: 3, name: 5 })
  const [request] = c.read().pending
  const note = c.read().note
  assert.ok(request && note)
  tick(500)
  socket.emit({ op: 'cancelled', id: 3 })
  assert.equal(c.read().pending.length, 0)
  assert.equal(c.command('allow', request), false)
  assert.equal(c.read().note === note, false)
})
test('本机在一次发包间隔内走远再回头，不沿用旧快门',async t=>{
  const {c,direct}=setup(t)
  const pc=await direct()
  c.publish(pose({x:0}))
  pc.data('state',pose({x:2}))
  assert.ok(c.portrait.ask())
  const [,id,born]=pc.sent.at(-1).value
  pc.data('portrait',[2,id,born,born+24000])
  const consent=c.read().portrait
  assert.ok(c.portrait.allowed(consent))
  t.mock.timers.tick(11)
  c.publish(pose({x:-1}))
  c.publish(pose({x:0}))
  assert.equal(c.read().portrait,null)
  assert.equal(c.portrait.expose(consent),false)
})

test('一个请求撤销时保留其他请求，清空队列后消去原提醒',t=>{
  const {c,host}=setup(t)
  const socket=host()
  socket.emit({op:'pending',id:3,name:5})
  socket.emit({op:'pending',id:4,name:6})
  const note=c.read().note
  assert.ok(note)
  socket.emit({op:'cancelled',id:3})
  assert.equal(c.read().pending.length,1)
  assert.equal(c.read().note,note)
  socket.emit({op:'cancelled',id:4})
  assert.equal(c.read().pending.length,0)
  assert.equal(c.read().note,'')
})
