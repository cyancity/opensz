import test from 'node:test'
import assert from 'node:assert/strict'
import {rideLobby} from './lobby.js'
import {ASK, YES, FRAME, ACK, END, decodePairMessage} from './wire.js'

const epoch = 1797500000000
const packet = (...fields) => ({op:'pair', value:[1, ...fields]})
const ask = (id = 7) => packet(ASK, id, epoch, 1)
const vehicle = {kind:'car', id:'city-hatch', x:0, y:0, z:0, groundY:0, yaw:0}
const pitch = -Math.atan2(.83 - .235, 1.5 * 1.68)
const camera = {
  position:{x:0, y:.83, z:1.68}, fov:55,
  quaternion:{x:Math.sin(pitch/2), y:0, z:0, w:Math.cos(pitch/2)},
}

// Keep the transport queued so a test can delay, duplicate or drop a packet.
function endpoint(role) {
  const driver = {scene:'street', x:0, y:0, z:0, yaw:0, pose:7, car:1}
  const guest = {scene:'street', x:1, y:0, z:0, pose:0, car:0}
  const local = role === 'driver'
  const sent = [], events = [], checks = []
  const side = {
    peer:local ? guest : driver, time:0, available:true, deliver:true,
    card:null, sent, events, checks,
  }
  const lobby = rideLobby({
    now:() => epoch + side.time, clock:() => side.time,
    available:() => side.available, peer:() => side.peer,
    host:{
      choosing:()=>!!side.choosing,
      eligible(who, phase, peer, time) {
        checks.push({who, phase, peer, time})
        if (who !== role) return null
        return {self:local ? driver : guest, peer, car:1, vehicle:local ? vehicle : null}
      },
      transition(card) {
        side.card = card
        events.push(['host', card?.phase ?? null])
      },
      reset() { events.push(['reset']) },
    },
    notify(card, line) {
      assert.equal(card, side.card)
      side.line = line
      events.push(['ui', card?.phase ?? null])
      side.onNotify?.(card)
    },
    send(message) {
      sent.push(message)
      events.push(['send', message.value[1]])
      return side.deliver
    },
  })
  return Object.assign(side, lobby, {
    take(op) {
      const message = sent.shift()
      assert.equal(decodePairMessage(message)?.op, op)
      return message
    },
  })
}

test('a driver cannot issue a new offer through the wheel, but an existing offer survives it',()=>{
  const d=endpoint('driver')
  d.connect()
  d.choosing=true
  assert.equal(d.ui.canInvite(),false)
  assert.equal(d.ui.ask(),false)
  assert.equal(d.sent.length,0)
  d.choosing=false
  assert.ok(d.ui.canInvite() && d.ui.ask())
  d.choosing=true
  d.expire()
  assert.equal(d.card.phase,'asking')
  d.time+=16000
  d.expire()
  assert.equal(d.card,null)
  d.disconnect()
})

function inactive(ui) {
  assert.equal(ui.canInvite(), false)
  assert.equal(ui.ask(), false)
  assert.equal(ui.accept(null), false)
  assert.equal(ui.stop(null), false)
  assert.equal(ui.capture(camera, vehicle, 'near'), false)
  assert.equal(ui.sample(), null)
}

test('missing host leaves the entire lobby inert even after connect', () => {
  const lobby = rideLobby({})
  lobby.connect()
  lobby.dispatch(ask())
  inactive(lobby.ui)
  lobby.expire()
  lobby.stop()
  lobby.disconnect()
})

test('before connect and after disconnect no callback can start a ticket', () => {
  const d = endpoint('driver')
  inactive(d.ui)
  d.dispatch(ask())
  assert.deepEqual(d.events, [])
  d.connect()
  assert.equal(d.ui.canInvite(), true)
  assert.equal(d.ui.ask(), true)
  const card = d.card
  d.take(ASK)
  d.events.length = 0
  d.disconnect()
  assert.deepEqual(d.events, [['host', null], ['ui', null], ['reset']])
  d.dispatch(packet(YES, card.id, card.born, 3))
  inactive(d.ui)
  assert.equal(d.ui.stop(card), false)
  d.expire()
  d.stop()
  d.disconnect()
  assert.deepEqual(d.events.slice(3), [['reset']])
  assert.deepEqual(d.sent, [])
})

