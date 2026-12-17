import test from 'node:test'
import assert from 'node:assert/strict'
import {createPair} from './session.js'
import {ASK, YES, END, ACK, FRAME, decodePairMessage} from './wire.js'

const epoch = 1797500000000
const packet = (...fields) => ({op:'pair', value:[1, ...fields]})
const replace = (m, i, n) => ({op:'pair', value:m.value.with(i, n)})
const pitch = -Math.atan2(.83 - .235, 1.5 * 1.68)
const camera = Object.freeze({
  position:Object.freeze({x:0, y:.83, z:1.68}),
  quaternion:Object.freeze({x:Math.sin(pitch/2), y:0, z:0, w:Math.cos(pitch/2)}),
  fov:55,
})

function fixture(serial = 10) {
  let time = 0, wall = epoch
  const driver = {scene:'street', x:0, y:0, z:0, yaw:0, pose:7, car:1}
  const guest = {scene:'street', x:1, y:0, z:0, pose:0, car:0}
  const vehicle = Object.freeze({kind:'car', id:'city-hatch', x:0, y:0, z:0, groundY:0, yaw:0})

  function endpoint(role, self, peer) {
    const sent = [], changes = []
    const state = {self, peer, vehicle:role === 'driver' ? vehicle : null, car:1}
    const side = {sent, changes, state, online:true, fail:0, reject:0}
    const pair = createPair({
      now:() => wall, clock:() => time, random:() => ++serial,
      eligible(r, phase) {
        assert.ok(phase === 'invite' || phase === 'ride')
        side.checked = [r, phase]
        return side.online && role === r ? state : null
      },
      send(m) {
        sent.push(m)
        if (side.fail === m.value[1]) throw Error('offline')
        if (side.reject === m.value[1]) return false
        side.deliver?.(m)
        return true
      },
      notify(s, line) {
        assert.equal(s, pair.read())
        if (s) assert.ok(Object.isFrozen(s))
        if (line) assert.match(line, /[\u4e00-\u9fff]/)
        changes.push(s?.phase ?? null)
      },
    })
    return Object.assign(side, pair, {
      take(op) {
        const msg = sent.shift()
        assert.equal(decodePairMessage(msg)?.op, op)
        return msg
      },
    })
  }

  const d = endpoint('driver', driver, guest), g = endpoint('guest', guest, driver)
  const advance = (ms, real = ms) => { time += ms; wall += real }
  function offer() {
    assert.ok(d.ask())
    const ask = d.take(ASK)
    assert.ok(g.receive(ask))
    return ask
  }
  function start() {
    const ask = offer()
    assert.ok(g.accept(g.read()))
    const yes = g.take(YES)
    assert.ok(d.receive(yes))
    return {ask, yes}
  }
  function frame(view = 'near') {
    assert.ok(d.capture(camera, vehicle, view))
    return d.take(FRAME)
  }
  function ride() {
    const tickets = start(), first = frame()
    assert.ok(g.receive(first))
    const ack = g.take(ACK)
    assert.ok(d.receive(ack))
    return {...tickets, first, ack}
  }
  return {d, g, guest, driver, vehicle, advance, offer, start, frame, ride}
}

test('explicit consent, first valid frame and matching ACK are separate gates', () => {
  const {d, g, vehicle, offer, frame} = fixture()
  offer()
  const card = g.read()
  assert.equal(card.until, epoch + 15000)
  assert.equal(card.role, 'guest')
  assert.equal(g.accept({...card}), false)
  assert.equal(d.capture(camera, vehicle, 'near'), false)
  assert.equal(g.sample(), null)
  assert.equal(g.sent.length, 0)
  assert.ok(g.accept(card))
  assert.equal(g.accept(card), false)
  const yes = g.take(YES)
  assert.ok(d.receive(yes))
  assert.equal(d.receive(yes), false)
  assert.equal(g.sample(), null)
  const first = frame()
  assert.equal(d.read().phase, 'starting')
  assert.equal(g.read().phase, 'waiting')
  assert.ok(g.receive(first))
  assert.equal(g.read().phase, 'riding')
  assert.equal(d.read().phase, 'starting')
  assert.equal(g.sample().seq, 1)
  const ack = g.take(ACK)
  assert.equal(d.receive(replace(ack, 5, 2)), false)
  assert.equal(d.receive(replace(ack, 4, 999)), false)
  assert.ok(d.receive(ack))
  assert.equal(d.receive(ack), false)
  assert.ok(d.stop())
  assert.equal(d.stop(), false)
  assert.ok(g.receive(d.take(END)))
  assert.equal(g.sent.length, 0)
  assert.equal(g.sample(), null)
  assert.deepEqual(d.changes, ['asking', 'starting', 'driving', null])
  assert.deepEqual(g.changes, ['offered', 'waiting', 'riding', null])
})

