import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoomClient } from './roomClient.js'

const me = { id: 1, name: 3, online: true, state: null }
const peer = { ...me, id: 2, name: 6 }
const roster = { op: 'roster', host: 1, people: [me, peer] }
const welcome = {
  op: 'welcome', host: 1, id: 1, people: [me], ticket: 'T'.repeat(32), invite: 'I'.repeat(32),
}
const pending = (id = 2) => ({ op: 'pending', id, name: 6 })

function setup(t) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const jobs = new Map(), events = [], writes = []
  const clock = {
    now: () => Date.now(),
    setTimeout(fn, ms) {
      const handle = setTimeout(() => { jobs.delete(handle); fn() }, ms)
      jobs.set(handle, fn)
      return handle
    },
    clearTimeout(handle) { jobs.delete(handle); clearTimeout(handle) },
  }
  let socket
  class Socket {
    readyState = 1
    bufferedAmount = 0
    constructor() { socket = this }
    send(raw) { writes.push(JSON.parse(raw)) }
    emit(m) { this.onmessage({ data: JSON.stringify(m) }) }
    close() { this.readyState = 3 }
  }
  const client = createRoomClient({ clock, WebSocketImpl: Socket, onEvent: e => events.push(e) })
  const open = (resume = false) => {
    if (!resume) assert.ok(client.create(me.name))
    socket.onopen()
    socket.emit(resume ? { ...welcome, ticket: 'R'.repeat(32) } : welcome)
    return socket
  }
  t.after(() => { client.destroy(); assert.equal(jobs.size, 0) })
  const decide = (op, id = 2) => client.send({ op, id })
  const cancelled = () => events.filter(e => e.op === 'cancelled').map(e => e.id)
  return { client, clock, jobs, events, writes, open, socket: open(), decide, cancelled }
}

test('each request expires once at 30s without server traffic or renewal by duplicate packets', t => {
  const { socket, events, decide, jobs, cancelled, writes } = setup(t)
  socket.emit(pending())
  assert.deepEqual(events.at(-1), { ...pending(), expiresAt: 31000 })
  t.mock.timers.tick(20000)
  socket.emit(pending())
  socket.emit(pending(3))
  assert.equal(jobs.size, 2)
  t.mock.timers.tick(9999)
  assert.deepEqual(cancelled(), [])
  t.mock.timers.tick(1)
  assert.deepEqual(cancelled(), [2])
  socket.emit(pending())
  socket.emit({ op: 'cancelled', id: 2 })
  assert.equal(decide('allow'), false)
  assert.equal(decide('deny'), false)
  assert.ok(decide('deny', 3))
  assert.deepEqual(writes.slice(1), [{ op: 'deny', id: 3 }])
  assert.deepEqual(cancelled(), [2, 3])
  assert.equal(jobs.size, 0)
})

test('sleep with timers and monotonic time frozen blocks both decisions and foreground drains the rest', t => {
  const { socket, client, clock, jobs, decide, cancelled, writes } = setup(t)
  clock.now = () => 1000
  for (let id = 2; id <= 8; id++) socket.emit(pending(id))
  t.mock.timers.setTime(31000)
  assert.equal(decide('allow'), false)
  assert.equal(decide('deny', 3), false)
  assert.deepEqual(cancelled(), [2, 3])
  socket.emit(pending(9))
  assert.deepEqual(cancelled(), [2, 3, 4, 5, 6, 7, 8])
  assert.equal(jobs.size, 1)
  t.mock.timers.setTime(152000)
  client.expirePending()
  client.expirePending()
  assert.equal(decide('allow', 9), false)
  assert.equal(cancelled().at(-1), 9)
  assert.equal(writes.length, 1)
  assert.equal(jobs.size, 0)
})

test('backpressure permits a manual retry only within the original monotonic window', t => {
  const { socket, clock, decide, writes, jobs } = setup(t)
  socket.emit(pending())
  socket.emit(pending(3))
  socket.bufferedAmount = 65536
  assert.equal(decide('allow'), false)
  assert.equal(decide('deny', 3), false)
  socket.bufferedAmount = 0
  clock.now = () => 30999
  assert.ok(decide('allow'))
  clock.now = () => 31000
  assert.equal(decide('deny', 3), false)
  t.mock.timers.tick(30000)
  assert.deepEqual(writes.slice(1), [{ op: 'allow', id: 2 }])
  assert.equal(jobs.size, 0)
})