test('eligibility uses the current peer and monotonic clock and skips missing peers', () => {
  const d = endpoint('driver')
  d.connect()
  const first = d.peer
  d.peer = null
  assert.equal(d.ui.canInvite(), false)
  assert.equal(d.ui.ask(), false)
  d.peer = first
  d.available = false
  assert.equal(d.ui.ask(), false)
  assert.deepEqual(d.checks, [])
  d.available = true
  d.time = 37
  assert.equal(d.ui.ask(), true)
  assert.deepEqual(d.checks, [{who:'driver', phase:'invite', peer:first, time:37}])
  const {id, born} = decodePairMessage(d.take(ASK))
  assert.equal(born, epoch + 37)
  d.peer = null
  assert.equal(d.expire(), true)
  assert.equal(d.card, null)
  assert.deepEqual(d.take(END), packet(END, id, born))
  assert.equal(d.expire(), false)
  assert.deepEqual(d.sent, [])
})

test('unknown envelopes, opcodes and cars neither create nor retire an invitation', () => {
  const g = endpoint('guest')
  g.connect()
  const invalid = [null, ask().value, {...ask(), op:'other'}, packet(99, 7, epoch, 1),
    packet(ASK, 7, epoch, 999), {...ask(), extra:1}]
  for (const message of invalid) g.dispatch(message)
  assert.deepEqual(g.checks, [])
  assert.deepEqual(g.events, [['reset']])
  g.dispatch(ask())
  const offered = g.card
  assert.equal(offered.phase, 'offered')
  for (const message of invalid) g.dispatch(message)
  g.dispatch(ask())
  assert.equal(g.card, offered)
  assert.deepEqual(g.events.slice(1), [['host', 'offered'], ['ui', 'offered']])
  assert.deepEqual(g.sent, [])
})

test('unavailable dispatch discards valid traffic silently and remembers both tickets', () => {
  const g = endpoint('guest')
  g.connect()
  g.dispatch(ask())
  const offered = g.card
  g.available = false
  g.dispatch(packet(99, 8, epoch, 1))
  assert.equal(g.card, offered)
  g.dispatch(ask(8))
  assert.equal(g.card, null)
  assert.equal(g.line, undefined)
  assert.equal(g.ui.accept(offered), false)
  g.available = true
  g.time = 3001
  g.dispatch(ask())
  g.dispatch(ask(8))
  assert.equal(g.card, null)
  assert.deepEqual(g.sent, [])
  g.dispatch(ask(9))
  assert.equal(g.card.id, 9)
})

test('early END and replayed offers stay retired after cooldown and local stop', () => {
  const g = endpoint('guest')
  g.connect()
  g.dispatch(packet(END, 7, epoch))
  g.dispatch(ask())
  assert.equal(g.card, null)
  g.dispatch(ask(8))
  const card = g.card
  assert.equal(g.ui.stop({...card}), false)
  assert.equal(g.ui.stop(card), true)
  assert.equal(g.stop(), false)
  assert.deepEqual(g.take(END), packet(END, 8, epoch))
  g.time = 3000
  g.dispatch(ask(8))
  assert.equal(g.card, null)
  g.dispatch(ask(9))
  assert.equal(g.stop(), true)
  assert.deepEqual(g.take(END), packet(END, 9, epoch))
  assert.deepEqual(g.sent, [])
})

test('reconnect scopes replay history and card identity to the new remote', () => {
  const g = endpoint('guest')
  const {ui} = g
  g.connect()
  g.dispatch(ask())
  const old = g.card
  const other = {...g.peer, x:.25}
  g.peer = other
  g.events.length = 0
  g.connect()
  assert.deepEqual(g.events, [['host', null], ['ui', null], ['reset']])
  // Different connections can independently choose identical ticket fields.
  g.dispatch(ask())
  assert.equal(g.checks.at(-1).peer, other)
  assert.deepEqual(g.card, old)
  assert.notEqual(g.card, old)
  assert.equal(ui.accept(old), false)
  assert.equal(ui.stop(old), false)
  assert.deepEqual(g.sent, [])
  assert.equal(ui.accept(g.card), true)
  assert.equal(g.card.phase, 'waiting')
  g.take(YES)
})

