import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createChoice } from './choice.js'

function pair(ra = .18, rb = .73) {
  const clock = { time: 1700000000000 }
  function device(seed) {
    const d = { sent: [], events: [], view: null, stops: null }
    return Object.assign(d, createChoice({
      now: () => clock.time, random: () => seed,
      notify: (view, note) => { d.view = view; d.events.push([view, note]) },
      onStops: stops => { d.stops = stops },
      send: msg => {
        assert.deepEqual(Object.keys(msg), ['op', 'value'])
        assert.equal(msg.op, 'choice')
        assert.equal(msg.value.length, 4)
        assert.ok(msg.value.every(Number.isSafeInteger))
        if (d.error) throw Error('network')
        if (d.down) return false
        d.sent.push(msg.value)
        return true
      },
    }))
  }
  const a = device(ra), b = device(rb)
  const deliver = (d, i = 0) => {
    const packet = d.sent.splice(i, 1)[0]
    assert.ok(packet, 'expected a packet')
    ;(d === a ? b : a).receive(packet)
    return packet
  }
  function flush() {
    let n = 0
    while (a.sent.length || b.sent.length) {
      if (++n > 30) throw Error('unexpected reply loop')
      if (a.sent.length) deliver(a)
      if (b.sent.length) deliver(b)
    }
  }
  function launch() {
    assert.ok(a.start())
    const packet = deliver(a)
    assert.equal(b.view.mode, 'incoming')
    assert.ok(b.accept())
    flush()
    for (const d of [a, b]) assert.equal(d.view.mode, 'picking')
    return packet
  }
  function step(ms) {
    clock.time += ms
    a.expire(); b.expire()
    flush()
  }
  return { clock, a, b, deliver, flush, launch, step }
}

test('one vote emits only READY; no remote card or notification until both are locked and delivered', () => {
  for (const id of [1, 2, 3, 4]) {
    const { a, b, launch, deliver, flush } = pair()
    const offer = launch()
    assert.ok(a.pick(id))
    assert.equal(a.pick(1), false)
    assert.equal(a.start(), false)
    assert.equal(a.view.mode, 'waiting')
    const ready = deliver(a)
    assert.deepEqual(ready, [3, offer[1], offer[2], 0])
    assert.equal(a.sent.length, 0)
    assert.equal(b.view.mode, 'picking')
    assert.equal(Object.hasOwn(b.view, 'mine'), false)
    assert.ok(b.pick(3))
    deliver(b)
    deliver(a)
    assert.equal(b.view.mode, 'waiting')
    for (const d of [a,b]) assert.ok(d.events.every(([view]) => !Object.hasOwn(view, 'theirs')))
    flush()
    assert.deepEqual([a.view.mode, a.view.mine, a.view.theirs, a.view.host], ['reveal', id, 3, true])
    assert.deepEqual([b.view.mode, b.view.mine, b.view.theirs, b.view.host], ['reveal', 3, id, false])
    assert.equal(a.pick(4), false)
  }
})

test('declining, cancelling during a turn and leaving clear both sides; late messages cannot re-open it', () => {
  const { a, b, deliver, flush, launch } = pair()
  a.start(); const offer = deliver(a)
  assert.equal(b.pick(3), false)
  assert.ok(b.stop())
  deliver(b)
  assert.equal(a.view, null)
  b.receive(offer)
  assert.equal(b.accept(), false)
  const next = launch()
  a.pick(3)
  const late = a.sent.shift()
  a.stop(); flush()
  b.receive(late)
  b.receive(next)
  assert.equal(b.view, null)
  const old = launch()
  b.pick(1)
  a.close(); b.close()
  b.receive(old)
  assert.equal(a.view, null)
  assert.equal(b.view, null)
  assert.equal(a.stop(), false)
  assert.equal(b.pick(2), false)
})

test('when offers cross there is exactly one explicit acceptance, ties cancel without auto-play', () => {
  for (const [left, right] of [[.1,.9],[.7,.2],[.3,.3]]) {
    const { a, b, flush } = pair(left, right)
    a.start(); b.start(); flush()
    if (left === right) {
      assert.equal(a.view, null)
      assert.equal(b.view, null)
      assert.ok(a.start()); flush()
    }
    const [host, guest] = left <= right ? [a,b] : [b,a]
    assert.equal(host.view.mode, 'offered')
    assert.equal(guest.view.mode, 'incoming')
    assert.equal(host.pick(3), false)
    assert.ok(guest.accept()); flush()
    host.pick(1); guest.pick(1); flush()
    assert.equal(guest.view.theirs, 1)
  }
})

