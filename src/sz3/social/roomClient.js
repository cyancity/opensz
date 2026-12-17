import {
  byteLength, frameLimit, readPacket, stateFrame, validCommand, validName, validToken,
  rooftopSignal, SIGNAL_PERIOD,
} from './roomRules.js'

const local = 'ws://127.0.0.1:51307/room'
const leaveFrame = '{"op":"leave"}'
const retryWindow = 10000
const requestWindow = 30000
const admissionWindow = requestWindow + 5000
const stateRetryWindow = 60000
const systemClock = {
  now: () => globalThis.performance.now(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: timer => globalThis.clearTimeout(timer),
}

function allowed(url) {
  const page = globalThis.location
  if (url === local) return !page || /^http:\/\/(127\.0\.0\.1|localhost):5128[34]$/.test(page.origin)
  return page?.protocol === 'https:' && !!page.host && url === 'wss://' + page.host + '/room'
}

const rates = {
  total: [90, 100], bytes: [65536, 98304], control: [6, 12], state: [20, 6],
  ping: [1, 3], call: [2, 5], offer: [1, 4], answer: [1, 4], candidate: [45, 70],
}

function budget() {
  const buckets = new Map()
  return (type, bytes, now, leaving) => {
    const costs = [['total', 1], ['bytes', bytes], [type, 1]]
    for (const [key, cost] of costs) {
      const [rate, cap] = rates[key]
      const bucket = buckets.get(key) ?? { time: now, left: cap }
      bucket.left = Math.min(cap, bucket.left + (now - bucket.time) * rate / 1000)
      bucket.time = now
      buckets.set(key, bucket)
      // Keep one control frame available even during a full burst.
      const reserve = key === 'bytes' ? leaveFrame.length : Number(key === 'control' || key === 'total')
      if (bucket.left < cost + (leaving ? 0 : reserve)) return false
    }
    for (const [key, cost] of costs) buckets.get(key).left -= cost
    return true
  }
}

// A single pending/accepted call. No local descriptions or candidates are retained.
function transition(call, m, outgoing) {
  const peer = outgoing ? m.to : m.from
  if (m.op === 'call' && m.value === 'ask') {
    return call ? false : { peer, caller: outgoing, phase: 'asked' }
  }
  if (!call || call.peer !== peer) return false
  const caller = outgoing === call.caller
  if (m.op === 'call') {
    if (m.value === 'end') return null
    if (caller || call.phase !== 'asked') return false
    return m.value === 'deny' ? null : { ...call, phase: 'allowed' }
  }
  switch (m.signal.type) {
    case 'offer': return caller && call.phase === 'allowed' && { ...call, phase: 'offered' }
    case 'answer': return !caller && call.phase === 'offered' && { ...call, phase: 'answered' }
    case 'candidate': return (call.phase === 'answered' || (caller && call.phase === 'offered')) && call
  }
}

export function createRoomClient({
  url = local, onEvent = () => {}, WebSocketImpl = globalThis.WebSocket, clock = systemClock,
} = {}) {
  const relay = url !== local
  let session = null
  let destroyed = false

  function clearCall(s) {
    if (s.call?.phase === 'ending') clock.clearTimeout(s.call.timer)
    s.call = null
  }

  function removePending(s, id, notify = true) {
    const p = s.pending.get(id)
    if (!p) return
    clock.clearTimeout(p.timer)
    s.pending.delete(id)
    // No request nonce on the wire. Suppress recent replays across a resume
    // without retaining names or an unbounded history of visitors.
    s.retired.add(id)
    if (s.retired.size > 64) s.retired.delete(s.retired.values().next().value)
    if (notify && !p.approved) onEvent({ op: 'cancelled', id })
  }

  function clearPending(s, notify = false) {
    for (const id of s.pending.keys()) removePending(s, id, notify)
  }

  // Wall time covers device sleep. A clock rollback cannot extend the timer.
  function remaining(p) {
    return Math.min(p.deadline - clock.now(), p.expiresAt - Date.now())
  }

  function expirePending() {
    const s = session
    if (!s) return
    for (const [id, p] of s.pending) {
      if (remaining(p) <= 0) removePending(s, id)
    }
  }

  function addPending(s, m) {
    const { id, name } = m
    if (s.id !== s.host || s.closing) return
    expirePending()
    if (session !== s || s.phase !== 'ready' || s.id !== s.host || s.closing ||
        s.people.has(id) || s.pending.has(id) || s.retired.has(id) ||
        s.people.size + s.pending.size >= 8) return
    const expiresAt = Date.now() + requestWindow
    const p = { name, expiresAt, deadline: clock.now() + requestWindow, request: { ...m, expiresAt } }
    s.pending.set(id, p)
    function check() {
      if (session !== s || s.pending.get(id) !== p) return
      const ms = remaining(p)
      if (ms <= 0) removePending(s, id)
      else p.timer = clock.setTimeout(check, Math.ceil(ms))
    }
    p.timer = clock.setTimeout(check, requestWindow)
    onEvent(p.request)
  }

  function detach(s) {
    const socket = s.socket
    s.socket = null
    // Consent is a one-session signal. Ordinary poses can survive reconnects.
    if (s.ephemeral) s.latest = null
    clock.clearTimeout(s.handshake)
    clock.clearTimeout(s.flush)
    s.flush = null
    clearCall(s)
    clearPending(s)
    s.people.clear()
    if (!socket) return
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null
    try { socket.close() } catch { /* The connection may already be gone. */ }
  }

  function finish(s, event = { op: 'offline' }) {
    if (session !== s) return
    session = null
    s.ticket = s.initial = s.latest = null
    clock.clearTimeout(s.retry)
    clock.clearTimeout(s.expiry)
    detach(s)
    s.retired.clear()
    if (!destroyed) onEvent(event)
  }

  function expired(s) {
    if (!s.deadline || clock.now() < s.deadline) return false
    finish(s, s.phase === 'waiting' ? { op: 'ended', code: 'timeout' } : undefined)
    return true
  }

  function setDeadline(s, ms) {
    const phase = s.phase
    s.deadline = clock.now() + ms
    function check() {
      if (session !== s || s.phase !== phase || expired(s)) return
      s.expiry = clock.setTimeout(check, Math.ceil(s.deadline - clock.now()))
    }
    s.expiry = clock.setTimeout(check, ms)
  }

  function lost(s, normal = false) {
    detach(s)
    if (!s.ticket || normal || s.closing) return finish(s)
    const first = !s.deadline
    if (first) {
      s.phase = 'resume'
      s.attempt = 0
      setDeadline(s, retryWindow)
    }
    if (expired(s)) return
    const delay = Math.min(250 * 2 ** s.attempt++, 2000)
    if (clock.now() + delay < s.deadline) {
      s.retry = clock.setTimeout(() => {
        if (session === s && s.phase === 'resume' && !s.socket && !expired(s)) connect(s)
      }, delay)
    }
    if (first) onEvent({ op: 'reconnecting' })
  }

  function write(s, frame, type = 'control') {
    const socket = s.socket
    const bytes = byteLength(frame)
    const leaving = frame === leaveFrame
    const capacity = leaving ? 65536 : 65536 - leaveFrame.length
    if (socket?.readyState !== 1 || socket.bufferedAmount + bytes > capacity ||
        !s.spend(type, bytes, clock.now(), leaving)) return false
    try {
      socket.send(frame)
      return true
    } catch {
      lost(s)
      return false
    }
  }

  // Only defer a terminal frame that never entered the socket. No ask, allow
  // or signal is queued. A new manual dial can drain it after timers stop.
  function drainEnd(s) {
    if (s.closing || !write(s, s.call.frame, 'call')) return false
    clearCall(s)
    return true
  }

  function deferEnd(s, frame, firstDelay = 50) {
    const ending = { ...s.call, phase: 'ending', frame }
    s.call = ending
    const until = clock.now() + retryWindow
    function schedule(delay) {
      ending.timer = clock.setTimeout(() => {
        if (session !== s || s.call !== ending || s.closing || clock.now() > until) return
        if (drainEnd(s) || s.call !== ending) return
        const next = Math.min(delay * 2, 2000)
        if (clock.now() + next <= until) schedule(next)
      }, delay)
    }
    schedule(firstDelay)
  }

  // A normal remote data-channel close can beat the matching room event.
  // Clear conversation UI immediately, but give that event one round trip
  // before releasing an orphaned slot ourselves. The existing closing state
  // cancels the fallback on a hang-up, a new invitation or a disconnect.
  function remoteClose(peer) {
    const s = session
    if (!s || s.phase !== 'ready' || s.closing || s.call?.peer !== peer ||
        !s.call || s.call.phase === 'ending') return false
    deferEnd(s, JSON.stringify({op: 'call', to: peer, value: 'end'}), 800)
    return true
  }

  function flush(s) {
    if (s.phase !== 'ready' || s.closing || !s.latest || s.latest === s.sent || s.flush != null) return
    const socket = s.socket
    const delay = s.nextState - clock.now()
    if (delay <= 0 && write(s, s.latest, 'state')) {
      // The room also terminates a call on receiving away.
      if (s.away && s.call?.phase === 'ending') clearCall(s)
      s.sent = s.latest
      s.sentAt = clock.now()
      s.nextState = s.sentAt + 50
      s.pressure = null
      return
    }
    if (s.socket !== socket || !socket) return
    // Keep one trailing snapshot. Allow one last probe beyond the minute,
    // then sleep until a fresh publish or a successful resume.
    let wait = Math.ceil(delay)
    if (delay <= 0) {
      const pressure = s.pressure ??= { until: clock.now() + stateRetryWindow, delay: 25 }
      if (clock.now() > pressure.until) return
      wait = Math.max(50, pressure.delay)
      pressure.delay = Math.min(2000, pressure.delay * 2)
    }
    s.flush = clock.setTimeout(() => {
      if (session !== s || socket !== s.socket) return
      s.flush = null
      flush(s)
    }, wait)
  }

  function publish(state) {
    const s = session
    if (!s || s.closing) return false
    const frame = stateFrame(state)
    if (!frame || byteLength(frame) > 768) return false
    if (s.phase !== 'ready' && rooftopSignal(state)) return false
    const away = state.scene === 'away'
    if (s.pressure && (away !== s.away || (frame !== s.latest && clock.now() >= s.pressure.until))) {
      clock.clearTimeout(s.flush)
      s.flush = null
      s.pressure = null
    }
    s.ephemeral = rooftopSignal(state)
    if (frame === s.sent && s.ephemeral && clock.now() - s.sentAt >= SIGNAL_PERIOD) s.sent = null
    s.away = away
    s.latest = frame
    flush(s)
    return true
  }

  function online(s, peer) {
    return peer !== s.id && s.people.get(peer)?.online === true
  }

  // Pass the original pending event separately to bind a delayed UI action
  // to this request even if another room later assigns the same numeric id.
  function send(m, request) {
    const s = session
    if (!s || s.phase !== 'ready' || s.closing || !validCommand(m, relay)) return false
    let decision
    let type = 'control'
    let next = s.call
    if (m.op === 'ping') type = 'ping'
    else if (m.op === 'call' || m.op === 'signal') {
      if (!online(s, m.to) || (m.value === 'ask' && clock.now() < s.cooldown)) return false
      if (s.call?.phase === 'ending' && (m.value !== 'ask' || !drainEnd(s))) return false
      next = transition(s.call, m, true)
      if (next === false) return false
      type = m.op === 'call' ? 'call' : m.signal.type
    } else {
      if (s.host !== s.id) return false
      if (m.op === 'kick' && (m.id === s.id || !s.people.has(m.id))) return false
      if (m.op === 'allow' || m.op === 'deny') {
        decision = s.pending.get(m.id)
        if (!decision || decision.approved || s.people.has(m.id) ||
            (arguments.length > 1 && request !== decision.request)) return false
      }
    }
    const frame = JSON.stringify(m)
    if (byteLength(frame) > frameLimit(m) || frame.includes(s.ticket)) return false
    if (decision && remaining(decision) <= 0) {
      removePending(s, m.id)
      return false
    }
    if (!write(s, frame, type)) {
      if (type === 'call' && next === null && s.call) deferEnd(s, frame)
      return false
    }
    s.call = next
    if (m.op === 'close') {
      s.closing = true
      clearPending(s, true)
    }
    if (decision) {
      // Keep the approved name and seat only until roster, cancellation or
      // the original deadline. Remove the action before notifying observers.
      if (m.op === 'allow') decision.approved = true
      else removePending(s, m.id, false)
      onEvent({ op: 'cancelled', id: m.id })
    }
    return true
  }

  function updatePeople(s, m) {
    const people = new Map()
    for (const p of m.people) {
      const known = s.people.get(p.id) ?? s.pending.get(p.id)
      if (known && known.name !== p.name) return false
      people.set(p.id, { name: p.name, online: p.online })
    }
    const me = people.get(s.id)
    if (!me?.online || me.name !== s.name) return false
    s.people = people
    s.host = m.host
    if (s.id !== s.host) clearPending(s)
    if (s.call && !online(s, s.call.peer)) clearCall(s)
    return true
  }

  function welcome(s, m) {
    if (s.phase === 'create') {
      if (m.id !== m.host || m.people.length !== 1) return
    } else if (s.phase === 'waiting') {
      if (s.id !== m.id || m.id === m.host) return
    } else if (s.phase !== 'resume' || s.id !== m.id ||
               s.ticket === m.ticket || s.ticket === m.invite) return
    s.id = m.id
    if (!updatePeople(s, m)) return
    clock.clearTimeout(s.handshake)
    clock.clearTimeout(s.expiry)
    s.deadline = 0
    s.phase = 'ready'
    s.ticket = m.ticket
    delete m.ticket
    s.sent = null
    s.nextState = 0
    s.pressure = null
    flush(s)
    if (s.phase === 'ready' && session === s) onEvent(m)
  }

  function receive(s, raw) {
    const m = readPacket(raw, relay)
    if (!m) return
    if (m.op === 'ended') return finish(s, m)
    if (m.op === 'error') {
      s.closing = false
      if (s.call && ['busy', 'offline', 'consent', 'order', 'missing'].includes(m.code)) clearCall(s)
      return onEvent(m)
    }
    if (m.op === 'waiting' && s.phase === 'join') {
      clock.clearTimeout(s.handshake)
      s.id = m.id
      s.phase = 'waiting'
      setDeadline(s, admissionWindow)
      return onEvent(m)
    }
    if (m.op === 'welcome') return welcome(s, m)
    if (s.phase !== 'ready') return
    switch (m.op) {
      case 'roster':
        if (!updatePeople(s, m)) return
        for (const id of s.people.keys()) removePending(s, id)
        if (session !== s || s.phase !== 'ready') return
        break
      case 'pending':
        return addPending(s, m)
      case 'cancelled':
        if (s.id === s.host) removePending(s, m.id)
        return
      case 'invite':
        if (s.id !== s.host || m.invite === s.ticket) return
        break
      case 'state':
        if (!online(s, m.id)) return
        break
      case 'ping':
        if (!online(s, m.from)) return
        break
      case 'call': case 'signal': {
        if (!online(s, m.from) || JSON.stringify(m).includes(s.ticket)) return
        if (s.call?.phase === 'ending') {
          if (m.value === 'ask') clearCall(s)
          else {
            if (m.from !== s.call.peer || !['deny', 'end'].includes(m.value)) return
            if (m.value === 'deny' && s.call.caller) s.cooldown = clock.now() + 10000
            clearCall(s)
            return
          }
        }
        const next = transition(s.call, m, false)
        if (next === false) return
        if (m.value === 'deny') s.cooldown = clock.now() + 10000
        s.call = next
        break
      }
      default: return
    }
    onEvent(m)
  }

  function connect(s) {
    let socket
    try { socket = new WebSocketImpl(url) } catch { return lost(s) }
    s.socket = socket
    s.spend = budget()
    const current = () => session === s && s.socket === socket
    let identified = false
    s.handshake = clock.setTimeout(() => {
      if (current() && s.phase !== 'ready' && s.phase !== 'waiting') lost(s)
    }, s.deadline ? 2000 : 5000)
    socket.onopen = () => {
      if (!current() || identified || expired(s)) return
      const hello = s.initial ?? { op: 'resume', ticket: s.ticket }
      s.initial = null
      identified = write(s, JSON.stringify(hello))
      if (!identified && current()) lost(s)
    }
    socket.onmessage = e => {
      if (current() && identified && !expired(s)) receive(s, e.data)
    }
    socket.onclose = e => {
      if (current()) lost(s, e?.code === 1000)
    }
    socket.onerror = () => {
      if (current()) lost(s)
    }
  }

  function start(initial) {
    if (destroyed || session || !allowed(url) || typeof WebSocketImpl !== 'function' ||
        !validName(initial.name) || (initial.op === 'join' && !validToken(initial.invite))) return false
    const s = {
      initial, phase: initial.op, name: initial.name, pending: new Map(), people: new Map(), retired: new Set(),
      cooldown: 0, call: null, deadline: 0,
    }
    session = s
    onEvent({ op: 'connecting' })
    if (session === s) connect(s)
    return session === s
  }

  function leave() {
    const s = session
    if (!s) return
    s.closing = true
    if (s.phase === 'waiting' || s.phase === 'ready') write(s, leaveFrame)
    finish(s)
  }

  return {
    create: name => start({ op: 'create', name }),
    join: (name, invite) => start({ op: 'join', name, invite }),
    send, publish, leave, remoteClose, expirePending,
    destroy() {
      destroyed = true
      leave()
    },
  }
}