test('success consumes both actions, checks the approved name and accepts roster without a cancellation', t => {
  const { client, socket, decide, events, writes, cancelled, jobs } = setup(t)
  for (const [id, op] of [[2, 'allow'], [3, 'deny']]) {
    socket.emit(pending(id))
    assert.ok(decide(op, id))
    socket.emit(pending(id))
    assert.equal(decide('allow', id), false)
    assert.equal(decide('deny', id), false)
  }
  assert.deepEqual(writes.slice(1), [{ op: 'allow', id: 2 }, { op: 'deny', id: 3 }])
  socket.emit({ ...roster, people: [me, { ...peer, name: 7 }] })
  assert.equal(client.send({ op: 'kick', id: 2 }), false)
  socket.emit(roster)
  assert.deepEqual(events.at(-1), roster)
  assert.ok(client.send({ op: 'kick', id: 2 }))
  assert.equal(jobs.size, 0)
  socket.emit({ op: 'cancelled', id: 2 })
  t.mock.timers.tick(31000)
  assert.deepEqual(cancelled(), [2, 3])
})

test('a late valid roster can still add an approved member after local expiry', t => {
  const { client, socket, decide, jobs, cancelled } = setup(t)
  socket.emit(pending())
  assert.ok(decide('allow'))
  t.mock.timers.tick(30000)
  assert.equal(jobs.size, 0)
  socket.emit(roster)
  assert.ok(client.send({ op: 'kick', id: 2 }))
  assert.deepEqual(cancelled(), [2])
})

test('cancellation, host transfer and resume retire old actions and callbacks in the same room', t => {
  const { socket, open, decide, jobs, cancelled } = setup(t)
  socket.emit(pending(3))
  socket.emit({ op: 'cancelled', id: 3 })
  assert.equal(jobs.size, 0)
  socket.emit(pending(4))
  const [late] = jobs.values()
  socket.emit({ ...roster, host: 2 })
  assert.equal(jobs.size, 0)
  socket.emit(roster)
  socket.emit(pending(5))
  const oldMessage = socket.onmessage
  socket.onclose({ code: 1006 })
  t.mock.timers.tick(250)
  const resumed = open(true)
  oldMessage({ data: JSON.stringify(pending(6)) })
  late()
  for (const id of [3, 4, 5]) resumed.emit(pending(id))
  for (const id of [3, 4, 5, 6]) assert.equal(decide('allow', id), false)
  assert.equal(jobs.size, 0)
  assert.deepEqual(cancelled(), [3])
  resumed.emit(pending(6))
  assert.ok(decide('deny', 6))
})

test('room switch permits reused IDs while stale frames and timers cannot cancel the new request', t => {
  const { client, socket, open, jobs, events, writes, cancelled } = setup(t)
  socket.emit(pending())
  const first = events.at(-1)
  const [late] = jobs.values()
  const oldMessage = socket.onmessage
  client.leave()
  assert.equal(jobs.size, 0)
  const next = open()
  next.emit(pending())
  const current = events.at(-1)
  assert.deepEqual(first, current)
  late()
  oldMessage({ data: JSON.stringify({ op: 'cancelled', id: 2 }) })
  assert.deepEqual(cancelled(), [])
  assert.equal(client.send({ op: 'allow', id: 2 }, first), false)
  assert.equal(client.send({ op: 'deny', id: 2 }, undefined), false)
  assert.ok(client.send({ op: 'allow', id: 2 }, current))
  assert.deepEqual(writes.slice(3), [{ op: 'allow', id: 2 }])
  client.destroy()
  assert.equal(jobs.size, 0)
})

test('close clears outstanding requests even if an error later reopens controls', t => {
  const { client, socket, decide, jobs, cancelled } = setup(t)
  socket.emit(pending())
  socket.emit(pending(3))
  assert.ok(decide('allow'))
  assert.ok(client.send({ op: 'close' }))
  assert.equal(jobs.size, 0)
  assert.deepEqual(cancelled(), [2, 3])
  socket.emit({ op: 'error', code: 'limit' })
  assert.equal(decide('deny', 3), false)
  socket.emit(pending(4))
  assert.ok(decide('deny', 4))
})
