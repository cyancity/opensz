// One round on an existing ordered, reliable 1:1 data channel. No identity,
// chat, position, destination or invitation URL is accepted on this wire.
// READY deliberately contains no card. OPEN is sent only after both picks.
// SEEN allows both clients to turn the pair over after delivery.
const OFFER = 1, JOIN = 2, READY = 3, OPEN = 4, SEEN = 5, DECLINE = 6, END = 7
const INVITE_MS = 15000, PICK_MS = 27000, RESULT_MS = 23000, ROUND_MS = 56000
const MAX = 2147483647
export const cardId = id => Number.isInteger(id) && id >= 1 && id <= 4

function packet(msg) {
  if (!Array.isArray(msg) || msg.length !== 4) return false
  const [op, ticket, born, id] = msg
  return Number.isInteger(op) && op >= OFFER && op <= END &&
    Number.isInteger(ticket) && ticket > 0 && ticket <= MAX &&
    Number.isSafeInteger(born) && born >= 0 && born < 2**42 &&
    (op === OPEN ? cardId(id) : id === 0)
}

export function createChoice({ now = Date.now, notify, send, random = Math.random, onStops = () => {} }) {
  let round = null, seq = 0, retiredThrough = -1
  // A bounded cache of cancelled ticket numbers only. No cards or results.
  const retired = new Map()
  function forget(ticket, born) {
    if (retired.size >= 64) {
      // Once full, eviction must not make a previously cancelled offer new.
      const oldest = retired.keys().next().value
      retiredThrough = Math.max(retiredThrough, retired.get(oldest) - ROUND_MS)
      retired.delete(oldest)
    }
    retired.set(ticket, born + ROUND_MS)
  }
  function display(r, mode, note = '') {
    if (round !== r || r.mode === mode) return
    r.mode = mode
    const view = { mode, ticket: r.ticket, until: r.until }
    if (r.mine) view.mine = r.mine
    if (mode === 'reveal') {
      view.theirs = r.theirs
      view.host = r.host
      r.results = new WeakSet([view])
    }
    r.view = Object.freeze(view)
    notify(r.view, note)
  }
  function emit(r, op) {
    const value = [op, r.ticket, r.born, op === OPEN ? r.mine : 0]
    try { return !!send({ op: 'choice', value }) } catch { return false }
  }
  function reset(note = '', op = 0) {
    const r = round
    if (!r) return false
    round = null
    if (r.next) forget(r.next.ticket, r.next.born)
    forget(r.ticket, r.born)
    if (op) emit(r, op)
    notify(null, note)
    return true
  }
  function post(r, op) {
    if (round !== r) return false
    if (emit(r, op)) return true
    if (round === r) reset('信号没接上，可以重新邀请。', END)
    return false
  }
  function begin(ticket, born, host, start = Math.min(born, now())) {
    round = { ticket, born, host, start, mode: '', until: start + INVITE_MS,
      retry: now() + 2400, lastAck: -Infinity, mine: 0, theirs: 0 }
    return round
  }
  // A replay request can wait behind the reader's result. Keep only one
  // invitation, never another vote. Retries cannot extend its original time.
  function waiting(r, next) {
    if (r.next) forget(r.next.ticket, r.next.born)
    r.next = next
    r.view = Object.freeze({ ...r.view, nextUntil: next?.until || 0 })
    // A keep click already in flight still refers to this same result.
    r.results.add(r.view)
    notify(r.view, next ? '朋友又发来邀请，收起结果后可以回应。' : '')
  }
  function dismiss() {
    const next = round.next
    if (!next || now() >= next.until) return reset()
    forget(round.ticket, round.born)
    display(begin(next.ticket, next.born, false, next.start), 'incoming', '朋友想再翻一对卡。')
    return true
  }
  function joined(r) {
    r.until = Math.min(r.start + INVITE_MS + PICK_MS, now() + PICK_MS)
    display(r, 'picking', '各选一张，等对方也选好再揭晓。')
  }
  function advance(r) {
    if (round !== r || r.mode !== 'waiting' || !r.mine || !r.ready) return
    if (!r.opened) {
      r.opened = true
      if (!post(r, OPEN)) return
    }
    if (!r.theirs || round !== r) return
    if (!r.acked) {
      r.acked = true
      r.lastAck = now()
      if (!post(r, SEEN)) return
    }
    if (!r.seen || round !== r || r.mode !== 'waiting') return
    r.until = Math.min(r.start + ROUND_MS, now() + RESULT_MS)
    display(r, 'reveal', '翻开两张卡，看看今晚去哪。')
  }
  function expire(retry = true) {
    const time = now(), r = round
    for (const [ticket, until] of retired) if (until <= time) retired.delete(ticket)
    if (!r) return
    if (time >= r.until) {
      if (r.mode === 'reveal') dismiss()
      else reset(r.mode === 'incoming' || r.mode === 'offered' ? '邀请已过期。' : '这局到时间了，可以再来一次。', END)
      return
    }
    if (r.next && time >= r.next.until) waiting(r, null)
    // Retry a missed handshake without another prompt or extending the clock.
    if (!retry || time < r.retry || r.mode === 'reveal' || r.mode === 'incoming') return
    r.retry = time + 2400
    if (r.mode === 'offered') { post(r, OFFER); return }
    if (!r.host && !r.ready && !post(r, JOIN)) return
    if (r.mine && (!r.theirs || !r.ready) && !post(r, READY)) return
    if (r.opened && !r.seen) post(r, OPEN)
  }
  function start() {
    expire(false)
    if (round?.mode === 'reveal') {
      if (round.next) return dismiss()
      reset()
    }
    if (round) return false
    const born = Math.floor(now()), n = Math.floor(random() * MAX)
    let ticket
    do { ticket = (n + seq++) % MAX + 1 } while (retired.has(ticket))
    if (!packet([OFFER, ticket, born, 0])) return false
    const r = begin(ticket, born, true)
    display(r, 'offered')
    return post(r, OFFER)
  }
  function accept() {
    expire(false)
    const r = round
    if (r?.mode !== 'incoming') return false
    joined(r)
    return post(r, JOIN)
  }
  function pick(id) {
    expire(false)
    const r = round
    if (r?.mode !== 'picking' || !cardId(id)) return false
    r.mine = id
    display(r, 'waiting')
    if (!post(r, READY)) return false
    advance(r)
    return r === round
  }
  function receive(msg) {
    if (!packet(msg)) return
    expire(false)
    const [op, ticket, born, id] = msg
    const time = now()
    if (born > time + 3000 || born + ROUND_MS <= time || retired.has(ticket)) return
    const r = round, match = r && r.ticket === ticket && r.born === born
    if (op === END) {
      // Older clients also sent END when folding an already revealed pair.
      if (match && r.mode === 'reveal') return
      if (r?.next?.ticket === ticket) {
        if (r.next.born === born) waiting(r, null)
        return
      }
      if (match) reset('朋友结束了这局。')
      else if (ticket !== r?.ticket) forget(ticket, born)
      return
    }
    if (op === OFFER) {
      if (born <= retiredThrough || time >= born + INVITE_MS) return
      if (r?.mode === 'offered') {
        // Simultaneous offers: smaller ticket survives. The other friend
        // must still explicitly accept. An exact tie cancels both offers.
        if (r.ticket === ticket) { reset('同时发了邀请，再试一次吧。', END); return }
        if (r.ticket < ticket) { forget(ticket, born); return }
        reset()
      } else if (match || r?.ticket === ticket) return
      else if (r?.mode === 'reveal') {
        if (r.next) {
          if (r.next.ticket !== ticket) forget(ticket, born)
          return
        }
        const start = Math.min(time, born)
        waiting(r, { ticket, born, start, until: start + INVITE_MS })
        return
      }
      else if (r) return
      display(begin(ticket, born, false), 'incoming', '朋友想和你选一选今晚去哪。')
      return
    }
    if (!match) return
    if (r.mode === 'reveal') {
      // The other side might still need a lost receipt. Congestion during
      // this retry must never close a readable result.
      if (op === OPEN && id === r.theirs && time - r.lastAck >= 1000) {
        r.lastAck = time
        emit(r, SEEN)
      }
      return
    }
    if (op === DECLINE && r.mode === 'offered') { reset('朋友这次先不选。'); return }
    if (op === JOIN && r.mode === 'offered') { joined(r); return }
    if (r.mode === 'incoming') return
    if (op === READY) r.ready = true
    if (op === OPEN && r.mine) {
      if (r.theirs && r.theirs !== id) return
      r.theirs = id
      if (r.acked && time - r.lastAck >= 1000) {
        r.lastAck = time
        post(r, SEEN)
      }
    }
    if (op === SEEN && r.opened) r.seen = true
    advance(r)
  }
  function stop(view) {
    const r = round
    if (!r || (view && view !== r.view && !r.results?.has(view))) return false
    // Only the visible button may surface a queued invitation. A plain
    // stop() from background, hide or disconnect must also retire that ticket.
    if (r.mode === 'reveal') return view ? dismiss() : reset()
    return reset('', r.mode === 'incoming' ? DECLINE : END)
  }
  // Preserve the short cancellation guard even if a buffered offer turns
  // up just after a disconnect. Only ticket numbers remain until expiry.
  // Keep only the two public stop numbers by explicit request. No ticket,
  // partner, vote attribution, coordinates or replayable data reach storage.
  let stops = null
  function keep(view) {
    expire(false)
    const r = round
    if (!r || r.mode !== 'reveal' || !r.results.has(view) || r.mine === r.theirs) return false
    const pair = r.host ? [r.mine, r.theirs] : [r.theirs, r.mine]
    if (stops && stops[0] === pair[0] && stops[1] === pair[1]) return true
    stops = Object.freeze(pair)
    onStops(stops)
    return true
  }
  function clearStops() {
    if (!stops) return
    stops = null
    onStops(null)
  }
  function close() { clearStops(); reset() }
  return { start, accept, pick, stop, close, expire, receive, keep, clearStops,
    isCurrent: value => !!stops && value === stops }

}
