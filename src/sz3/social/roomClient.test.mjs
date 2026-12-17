import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoomClient } from './roomClient.js'

const url = 'ws://127.0.0.1:51307/room'
const invite = 'I_'.repeat(16)
const ticket = 'T-'.repeat(16)
const fresh = 'B'.repeat(32)
const me = { id: 1, name: 3, online: true, state: null }
const peer = { ...me, id: 2, name: 6 }
const roster = { op: 'roster', host: 1, people: [me, peer] }
const welcome = { op: 'welcome', id: 1, host: 1, people: [me], ticket, invite }
const guest = { ...roster, op: 'welcome', id: 2, ticket }
const pose = {
  scene: 'street', x: 1, y: 0, z: 1, yaw: 0, pitch: 0, look: 1,
  height: 180, pose: 0, car: 0, gesture: 0, left: 0, right: 0,
}

function fakeClock() {
  let time = 0
  const tasks = new Map()
  return {
    now: () => time,
    setTimeout(fn, ms) { tasks.set(fn, time + ms); return fn },
    clearTimeout(fn) { tasks.delete(fn) },
    count: () => tasks.size,
    tick(ms) {
      const end = time + ms
      let ran = 0
      while (tasks.size) {
        const [fn, due] = [...tasks].sort((a, b) => a[1] - b[1])[0]
        if (due > end) break
        time = due
        tasks.delete(fn)
        ran++
        fn()
      }
      time = end
      return ran
    },
    sleep(ms) { time += ms },
  }
}

function setup(endpoint = url, Impl) {
  const clock = fakeClock()
  const events = [], sockets = []
  class Socket {
    readyState = 0
    bufferedAmount = 0
    sent = []
    constructor(...args) {
      this.args = args
      sockets.push(this)
    }
    send(raw) {
      assert.equal(this.readyState, 1)
      this.sent.push(JSON.parse(raw))
    }
    open() { this.readyState = 1; this.onopen?.() }
    emit(m) { this.onmessage?.({ data: JSON.stringify(m) }) }
    drop(code = 1006) { this.readyState = 3; this.onclose?.({ code }) }
    close() { this.drop(1000) }
  }
  const client = createRoomClient({
    url: endpoint, clock, WebSocketImpl: Impl ?? Socket, onEvent: event => events.push(event),
  })
  function host() {
    assert.equal(client.create(3), true)
    const socket = sockets.at(-1)
    socket.open()
    socket.emit(welcome)
    return socket
  }
  return { client, events, clock, sockets, host }
}

test('exact origin and path, no protocol, credentials, redirects or remote loopback access', () => {
  for (const bad of [url + '?', url + '#', url + '/', url.replace('/room', '/x/../room'),
    url.replace('127.0.0.1', 'localhost'), url.replace('127', 'a@127'), 'wss://example.test/room']) {
    const { client, sockets } = setup(bad)
    assert.equal(client.create(1), false)
    assert.equal(sockets.length, 0)
  }
  const before = Object.getOwnPropertyDescriptor(globalThis, 'location')
  try {
    const secure = 'wss://example.test:8443/room'
    globalThis.location = new URL('https://example.test:8443/game')
    for (const bad of [secure + '?id=1', secure.replace(':8443', ''), url, 'wss://other.test/room']) {
      assert.equal(setup(bad).client.create(1), false)
    }
    assert.deepEqual(setup(secure).host().args, [secure])
    globalThis.location = new URL('http://localhost:51283')
    assert.deepEqual(setup().host().args, [url])
    assert.equal(setup(secure).client.create(1), false)
  } finally {
    if (before) Object.defineProperty(globalThis, 'location', before)
    else delete globalThis.location
  }
})