test('synchronous transport sees prepared state and immediate ACK, including local cancellation', () => {
  const {d, g, vehicle} = fixture()
  d.deliver = g.receive
  g.deliver = d.receive
  d.ask()
  g.accept(g.read())
  assert.ok(d.capture(camera, vehicle, 'far'))
  assert.equal(d.read().phase, 'driving')
  assert.equal(g.sample().view, 'far')
  assert.ok(g.stop())
  assert.equal(d.read(), null)
  assert.equal(g.read(), null)
})

test('wall and monotonic time independently expire offers, late YES and future births', () => {
  for (const [ms, wall] of [[15000, -5000], [0, 15000]]) {
    const {d, g, offer, advance} = fixture()
    const ask = offer(), card = g.read()
    advance(ms, wall)
    assert.equal(g.accept(card), false)
    assert.equal(d.receive(packet(YES, card.id, card.born, 22)), false)
    assert.equal(g.receive(ask), false)
    assert.equal(d.read(), null)
    assert.equal(g.read(), null)
  }
  const {g, advance} = fixture()
  assert.equal(g.receive(packet(ASK, 1, epoch - 15000, 1)), false)
  assert.equal(g.receive(packet(ASK, 2, epoch + 2401, 1)), false)
  assert.ok(g.receive(packet(ASK, 3, epoch + 2000, 1)))
  assert.equal(g.read().until, epoch + 15000)
  advance(15000)
  assert.ok(g.expire())
})

test('withdraw, reject, crossed END before ASK, cooldown and stale UI callbacks', () => {
  const {d, g, offer, advance} = fixture()
  const first = offer(), old = g.read()
  assert.ok(d.stop())
  assert.ok(g.receive(d.take(END)))
  assert.equal(g.accept(old), false)
  assert.equal(d.ask(), false)
  const early = packet(ASK, 91, epoch, 1)
  assert.equal(g.receive(early), false)
  advance(3000)
  assert.equal(g.receive(first), false)
  assert.equal(g.receive(early), false)
  assert.equal(g.receive(packet(END, 90, epoch)), false)
  assert.equal(g.receive(packet(ASK, 90, epoch, 1)), false)
  offer()
  assert.equal(g.accept(old), false)
  assert.equal(g.stop(old), false)
  assert.ok(g.stop(g.read()))
  d.receive(g.take(END))
  assert.equal(d.read(), null)
})

test('simultaneous drivers cancel both tickets, even for equal IDs', () => {
  for (const seed of [20, 10]) {
    const a = fixture().d, b = fixture(seed).d
    assert.ok(a.ask())
    assert.ok(b.ask())
    const left = a.take(ASK), right = b.take(ASK)
    a.receive(right)
    b.receive(left)
    assert.equal(b.read(), null)
    assert.equal(a.read(), null)
    a.receive(b.take(END))
    b.receive(a.take(END))
    assert.equal(a.sent.length + b.sent.length, 0)
  }
})

test('hidden packets, busy invites and replay cache overflow never restore a revoked offer', () => {
  const {g, offer, advance} = fixture()
  const ask = offer(), card = g.read()
  const busy = packet(ASK, 88, epoch, 1)
  g.receive(busy)
  g.discard(packet(END, card.id, card.born))
  assert.equal(g.read(), null)
  assert.equal(g.sent.length, 0)
  for (let i = 100; i < 250; i++) g.discard(packet(ASK, i, epoch, 1))
  advance(3000)
  for (const m of [ask, busy, packet(ASK, 100, epoch, 1), packet(ASK, 249, epoch, 1)]) {
    assert.equal(g.receive(m), false)
  }
  assert.ok(g.receive(packet(ASK, 300, epoch + 3000, 1)))
  assert.equal(g.accept(card), false)
})