test('out-of-order READY before JOIN and OPEN before READY are harmless; duplicates never re-reveal', () => {
  const { a, b, deliver, flush } = pair()
  a.start(); deliver(a); b.accept(); b.pick(2)
  const delayed = deliver(b, 1)
  assert.equal(a.view.mode, 'offered')
  assert.equal(a.pick(4), false)
  const joined = deliver(b)
  a.pick(4)
  const opened = deliver(a, 1)
  assert.equal(b.sent.length, 0)
  assert.equal(b.view.theirs, undefined)
  deliver(a); flush()
  assert.equal(b.view.theirs, 4)
  const count = b.events.length
  b.receive(opened)
  b.receive([4, opened[1], opened[2], 3])
  a.receive(delayed); a.receive(joined)
  flush()
  assert.equal(b.events.length, count)
  assert.equal(b.view.theirs, 4)
})

test('reject fabricated IDs, wrong rounds, unsupported types, free text and overlong arrays', () => {
  const { a, b, launch } = pair()
  const [op, ticket, birth] = launch()
  for (const id of [0, 5, -1, null, true, '2', [], {}, 1.2, NaN, Infinity]) assert.equal(a.pick(id), false)
  const count = b.events.length
  for (const value of [null, {}, 'hello', [op, ticket, birth], [7, ticket, birth, 0, 1],
    [7, ticket + 2, birth, 0], [7, ticket, birth + 1, 0], [7, ticket, birth, 1],
    [8, ticket, birth, 0], [3, ticket, birth, '1'], [3, ticket, birth, 3], [4, ticket, birth, 0],
    [4, ticket, birth, 1.2], [4, ticket, birth, 9], [7, Infinity, birth, 0],
    [2, ticket, birth, 0], [4, ticket, birth, 4], [5, ticket, birth, 0]]) b.receive(value)
  assert.equal(b.events.length, count)
  assert.ok(b.pick(2))
  assert.equal(b.sent.length, 1)
  assert.equal(b.sent[0][3], 0)
})

test('first offer, join, ready, open or delivery receipt dropped once recovers without an extra prompt', () => {
  for (const lost of [1,2,3,4,5]) {
    const { a, b, flush, step } = pair()
    a.start()
    if (lost === 1) { a.sent.length = 0; step(2500) }
    flush()
    b.accept()
    if (lost === 2) { b.sent.length = 0; step(2500) }
    flush()
    a.pick(2); b.pick(4)
    let dropped = false
    for (let i = 0; i < 10 && (a.sent.length || b.sent.length); i++) {
      for (const [from, to] of [[a, b], [b, a]]) {
        if (!from.sent.length) continue
        const next = from.sent.shift()
        if (next[0] === lost && !dropped) dropped = true
        else to.receive(next)
      }
    }
    step(2500)
    assert.equal(a.view?.mode, 'reveal', 'packet ' + lost)
    assert.equal(b.view?.mode, 'reveal', 'packet ' + lost)
    assert.equal(b.events.filter(([view]) => view?.mode === 'incoming').length, 1)
    assert.equal(a.events.filter(([view]) => view?.mode === 'reveal').length, 1)
  }
})

test('cancellation arriving ahead of an invitation keeps it closed; expired invites and picks cannot be revived', () => {
  const { a, b, deliver, clock, step, launch } = pair()
  a.start(); a.stop()
  deliver(a, 1); deliver(a)
  assert.equal(b.view, null)
  a.start()
  const expired = a.sent.shift()
  step(15100)
  b.receive(expired)
  assert.equal(b.view, null)
  a.start(); deliver(a)
  clock.time += 15000
  assert.equal(b.accept(), false)
  step(1)
  launch()
  clock.time += 27100
  assert.equal(a.pick(3), false)
  step(1)
  assert.equal(a.view, null)
  assert.equal(b.view, null)
})

test('no full round reaches a minute; replay after background clock jump never starts an old round', () => {
  const { a, b, deliver, clock, flush, step } = pair()
  const start = clock.time
  a.start()
  const offer = deliver(a)
  clock.time += 14980
  b.accept(); flush()
  clock.time += 26980
  a.pick(3); b.pick(4); flush()
  assert.equal(a.view.mode, 'reveal')
  assert.ok(a.view.until - start < 60000)
  step(14100)
  assert.equal(a.view, null)
  assert.equal(b.view, null)
  step(90000)
  b.receive(offer)
  assert.equal(b.view, null)
})

