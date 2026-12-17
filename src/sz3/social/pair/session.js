import {ASK, YES, FRAME, ACK, END, capturePairFrame, decodePairMessage,
  pairCarCode, pairPosition, pairSpeed, pairSuspended} from './wire.js'
import {createPairView} from './view.js'

const INVITE = 15000, SKEW = 2400, COOLDOWN = 3000
const TIMEOUT = 2000, REPORT = 500, PERIOD = 1000 / 12
const positive = n => Number.isSafeInteger(n) && n > 0
const token = () => crypto.getRandomValues(new Uint32Array(1))[0] + 1
const matches = (a, b) => a?.id === b.id && a.born === b.born

// Tests may inject either an integer token source or a Math.random-style draw.
function draw(random) {
  const n = random()
  return Number.isFinite(n) && n >= 0 && n < 1 ? 1 + Math.floor(n * 2**32) : n
}

function street(p) {
  return p?.scene === 'street' && p.gesture !== 30 && p.gesture !== 31 &&
    pairPosition(p.x, p.y, p.z)
}

// The owner checks the channel, visibility, local controls and vehicle health.
// Do not measure distance to the parked passenger once the ride has begun.
function valid(data, role, ride, car, vehicle) {
  if (!data || !pairSpeed(car) || data.car !== car) return false
  const local = role === 'driver'
  const driver = local ? data.self : data.peer
  const guest = local ? data.peer : data.self
  if (!street(driver) || driver.pose !== 7 || driver.car !== car ||
      !Number.isFinite(driver.yaw) || Math.abs(driver.yaw) > Math.PI) return false
  if (local && (data.vehicle !== vehicle || pairCarCode(vehicle) !== car || pairSuspended(vehicle,data.held))) return false
  if (local && ride && guest?.scene === 'away') return true
  if (!street(guest) || guest.pose !== 0 || guest.car !== 0) return false
  return ride || (Math.hypot(driver.x - guest.x, driver.z - guest.z) <= 1.6 &&
    Math.abs(driver.y - guest.y) <= .32)
}

function limiter(limit) {
  const arrivals = []
  return t => {
    while (arrivals.length && t - arrivals[0] >= 1000) arrivals.shift()
    if (arrivals.length >= limit) return false
    arrivals.push(t)
    return true
  }
}