test('replacing the connection during publication suppresses the old send', () => {
  const d = endpoint('driver')
  d.connect()
  d.onNotify = card => {
    if (card?.phase === 'asking') d.connect()
  }
  assert.equal(d.ui.ask(), false)
  assert.equal(d.card, null)
  assert.deepEqual(d.sent, [])
  d.onNotify = null
  assert.equal(d.ui.ask(), true)
  d.take(ASK)
})

test('losing availability during consent suppresses both YES and cleanup traffic', () => {
  const g = endpoint('guest')
  g.connect()
  g.dispatch(ask())
  g.onNotify = card => {
    if (card?.phase === 'waiting') g.available = false
  }
  assert.equal(g.ui.accept(g.card), false)
  assert.equal(g.card, null)
  assert.deepEqual(g.events.slice(-2), [['host', null], ['ui', null]])
  assert.deepEqual(g.sent, [])
})

test('late END from the previous remote cannot cancel a different ticket', () => {
  const g = endpoint('guest')
  g.connect()
  g.dispatch(ask())
  const old = g.card
  g.peer = {...g.peer, x:.5}
  g.connect()
  g.time = 20
  g.dispatch(packet(ASK, old.id, epoch + 20, 1))
  const current = g.card
  assert.equal(current.phase, 'offered')
  g.dispatch(packet(END, old.id, old.born))
  assert.equal(g.card, current)
  const end = packet(END, current.id, current.born)
  g.events.length = 0
  g.dispatch(end)
  g.dispatch(end)
  assert.equal(g.card, null)
  assert.deepEqual(g.events, [['host', null], ['ui', null]])
  assert.deepEqual(g.sent, [])
})

test('guest consent, first frame and matching ACK gate each side separately', () => {
  const d = endpoint('driver'), g = endpoint('guest')
  d.connect()
  g.connect()
  assert.equal(d.ui.ask(), true)
  assert.equal(d.ui.canInvite(), false)
  g.dispatch(d.take(ASK))
  const offered = g.card
  assert.equal(g.ui.accept({...offered}), false)
  assert.equal(g.ui.accept(offered), true)
  assert.equal(g.ui.accept(offered), false)
  assert.equal(g.ui.sample(), null)
  assert.equal(d.ui.capture(camera, vehicle, 'near'), false)
  const yes = g.take(YES)
  d.dispatch(yes)
  const starting = d.card
  assert.equal(starting.phase, 'starting')
  d.dispatch(yes)
  assert.equal(d.card, starting)
  assert.equal(d.ui.capture(camera, vehicle, 'near'), true)
  const first = d.take(FRAME)
  g.dispatch(first)
  assert.deepEqual(g.events.slice(-3), [['send', ACK], ['host', 'riding'], ['ui', 'riding']])
  assert.equal(g.ui.sample().seq, 1)
  assert.equal(g.checks.at(-1).phase, 'ride')
  g.dispatch(first)
  const ack = g.take(ACK)
  assert.deepEqual(g.sent, [])
  const {id, born, nonce} = decodePairMessage(ack)
  d.dispatch(packet(ACK, id, born, nonce + 1, 1))
  d.dispatch(packet(ACK, id, born, nonce, 2))
  assert.equal(d.card, starting)
  d.dispatch(ack)
  assert.equal(d.card.phase, 'driving')
  assert.equal(d.ui.stop(starting), false)
  g.disconnect()
  assert.equal(g.ui.sample(), null)
  g.connect()
  g.dispatch(first)
  assert.equal(g.ui.sample(), null)
  assert.equal(g.card, null)
  assert.deepEqual(g.sent, [])
  d.time = 1999
  d.dispatch(ack)
  assert.equal(d.expire(), false)
  d.time = 2000
  assert.equal(d.expire(), true)
  assert.equal(d.card, null)
  assert.deepEqual(d.take(END), packet(END, id, born))
})

test('failed consent delivery clears waiting and cannot be retried with the same card', () => {
  const g = endpoint('guest')
  g.connect()
  g.dispatch(ask())
  const offered = g.card
  g.deliver = false
  assert.equal(g.ui.accept(offered), false)
  assert.equal(g.card, null)
  assert.match(g.line, /未送达/)
  g.take(YES)
  g.take(END)
  g.deliver = true
  assert.equal(g.ui.accept(offered), false)
  assert.equal(g.ui.sample(), null)
  assert.deepEqual(g.sent, [])
})