test('handshake is single-use, role-bound and never exposes the resume ticket', () => {
  const { client, events, sockets } = setup()
  for (const invalid of [0, 33, 1.5, '1']) assert.equal(client.create(invalid), false)
  assert.equal(client.join(1, 'bad'), false)
  assert.equal(client.send({ op: 'ping', value: 0 }), false)
  assert.equal(client.create(3), true)
  assert.equal(client.join(6, invite), false)
  const [s] = sockets
  s.emit(welcome)
  s.open()
  s.open()
  assert.deepEqual(s.sent, [{ op: 'create', name: 3 }])
  for (const invalid of [guest, roster, { ...welcome, extra: 1 }, { ...welcome, ticket: 'bad' },
    { ...welcome, people: [{ ...me, name: 9 }] }, { op: 'waiting', id: 2 }]) s.emit(invalid)
  assert.deepEqual(events, [{ op: 'connecting' }])
  s.emit(welcome)
  s.emit({ ...welcome, ticket: fresh })
  s.emit({ op: 'invite', invite: ticket })
  const { ticket: omitted, ...visible } = welcome
  assert.deepEqual(events, [{ op: 'connecting' }, visible])
  assert.ok(!JSON.stringify(events).includes(omitted))
  for (const m of [{ op: 'resume', ticket }, { op: 'create', name: 3 }, { op: 'kick', id: 1 },
    { op: 'allow', id: 2 }, { op: 'state', state: pose }, { op: 'ping', value: 1, from: 1 },
    { op: 'call', to: 2, value: 'ask' }, { op: 'refresh', toJSON: () => welcome }]) {
    assert.equal(client.send(m), false)
  }
  assert.equal(s.sent.length, 1)
})

test('waiting discloses no roster, approved members only see online senders, host transfer works', () => {
  const { client, sockets, events } = setup()
  client.join(6, invite)
  const [s] = sockets
  s.open()
  assert.deepEqual(s.sent, [{ op: 'join', name: 6, invite }])
  s.emit({ op: 'waiting', id: 2 })
  for (const m of [roster, welcome, { ...guest, invite }, { op: 'ping', from: 1, value: 1 }]) s.emit(m)
  assert.equal(events.length, 2)
  client.publish(pose)
  s.emit(guest)
  assert.deepEqual(s.sent[1], { op: 'state', state: pose })
  assert.equal(client.send({ op: 'refresh' }), false)
  const state = { op: 'state', id: 1, state: pose }
  const ping = { op: 'ping', from: 1, value: 0 }
  for (const m of [{ op: 'invite', invite }, { op: 'pending', id: 3, name: 1 },
    { ...ping, from: 2 }, { ...ping, from: 3 }, { ...state, id: 2 }, { ...state, to: 2 },
    { ...roster, people: [me] }, { ...state, state: { ...pose, right: 99 } }]) s.emit(m)
  assert.equal(events.length, 3)
  s.emit(state)
  s.emit(ping)
  assert.deepEqual(events.slice(-2), [state, ping])
  s.emit({ ...roster, people: [{ ...me, online: false }, peer] })
  s.emit(state)
  s.emit(ping)
  assert.equal(events.at(-1).op, 'roster')
  s.emit({ ...roster, host: 2, people: [peer] })
  s.emit({ op: 'invite', invite })
  assert.equal(events.at(-1).invite, invite)
  assert.equal(client.send({ op: 'refresh' }), true)
})

test('waiting has one deadline, including suspended timers, and never replays join', () => {
  for (const suspended of [false, true]) {
    const { client, sockets, clock, events } = setup()
    client.join(6, invite)
    const [s] = sockets
    s.open()
    const late = s.onmessage
    s.emit({ op: 'waiting', id: 2 })
    client.publish(pose)
    clock.tick(30000)
    s.emit({ op: 'waiting', id: 2 })
    assert.deepEqual(events.at(-1), { op: 'waiting', id: 2 })
    if (suspended) {
      clock.sleep(6000)
      s.emit(guest)
    } else clock.tick(5000)
    assert.deepEqual(events.at(-1), { op: 'ended', code: 'timeout' })
    assert.equal(s.readyState, 3)
    assert.equal(clock.count(), 0)
    assert.deepEqual(s.sent, [{ op: 'join', name: 6, invite }])
    assert.equal(client.join(6, fresh), true)
    const next = sockets[1]
    next.open()
    next.emit({ op: 'waiting', id: 2 })
    late({ data: JSON.stringify(guest) })
    clock.tick(34000)
    assert.equal(events.at(-1).op, 'waiting')
    next.emit(guest)
    clock.tick(60000)
    assert.equal(events.at(-1).op, 'welcome')
    assert.equal(next.readyState, 1)
    assert.deepEqual(next.sent, [{ op: 'join', name: 6, invite: fresh }])
    assert.equal(clock.count(), 0)
  }
})