// One instance per peer/channel generation. close() permanently invalidates
// callbacks. stop() ends just this ticket. No timers or game state are owned here.
export function createPair({now, clock, send, notify, eligible, random = token, convoy}) {
  let closed = false, active = null, snapshot = null
  let nextAsk = 0, nextOffer = 0, latest = 0, blockedThrough = 0
  const retired = new Map()
  const control = limiter(12), frames = limiter(24)

  function epoch() {
    latest = Math.max(latest, Math.floor(now()))
    return latest
  }

  // Record even refused/hidden invitations and END arriving before ASK.
  // At capacity, reject the evicted range of birth times, never reopen it.
  function remember({id, born}) {
    const time = epoch()
    if (born > time + SKEW || born <= blockedThrough || time >= born + INVITE) return false
    for (const [key, stamp] of retired) {
      if (time >= stamp + INVITE) retired.delete(key)
    }
    if (retired.has(id)) {
      retired.set(id, Math.max(retired.get(id), born))
      return false
    }
    if (retired.size === 64) {
      const oldest = Math.min(...retired.values())
      blockedThrough = Math.max(blockedThrough, oldest)
      for (const [key, stamp] of retired) if (stamp <= blockedThrough) retired.delete(key)
      if (born <= blockedThrough) return false
    }
    retired.set(id, born)
    return true
  }

  function emit(value) {
    try { return send({op:'pair', value}) === true } catch { return false }
  }

  function finish(line, signal = true) {
    if (!active) return false
    const {id, born, view} = active
    active = snapshot = null
    view?.clear()
    convoy?.clear()
    notify(null, line)
    if (signal && !closed) emit([1, END, id, born])
    return true
  }

  function transmit(ticket, value) {
    if (active !== ticket) return false
    const ok = emit(value)
    if (!ok && active === ticket) finish('同游消息未送达。')
    return ok && active === ticket
  }

  function publish(ticket, phase, line) {
    const {id, born, car, role} = ticket
    active = ticket
    const until = phase === 'asking' || phase === 'offered' ? ticket.until : null
    snapshot = Object.freeze({phase, role, id, born, car, until})
    notify(snapshot, line)
  }

  function invite(role, id, born, data, t) {
    const until = Math.min(epoch(), born) + INVITE
    const deadline = t + until - latest
    return {id, born, role, until, deadline, car:data.car,
      vehicle:role === 'driver' ? data.vehicle : null}
  }

  // Check before consuming a packet, even if it could otherwise renew a lease.
  function check(t) {
    if (!active) return null
    const {role, car, vehicle, deadline} = active
    const {phase, until} = snapshot
    if (t >= deadline || (until !== null && epoch() >= until)) {
      finish(until !== null ? '同游邀请已过期。' : '同游连接超时。')
      return null
    }
    const ride = phase === 'driving' || phase === 'riding'
    const data = eligible(role, ride ? 'ride' : 'invite')
    if (valid(data, role, ride, car, vehicle)) return data
    finish('同游条件已变化。')
    return null
  }

  function ask() {
    if (closed) return false
    const t = clock()
    check(t)
    if (closed || active || t < nextAsk) return false
    const data = eligible('driver', 'invite')
    if (!valid(data, 'driver', false, data?.car, data?.vehicle)) return false
    const id = draw(random), born = Math.floor(now())
    if (!positive(id) || !positive(born) || !remember({id, born})) return false
    nextAsk = t + COOLDOWN
    const ticket = invite('driver', id, born, data, t)
    publish(ticket, 'asking')
    return transmit(ticket, [1, ASK, id, born, ticket.car])
  }

  function offer(msg, t) {
    if (!remember(msg)) return false
    if (active || t < nextOffer || !control(t)) return false
    const data = eligible('guest', 'invite')
    if (!valid(data, 'guest', false, msg.car)) return false
    nextOffer = t + COOLDOWN
    publish(invite('guest', msg.id, msg.born, data, t), 'offered')
    return true
  }

  function accept(card) {
    if (card !== snapshot || snapshot?.phase !== 'offered') return false
    const t = clock(), data = check(t)
    if (!data) return false
    const ticket = active, nonce = draw(random)
    if (!positive(nonce)) return false
    ticket.nonce = nonce
    ticket.deadline = t + TIMEOUT
    ticket.view = createPairView({id:ticket.id, born:ticket.born, car:ticket.car,
      nonce, origin:data.self, driver:data.peer, startedAt:t})
    publish(ticket, 'waiting')
    return transmit(ticket, [1, YES, ticket.id, ticket.born, nonce])
  }

  function confirm(ticket, msg, t) {
    ticket.nonce = msg.nonce
    ticket.started = ticket.nextFrame = t
    ticket.deadline = t + TIMEOUT
    ticket.seq = ticket.acked = 0
    ticket.sent = []
    publish(ticket, 'starting')
    return true
  }

  function acknowledge(ticket, seq, t) {
    if (seq <= ticket.acked || seq > ticket.seq) return false
    const sent = ticket.sent[ticket.seq - seq]
    if (sent === undefined || t - sent >= TIMEOUT) return false
    ticket.acked = seq
    ticket.deadline = t + TIMEOUT
    if (snapshot.phase === 'starting') publish(ticket, 'driving', '朋友已上车。')
    return true
  }

  function report(ticket, seq, t) {
    ticket.nextReport = t + REPORT
    ticket.reported = seq
    return transmit(ticket, [1, ACK, ticket.id, ticket.born, ticket.nonce, seq])
  }

  function playback(ticket, msg, data, t) {
    const first = snapshot.phase === 'waiting'
    if (first) {
      // The view checks the accepted poses. Also check the latest public car.
      const p = data.peer, angle = p.yaw - msg.yaw
      if (Math.hypot(p.x - msg.x, p.z - msg.z) > .32 || Math.abs(p.y - msg.y) > .16 ||
          Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) > .25) return false
    }
    if (!ticket.view.push(msg, t)) return false
    ticket.lastImage = msg
    ticket.deadline = t + TIMEOUT
    if (first) {
      // Queue ACK before the UI can publish away on this ordered channel.
      if (!report(ticket, msg.seq, t)) return false
      publish(ticket, 'riding')
    }
    return true
  }

  function receive(message) {
    if (closed) return false
    const t = clock(), data = check(t)
    const msg = decodePairMessage(message)
    if (closed) return false
    if (!msg) return !!(data && snapshot?.phase === 'riding' && convoy?.receive(message, active.lastImage))
    if (msg.op === ASK) {
      // Two drivers cannot share either car. Withdraw both crossed asks.
      if (snapshot?.phase === 'asking') {
        if (matches(active, msg) || remember(msg)) finish('双方同时发邀，请重新邀请。')
        return false
      }
      return offer(msg, t)
    }
    if (msg.op === END) {
      if (matches(active, msg)) return finish('同游已结束。', false)
      remember(msg)
      return false
    }
    if (!data || !matches(active, msg)) return false
    if (msg.op === YES) {
      return snapshot.phase === 'asking' && control(t) && confirm(active, msg, t)
    }
    if (msg.nonce !== active.nonce) return false
    if (msg.op === ACK) {
      return active.role === 'driver' && control(t) && acknowledge(active, msg.seq, t)
    }
    return msg.op === FRAME && active.role === 'guest' && frames(t) && playback(active, msg, data, t)
  }

  function capture(camera, vehicle, view, seconds) {
    if (active?.role !== 'driver') return false
    const t = clock()
    const data = check(t)
    if (!data || snapshot.phase === 'asking') return false
    const ticket = active
    if (vehicle !== ticket.vehicle || (view !== 'near' && view !== 'far')) {
      finish('已退出共享视角。')
      return false
    }
    if (t + .5 < ticket.nextFrame) return false
    const {id, born, nonce, car} = ticket
    const value = capturePairFrame(camera, vehicle, view, {scene:'street', id, born, nonce,
      car, seq:ticket.seq + 1, ms:Math.floor(t - ticket.started)},data.held)
    if (!value) {
      finish('无法共享当前视角。')
      return false
    }
    // Compensate for render tick rounding without sending catch-up bursts.
    ticket.nextFrame = Math.max(ticket.nextFrame + PERIOD, t + 65)
    ticket.seq++
    ticket.sent.unshift(t)
    if (ticket.sent.length > 32) ticket.sent.pop()
    if (!transmit(ticket, value)) return false
    // Cosmetic traffic is optional. Send only after consent and the first
    // display ACK. Back-pressure must never end a ride, delay exit or mute chat.
    if (convoy && ticket.acked && ticket.seq % 2 === 0) {
      try {
        const packet = convoy.capture(value, seconds)
        if (packet) send(packet)
      } catch { /* Continue without the optional traffic overlay. */ }
    }
    return true
  }

  function sample() {
    if (active?.role !== 'guest') return null
    const t = clock()
    if (!check(t) || snapshot.phase !== 'riding') return null
    const ticket = active, frame = ticket.view.sample(t)
    if (!frame) {
      finish('同游连接超时。')
      return null
    }
    if (t >= ticket.nextReport && frame.seq > ticket.reported &&
        !report(ticket, frame.seq, t)) return null
    convoy?.advance(frame)
    return frame
  }

  function discard(message) {
    if (closed) return false
    const msg = decodePairMessage(message)
    if (!msg) return false
    remember(msg)
    finish(undefined, false)
    return true
  }

  function close() {
    closed = true
    retired.clear()
    return finish(undefined, false)
  }

  return {ask, accept, receive, discard, capture, sample, close,
    ready:() => !closed && !active && clock() >= nextAsk,
    stop:(card = snapshot) => card === snapshot && finish(),
    expire:() => !!active && !check(clock()),
    read:() => snapshot}
}