test('no reversed, malformed, forged, mismatched or out-of-order message starts playback', () => {
  const {d, g, driver, start, frame, advance} = fixture()
  const {yes} = start(), f = frame()
  const fail = () => assert.fail('getter executed')
  for (const m of [yes, packet(ACK, ...yes.value.slice(2), 1), null, f.value,
    {...f, extra:1}, {...f, value:new Array(100000)}, {op:'pair', get value() { return fail() }},
    replace(f, 2, 555), replace(f, 3, epoch + 1), replace(f, 4, 555), replace(f, 7, 2),
    replace(f, 8, 30000), replace(f, 8, 1), replace(f, 16, 99), replace(f, 20, NaN)]) {
    assert.equal(g.receive(m), false)
    assert.equal(g.sample(), null)
  }
  assert.equal(d.receive(f), false)
  driver.x = .5
  assert.equal(g.receive(f), false)
  driver.x = 0
  assert.ok(g.receive(f))
  d.receive(g.take(ACK))
  advance(100)
  assert.ok(g.receive(frame()))
  advance(100)
  assert.equal(g.receive(f), false)
  assert.equal(g.sample().seq, 1)
  advance(20)
  assert.equal(g.sample().seq, 2)
})

test('recheck both public poses, eligibility and the exact vehicle throughout the handshake', () => {
  for (const change of [
    f => { f.guest.x = 1.61 }, f => { f.guest.y = .33 }, f => { f.guest.gesture = 30 },
    f => { f.driver.car = 2 }, f => { f.driver.pose = 0 }, f => { f.guest.scene = 'away' },
    f => { f.driver.scene = 'roof' }, f => { f.guest.pose = 1 },
  ]) {
    const f = fixture()
    change(f)
    assert.equal(f.d.ask(), false)
    assert.equal(f.g.receive(packet(ASK, 77, epoch, 1)), false)
    const waiting = fixture()
    waiting.start()
    const first = waiting.frame()
    change(waiting)
    assert.equal(waiting.g.receive(first), false)
    assert.equal(waiting.g.read(), null)
    assert.ok(waiting.d.expire())
  }
  const {d, g, offer, vehicle} = fixture()
  offer()
  g.accept(g.read())
  d.state.vehicle = {...vehicle}
  assert.equal(d.receive(g.take(YES)), false)
  assert.equal(d.read(), null)
})

test('only a confirmed driver tolerates away, travel drops distance checks, leaving ends locally', () => {
  const {d, g, driver, guest, ride, vehicle} = fixture()
  ride()
  driver.x = 30
  assert.equal(g.sample().seq, 1)
  assert.deepEqual(g.checked, ['guest', 'ride'])
  guest.scene = 'away'
  assert.equal(d.expire(), false)
  assert.deepEqual(d.checked, ['driver', 'ride'])
  assert.equal(d.capture(camera, {...vehicle}, 'near'), false)
  assert.equal(d.read(), null)
  g.online = false
  assert.equal(g.sample(), null)
  assert.equal(g.read(), null)
})

test('no frames, late first frame, stale frame or duplicate ACK can renew a dead lease', () => {
  const pending = fixture()
  pending.start()
  const late = pending.frame()
  pending.advance(2000)
  assert.equal(pending.g.receive(late), false)
  assert.ok(pending.d.expire())
  const {d, g, ride, advance, frame} = fixture()
  const {first, ack} = ride()
  advance(351)
  assert.equal(g.sample().stale, true)
  assert.equal(g.receive(first), false)
  assert.equal(d.receive(ack), false)
  const stalled = frame()
  advance(400)
  assert.equal(g.receive(stalled), false)
  advance(1249)
  assert.equal(g.receive(replace(stalled, 6, 2000)), false)
  assert.equal(g.sample(), null)
  assert.equal(d.receive(replace(ack, 5, 2)), false)
  assert.equal(d.read(), null)
})

test('30 seconds parked with jitter, render throttling, displayed ACKs and no per-frame notifications', () => {
  const {d, g, ride, advance, vehicle} = fixture()
  ride()
  let count = 1, reports = 1, shown = 0, previous = 0
  const queue = []
  for (let i = 1; i <= 1800; i++) {
    advance(1000/60)
    if (d.capture(camera, vehicle, 'near')) {
      const m = d.take(FRAME)
      assert.ok(m.value[6] - previous >= 64)
      previous = m.value[6]
      queue.push([i + 2 + (++count % 3), m])
    }
    if (queue[0]?.[0] === i) assert.ok(g.receive(queue.shift()[1]))
    const s = g.sample()
    assert.ok(s.seq >= shown && !s.stale)
    shown = s.seq
    if (g.sent.length) {
      const ack = g.take(ACK)
      assert.equal(ack.value[5], shown)
      assert.ok(d.receive(ack))
      reports++
    }
  }
  assert.ok(count >= 355 && count <= 362)
  assert.ok(reports >= 58 && reports <= 61)
  assert.deepEqual(d.changes, ['asking', 'starting', 'driving'])
  assert.deepEqual(g.changes, ['offered', 'waiting', 'riding'])
})