test('pending slots, cancellation and kick are limited to the current roster', () => {
  const { client, host, events } = setup()
  const s = host()
  for (let id = 2; id <= 10; id++) s.emit({ op: 'pending', id, name: 6 })
  assert.equal(events.filter(m => m.op === 'pending').length, 7)
  assert.ok(client.send({ op: 'allow', id: 2 }))
  assert.ok(client.send({ op: 'deny', id: 3 }))
  assert.deepEqual(events.slice(-2), [{ op: 'cancelled', id: 2 }, { op: 'cancelled', id: 3 }])
  s.emit(roster)
  assert.equal(client.send({ op: 'deny', id: 2 }), false)
  s.emit({ op: 'cancelled', id: 2 })
  assert.deepEqual(events.at(-1), roster)
  assert.equal(client.send({ op: 'allow', id: 2 }), false)
  assert.ok(client.send({ op: 'kick', id: 2 }))
  assert.equal(client.send({ op: 'kick', id: 3 }), false)
  s.emit({ op: 'error', code: 'missing' })
  assert.deepEqual(events.at(-1), { op: 'error', code: 'missing' })
})

test('a burst of control packets cannot crowd out leave', () => {
  const { client, host, clock } = setup()
  const s = host()
  assert.equal(client.send({ get op() { throw Error() } }), false)
  for (let i = 0; i < 20; i++) client.send({ op: 'refresh' })
  assert.equal(s.sent.length, 11)
  s.bufferedAmount = 65520
  client.publish(pose)
  client.leave()
  assert.deepEqual(s.sent.at(-1), { op: 'leave' })
  assert.equal(clock.count(), 0)
})

test('20 Hz latest-only state, immutable snapshots, pressure and ping quota', () => {
  const { client, host, clock } = setup()
  const s = host()
  client.publish(pose)
  client.publish(Object.fromEntries(Object.entries(pose).reverse()))
  assert.equal(clock.count(), 0)
  for (let i = 1; i <= 80; i++) client.publish({ ...pose, x: i })
  const last = { ...pose, scene: 'away' }
  client.publish(last)
  last.scene = 'street'
  assert.equal(client.publish({ ...pose, extra: 0 }), false)
  assert.equal(clock.count(), 1)
  clock.tick(49)
  assert.equal(s.sent.length, 2)
  s.bufferedAmount = 65535
  clock.tick(51)
  assert.equal(s.sent.length, 2)
  s.bufferedAmount = 0
  clock.tick(50)
  assert.equal(s.sent[2].state.scene, 'away')
  const ping = () => client.send({ op: 'ping', value: 15 })
  assert.deepEqual([ping(), ping(), ping(), ping()], [true, true, true, false])
  clock.tick(1000)
  assert.ok(ping())
})

test('state pressure backs off, drains only the latest, resets and eventually stops polling', () => {
  const { client, host, clock } = setup()
  const s = host()
  s.bufferedAmount = 65536
  client.publish(pose)
  const away = { ...pose, scene: 'away', x: 0, z: 0 }
  client.publish(away)
  const retries = clock.tick(60000)
  assert.ok(retries > 0 && retries < 40)
  assert.equal(s.sent.length, 1)
  s.bufferedAmount = 0
  clock.tick(2000)
  assert.deepEqual(s.sent.slice(1), [{ op: 'state', state: away }])
  s.bufferedAmount = 65536
  client.publish(pose)
  s.bufferedAmount = 0
  clock.tick(50)
  assert.deepEqual(s.sent.at(-1), { op: 'state', state: pose })
  clock.tick(50)
  s.bufferedAmount = 65536
  client.publish(away)
  clock.tick(65000)
  assert.equal(clock.count(), 0)
  assert.equal(s.readyState, 1)
  s.bufferedAmount = 0
  client.publish({ ...pose, x: 4 })
  assert.deepEqual(s.sent.slice(3), [{ op: 'state', state: { ...pose, x: 4 } }])
})