test('back-to-back rounds never share picks, even with the same seeded random and timestamp', () => {
  const { a, b, deliver, flush } = pair()
  const used = new Set()
  for (let round = 0; round < 25; round++) {
    const reading = b.view
    assert.ok(a.start())
    flush()
    if (round) {
      assert.equal(b.view.mode, 'reveal')
      assert.equal(b.view.ticket, reading.ticket)
      assert.equal(b.view.theirs, reading.theirs)
      assert.ok(b.view.nextUntil > 0)
      assert.ok(b.stop(b.view))
    }
    assert.equal(b.view.mode, 'incoming')
    assert.equal(b.view.mine, undefined)
    assert.ok(!used.has(a.view.ticket))
    used.add(a.view.ticket)
    b.accept(); deliver(b)
    a.pick(round%4 + 1); b.pick(1)
    flush()
    assert.equal(b.view.theirs, round%4 + 1)
  }
})

test('closed or congested channel cannot leave a phantom start or turn', () => {
  for (const option of ['down','error']) {
    const { a, launch } = pair()
    a[option] = true
    assert.equal(a.start(), false)
    assert.equal(a.view, null)
    a[option] = false
    launch()
    a[option] = true
    assert.equal(a.pick(1), false)
    assert.equal(a.view, null)
  }
})

function revealed(other = 4) {
  const setup = pair()
  const { a, b, launch, flush } = setup
  const first = launch()
  assert.ok(a.pick(3))
  assert.ok(b.pick(other))
  flush()
  assert.equal(a.view.mode, 'reveal')
  assert.equal(b.view.mode, 'reveal')
  return { ...setup, first }
}

test('甲乙任一方先收起都不发结束，另一方可在原倒计时内独立暂留或放弃', () => {
  for (const hostFirst of [true, false]) for (const id of [3, 4]) {
    const { a, b, step, first } = revealed(id)
    const [early, reader] = hostFirst ? [a, b] : [b, a]
    const closed = early.view, reading = reader.view
    assert.equal(early.keep(closed), id === 4)
    assert.ok(early.stop(closed))
    assert.equal(early.view, null)
    assert.equal(early.keep(closed), false)
    assert.deepEqual(early.sent, [])
    // A legacy peer may still send END on folding a completed result.
    reader.receive([7, first[1], first[2], 0])
    step(22000)
    assert.equal(reader.view, reading)
    assert.equal(reader.stops, null)
    assert.equal(reader.keep(reading), id === 4)
    const expected = id === 4 ? [3, 4] : null
    assert.deepEqual(reader.stops, expected)
    assert.deepEqual(early.stops, expected)
    assert.ok(reader.stop())
    assert.deepEqual(reader.sent, [])
    for (const d of [a, b]) {
      for (const op of [1, 2, 3, 4, 5, 7]) d.receive([op, first[1], first[2], op === 4 ? 3 : 0])
      assert.equal(d.view, null)
    }
  }
})

test('再来一局在对方结果后等候，不改变原倒计时，收起后仍须主动接受', () => {
  const { a, b, step, deliver, flush, first } = revealed()
  const reading = b.view
  assert.ok(a.start())
  assert.equal(a.sent.length, 1)
  const next = deliver(a)
  assert.equal(next[0], 1)
  assert.equal(b.accept(), false)
  assert.equal(b.pick(2), false)
  const waiting = b.view
  assert.equal(waiting.nextUntil, next[2] + 15000)
  assert.equal(waiting.until, reading.until)
  assert.equal(waiting.ticket, reading.ticket)
  assert.equal(waiting.mode, 'reveal')
  assert.equal(Object.isFrozen(waiting), true)
  assert.ok(b.keep(reading))
  const stops = b.stops
  assert.ok(b.keep(waiting))
  assert.equal(b.stops, stops)
  assert.equal(b.keep({ ...reading }), false)
  step(5100)
  b.receive(next)
  b.receive(first)
  b.receive([7, next[1], next[2] + 1, 0])
  assert.equal(b.view, waiting)
  assert.ok(b.stop(waiting))
  assert.equal(b.view.mode, 'incoming')
  assert.equal(b.view.until, waiting.nextUntil)
  assert.equal(b.view.ticket, next[1])
  assert.equal(b.view.mine, undefined)
  assert.equal(a.view.mode, 'offered')
  assert.equal(b.sent.length, 0)
  assert.equal(b.stop(reading), false)
  assert.equal(b.keep(waiting), false)
  assert.ok(b.accept())
  flush()
  for (const d of [a, b]) assert.equal(d.view.mode, 'picking')
  assert.equal(b.stops, stops)
  assert.ok(a.stop(a.view))
  flush()
  assert.equal(b.view, null)
})