test('send failure or exception in any phase leaves an immediate local exit', () => {
  for (const key of ['fail', 'reject']) {
    for (const op of [ASK, YES, FRAME, ACK, END]) {
      const {d, g, offer, start, ride, vehicle, frame} = fixture()
      const side = [YES, ACK, END].includes(op) ? g : d
      side[key] = op
      if (op === ASK) assert.equal(d.ask(), false)
      if (op === YES) { offer(); assert.equal(g.accept(g.read()), false) }
      if (op === FRAME) { start(); assert.equal(d.capture(camera, vehicle, 'near'), false) }
      if (op === ACK) { start(); assert.equal(g.receive(frame()), false) }
      if (op === END) { ride(); assert.ok(g.stop()) }
      assert.equal(side.read(), null)
      assert.equal(side.sample(), null)
      assert.equal(side.stop(), false)
    }
  }
})

test('peer replacement closes the old generation permanently and silently', () => {
  const {d, g, ride, advance, vehicle} = fixture()
  const {first, ack} = ride()
  for (const side of [d, g]) {
    assert.ok(side.close())
    assert.equal(side.close(), false)
    advance(3100)
    assert.equal(side.ask(), false)
    assert.equal(side.receive(first), false)
    assert.equal(side.receive(ack), false)
    assert.equal(side.receive(packet(ASK, 99, epoch + 3100, 1)), false)
    assert.equal(side.capture(camera, vehicle, 'near'), false)
    assert.equal(side.sample(), null)
    assert.equal(side.read(), null)
    assert.equal(side.sent.length, 0)
    assert.equal(side.changes.length, 4)
  }
})

test('either side can cancel before first display, even with YES or a frame in flight', () => {
  const {d, g, offer} = fixture()
  offer()
  g.accept(g.read())
  const yes = g.take(YES)
  assert.ok(d.stop())
  assert.equal(d.receive(yes), false)
  assert.ok(g.receive(d.take(END)))
  assert.equal(g.sample(), null)

  const f = fixture()
  f.start()
  const first = f.frame()
  assert.ok(f.g.stop())
  assert.equal(f.g.receive(first), false)
  assert.ok(f.d.receive(f.g.take(END)))
  assert.equal(f.g.sample(), null)
  assert.equal(f.g.sent.length, 0)
})

test('an old generation of frames, ACKs and cancellations cannot alter a new ride', () => {
  const {d, g, ride, advance} = fixture()
  const old = ride()
  g.stop()
  const end = g.take(END)
  d.receive(end)
  advance(3100)
  ride()
  const driving = d.read(), riding = g.read()
  for (const m of [...Object.values(old), end]) {
    assert.equal(d.receive(m), false)
    assert.equal(g.receive(m), false)
  }
  assert.equal(d.read(), driving)
  assert.equal(g.read(), riding)
  assert.equal(g.sample().seq, 1)
})

test('vehicle replacement, an unsupported camera or lost eligibility ends before sampling', () => {
  for (const reason of ['replace', 'view', 'leave']) {
    const {d, g, vehicle, ride} = fixture()
    ride()
    if (reason === 'replace') d.state.vehicle = {...vehicle}
    if (reason === 'leave') d.online = false
    assert.equal(d.capture(camera, vehicle, reason === 'view' ? 'seat' : 'near'), false)
    assert.equal(d.read(), null)
    g.receive(d.take(END))
    assert.equal(g.sample(), null)
  }
})

test('hidden or ineligible at delivery consumes the invite, including after foreground recovery', () => {
  const {g, advance} = fixture()
  const a = packet(ASK, 31, epoch, 1), b = packet(ASK, 32, epoch, 1)
  g.discard(a)
  g.online = false
  g.receive(b)
  g.online = true
  advance(3200)
  assert.equal(g.receive(a), false)
  assert.equal(g.receive(b), false)
  assert.equal(g.changes.length, 0)
  assert.ok(g.receive(packet(ASK, 33, epoch + 3200, 1)))
  const card = g.read()
  g.online = false
  assert.equal(g.accept(card), false)
  assert.equal(g.read(), null)
})

test('receiving frames without rendering cannot manufacture ongoing ACKs', () => {
  const {d, g, frame, ride, advance, vehicle} = fixture()
  ride()
  for (let i = 0; i < 19; i++) {
    advance(100)
    assert.ok(g.receive(frame()))
  }
  assert.equal(g.sent.length, 0)
  advance(100)
  assert.equal(d.capture(camera, vehicle, 'near'), false)
  assert.equal(d.read(), null)
  assert.ok(g.receive(d.take(END)))
  assert.equal(g.sample(), null)
})