test('only unsent terminal frames can drain before a manual redial, even after prolonged pressure', () => {
  for (const delay of [0, 50, 12000]) {
    const { client, host, clock, events, sockets } = setup()
    const s = host()
    s.emit(roster)
    const call = value => client.send({ op: 'call', to: 2, value })
    assert.ok(call('ask'))
    s.bufferedAmount = 65536
    assert.equal(call('end'), false)
    assert.equal(call('ask'), false)
    s.emit({ op: 'call', from: 2, value: 'allow' })
    assert.equal(events.at(-1).op, 'roster')
    if (delay === 12000) {
      clock.tick(delay)
      assert.equal(clock.count(), 0)
    }
    s.bufferedAmount = 0
    if (delay === 50) {
      clock.tick(delay)
      assert.equal(s.sent.at(-1).value, 'end')
    }
    assert.ok(call('ask'))
    clock.tick(60000)
    assert.deepEqual(s.sent.slice(1).map(m => m.value), ['ask', 'end', 'ask'])
    assert.equal(sockets.length, 1)
    assert.equal(clock.count(), 0)
  }
})

test('a blocked refusal never authorizes signals or ends a subsequent incoming call', () => {
  const { client, host, clock } = setup()
  const s = host()
  s.emit(roster)
  const incoming = value => s.emit({ op: 'call', from: 2, value })
  const call = value => client.send({ op: 'call', to: 2, value })
  incoming('ask')
  s.bufferedAmount = 65536
  assert.equal(call('deny'), false)
  s.bufferedAmount = 0
  assert.equal(call('allow'), false)
  incoming('end')
  incoming('ask')
  assert.ok(call('allow'))
  clock.tick(12000)
  assert.deepEqual(s.sent.slice(1), [{ op: 'call', to: 2, value: 'allow' }])
})

test('remote termination, peer changes and detach retire blocked hangups before another call', () => {
  for (const mode of ['end', 'deny', 'offline', 'leave', 'resume']) {
    const { client, host, clock, sockets } = setup()
    let s = host()
    s.emit(roster)
    const call = value => client.send({ op: 'call', to: 2, value })
    assert.ok(call('ask'))
    s.bufferedAmount = 65536
    call('end')
    if (mode === 'leave') {
      client.leave()
      s = host()
      s.emit(roster)
    } else if (mode === 'resume') {
      s.drop()
      clock.tick(250)
      s = sockets[1]
      s.open()
      s.emit({ ...welcome, people: roster.people, ticket: fresh })
    } else if (mode === 'offline') {
      s.emit({ ...roster, people: [me] })
      s.emit(roster)
    } else s.emit({ op: 'call', from: 2, value: mode })
    s.bufferedAmount = 0
    if (mode === 'deny') {
      assert.equal(call('ask'), false)
      clock.tick(10000)
    }
    assert.equal(clock.count(), 0)
    assert.ok(call('ask'))
    clock.tick(12000)
    assert.deepEqual(sockets.flatMap(ws => ws.sent.filter(m => m.op === 'call').map(m => m.value)), ['ask', 'ask'])
  }
})

test('resume rotates tickets, ignores old handlers, resends newest state once and does not replay calls', () => {
  const { client, host, sockets, clock, events } = setup()
  const s = host()
  s.emit(roster)
  client.send({ op: 'call', to: 2, value: 'ask' })
  client.publish(pose)
  const old = { open: s.onopen, message: s.onmessage, close: s.onclose, error: s.onerror }
  s.drop()
  assert.deepEqual(events.at(-1), { op: 'reconnecting' })
  client.publish({ ...pose, x: 4 })
  assert.equal(client.send({ op: 'ping', value: 1 }), false)
  clock.tick(250)
  const second = sockets[1]
  second.open()
  assert.deepEqual(second.sent, [{ op: 'resume', ticket }])
  old.open()
  old.close()
  old.error()
  old.message({ data: '{"op":"ended","code":"kicked"}' })
  second.emit(welcome)
  second.emit({ ...guest, ticket: fresh })
  assert.equal(events.at(-1).op, 'reconnecting')
  second.emit({ ...welcome, people: [me, peer], ticket: fresh })
  assert.deepEqual(second.sent[1], { op: 'state', state: { ...pose, x: 4 } })
  second.emit({ op: 'call', from: 2, value: 'allow' })
  assert.equal(events.at(-1).op, 'welcome')
  assert.equal(events.at(-1).ticket, undefined)
  clock.tick(11000)
  assert.equal(second.sent.length, 2)
  second.drop()
  clock.tick(250)
  sockets[2].open()
  assert.deepEqual(sockets[2].sent, [{ op: 'resume', ticket: fresh }])
  sockets[2].emit({ op: 'ended', code: 'expired' })
  clock.tick(20000)
  assert.equal(events.at(-1).op, 'ended')
  assert.equal(sockets.length, 3)
  assert.equal(clock.count(), 0)
})