test('来邀撤销或到期不结束在读结果，重发旧包不复活，清除时不偷偷补开邀请', () => {
  for (const cause of ['cancel','expire','background','close','early-end']) {
    const { a, b, step, deliver, first } = revealed()
    const reading = b.view
    assert.ok(a.start())
    const next = a.sent[0]
    if (cause === 'early-end') {
      a.stop()
      deliver(a, 1)
    }
    deliver(a)
    if (cause === 'cancel') { a.stop(); deliver(a) }
    if (cause === 'expire') step(15000)
    if (cause === 'close') b.close()
    else if (cause === 'background') b.stop()
    else {
      assert.equal(b.view.mode, 'reveal')
      assert.equal(b.view.until, reading.until)
      assert.ok(!b.view.nextUntil)
      assert.ok(b.keep(reading))
      assert.ok(b.stop(b.view))
    }
    assert.equal(b.view, null)
    for (const msg of [next, first, next]) b.receive(msg)
    assert.equal(b.view, null)
    assert.equal(b.accept(), false)
    assert.equal(b.keep(reading), false)
    assert.equal(b.sent.length, 0)
  }
})

test('原结果自然到期后只呈现仍有效的邀请，不刷新时间或替用户回应', () => {
  const { a, b, step, deliver } = revealed()
  step(17500)
  const old = b.view
  assert.ok(a.start())
  const incoming = deliver(a)
  step(5600)
  assert.equal(b.view.mode, 'incoming')
  assert.equal(b.view.until, incoming[2] + 15000)
  assert.equal(b.keep(old), false)
  assert.equal(a.view.mode, 'offered')
  step(9500)
  assert.equal(b.view, null)
  assert.equal(a.view, null)
  b.receive(incoming)
  assert.equal(b.view, null)
})

test('揭晓后遇到重复 OPEN，即使回执发不出去也不打断阅读', () => {
  const { b, first, step } = revealed()
  const reading = b.view
  step(1200)
  b.down = true
  b.receive([4, first[1], first[2], 3])
  assert.equal(b.view, reading)
  assert.ok(b.keep(reading))
})

test('撤回票缓存到上限也不能复活首个邀请，后续新邀请仍可收到', () => {
  const { b, clock } = pair()
  for (let i = 1; i <= 90; i++) b.receive([7, i, clock.time, 0])
  b.receive([1, 1, clock.time, 0])
  assert.equal(b.view, null)
  clock.time++
  b.receive([1, 91, clock.time, 0])
  assert.equal(b.view.mode, 'incoming')
})

test('seeded two-client exercise recovers lost, duplicated and out-of-order deliveries without disclosing first pick', () => {
  let seed = 281922
  function random() {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 350; i++) {
    let t = 0, queue = []
    const players = [0, 1].map(side => {
      const d = { side, view: null, votes: 0 }
      d.session = createChoice({
        now: () => t, random, notify: state => { d.view = state },
        send: ({ value }) => {
          if (value[3]) assert.ok(players.every(p => p.votes === 1))
          if (random() > .035) queue.push([1-side, t + Math.round(random()*680), value])
          if (random() < .1) queue.push([1-side, t + Math.round(random()*500), value])
          return true
        },
      })
      return d
    })
    players[0].session.start()
    if (random() < .4) players[1].session.start()
    for (; t < 56000; t += 160) {
      const due = queue.filter(m => m[1] <= t)
      queue = queue.filter(m => m[1] > t)
      for (const [recipient,,value] of due) players[recipient].session.receive(value)
      for (const p of players) {
        if (p.view?.mode === 'incoming') p.session.accept()
        if (p.view?.mode === 'picking') { p.votes++; p.session.pick(p.side+1) }
        p.session.expire()
      }
      if (players.every(p => p.view?.mode === 'reveal')) break
    }
    assert.ok(t < 56000, 'seeded round ' + i)
    assert.deepEqual(players.map(p => p.view.theirs), [2,1])
  }
})