test('ten-second retry cap includes stalled opens, error bursts and suspended timers', () => {
  for (const mode of ['stall', 'errors', 'sleep']) {
    const { host, sockets, clock, events } = setup()
    host().drop()
    clock.tick(250)
    if (mode === 'sleep') {
      sockets[1].open()
      clock.sleep(9750)
      sockets[1].emit({ ...welcome, ticket: fresh })
    } else {
      for (let i = 0; i < 39; i++) {
        if (mode === 'errors') sockets.at(-1).onerror?.()
        clock.tick(250)
      }
    }
    assert.equal(clock.now(), 10000)
    assert.deepEqual(events.slice(-2), [{ op: 'reconnecting' }, { op: 'offline' }])
    assert.equal(clock.count(), 0)
    assert.ok(sockets.length <= 9)
  }
})

test('leave, destroy, clean closure and pre-admission disconnect never resume', () => {
  for (const mode of ['waiting', 'destroy', 'clean', 'pending', 'retry', 'close', 'ended']) {
    const { client, sockets, host, clock } = setup()
    if (mode === 'waiting' || mode === 'pending') {
      client.join(6, invite)
      sockets[0].open()
      sockets[0].emit({ op: 'waiting', id: 2 })
      if (mode === 'waiting') client.leave()
      else sockets[0].drop()
    } else {
      const s = host()
      if (mode === 'destroy') client.destroy()
      if (mode === 'clean') s.drop(1000)
      if (mode === 'retry') { s.drop(); client.leave() }
      if (mode === 'close') { client.send({ op: 'close' }); s.drop() }
      if (mode === 'ended') s.emit({ op: 'ended', code: 'kicked' })
    }
    if (mode === 'waiting' || mode === 'destroy') assert.deepEqual(sockets[0].sent.at(-1), { op: 'leave' })
    clock.tick(12000)
    assert.equal(sockets.length, 1)
    assert.equal(clock.count(), 0)
    assert.equal(client.create(3), mode !== 'destroy')
    client.destroy()
  }
  const { client, events } = setup(url, class { constructor() { throw Error('private details') } })
  assert.equal(client.create(3), false)
  assert.deepEqual(events, [{ op: 'connecting' }, { op: 'offline' }])
})

test('only consenting peers exchange ordered descriptions and bounded ICE', () => {
  const { client, host, events, clock } = setup()
  const s = host()
  s.emit(roster)
  const call = value => client.send({ op: 'call', to: 2, value })
  const receive = value => s.emit({ op: 'call', from: 2, value })
  const sdp = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'a=ice-ufrag:abcd',
    'a=ice-pwd:' + 'a'.repeat(22), 'a=fingerprint:sha-256 ' + Array(32).fill('AB').join(':'),
    'a=setup:actpass', 'a=sctp-port:5000'].join('\r\n')
  const offer = { op: 'signal', to: 2, signal: { type: 'offer', sdp } }
  const answer = { op: 'signal', from: 2, signal: { type: 'answer', sdp: sdp.replace('actpass', 'active') } }
  const ice = { op: 'signal', to: 2,
    signal: { type: 'candidate', candidate: '', sdpMid: '0', sdpMLineIndex: 0 } }
  assert.equal(client.send(offer), false)
  assert.ok(call('ask'))
  receive('deny')
  assert.equal(call('ask'), false)
  clock.tick(10000)
  assert.ok(call('ask'))
  assert.equal(call('allow'), false)
  assert.equal(client.send(offer), false)
  receive('allow')
  s.emit(answer)
  assert.equal(events.at(-1).op, 'call')
  assert.equal(client.send(ice), false)
  assert.ok(client.send(offer))
  assert.ok(client.send(ice))
  s.emit(answer)
  assert.deepEqual(events.at(-1), answer)
  assert.ok(call('end'))
  assert.equal(client.send(ice), false)
  receive('ask')
  assert.ok(call('allow'))
  s.emit({ op: 'signal', from: 2, signal: offer.signal })
  assert.deepEqual(events.at(-1).signal, offer.signal)
  assert.ok(client.send({ op: 'signal', to: 2, signal: answer.signal }))
  receive('end')
  assert.equal(client.send(ice), false)
})
