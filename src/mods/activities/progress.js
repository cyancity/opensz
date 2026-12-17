import {normalizeActivity, upgradeActivitySave} from './schema.js'

const freeze = Object.freeze
const natural = n => Number.isSafeInteger(n) && n >= 0
const same = (a,b) => !!a && !!b && a.id === b.id && a.generation === b.generation

// Runtime handles can only originate here. A restored JSON object, a spread
// copy with a different cursor, or a creator's payload cannot act as a run.
const runs = new WeakSet()
function handle(data) {
  runs.add(data)
  return freeze(data)
}

function check(state) {
  if (!runs.has(state)) throw new TypeError('activity.state')
}

function ready({work, mission, epoch, last}, cursor) {
  const point = work.missions[mission].steps[cursor] ?? null
  const binding = work.activities.find(b => b.mission === mission && b.step === cursor) ?? null
  return handle({work, mission, epoch, cursor, last, point, binding,
    phase:point ? 'ready' : 'done'})
}

export function startActivity(input, {consent, mission=0, epoch, save} = {}) {
  if (consent !== true || !natural(epoch)) throw new TypeError('activity.trial')
  const work = normalizeActivity(input)
  if (!natural(mission) || mission >= work.missions.length) throw new TypeError('activity.mission')
  const cursor = save === undefined ? 0 : upgradeActivitySave(save, work, mission).completed.length
  return ready({work, mission, epoch, last:-1}, cursor)
}

export function saveActivity(state) {
  check(state)
  return freeze({version:2, work:state.work, mission:state.mission,
    completed:freeze(Array.from({length:state.cursor}, (_,i) => i))})
}

function eligible(p) {
  return typeof p?.id === 'string' && /^[0-9]{1,16}$/.test(p.id) && natural(p.generation) &&
    p.clear === true && p.upright === true && Number.isFinite(p.distance) &&
    p.distance >= 0.8 && p.distance <= 2 && Number.isFinite(p.front) && p.front >= 0.5 && p.front <= 1
}

function inside(f) {
  return f.permitted === true && f.reachable === true && Number.isFinite(f.metres) &&
    f.metres >= 0 && f.metres < 2.8
}

function available(s, f) {
  return f && f.epoch === s.epoch && f.cursor === s.cursor && !f.stop &&
    f.walkFree === true && !f.blocked
}

// Only the shared interaction key is arbitrated here. Gesture and shutter
// receipts come from their own owners. A solo option never consumes this key.
export function offer(s, f) {
  check(s)
  if (s.phase !== 'ready' || !available(s,f)) return 'none'
  if (f.atStep) return 'task'
  if (f.near) return 'place'
  if (!inside(f)) return 'none'
  switch (s.binding?.template) {
    case 'checkIn': return 'checkIn'
    case 'wavePair': return eligible(f.person) && f.person.free === true ? 'wavePair' : 'none'
    case 'companion': return eligible(f.person) && f.person.together === true ? 'companion' : 'none'
    default: return 'none'
  }
}

function result(state, command = null) {
  return {state, command}
}

function next(s, command = 'advance') {
  return result(ready(s, s.cursor + 1), command)
}

function poll(s, f) {
  const cancel = () => result(ready(s, s.cursor), 'release')
  if (!available(s,f) || !inside(f) || f.atStep || f.near || f.lease !== s.last ||
      !eligible(f.person) || !same(s.target, f.person) || !natural(f.ms) ||
      f.ms < s.ms || f.ms - s.start > 3500) return cancel()
  const a = f.ack
  if (!a || a.epoch !== s.epoch || a.cursor !== s.cursor || a.seq !== s.last) {
    return result(f.ms === s.ms ? s : handle({...s, ms:f.ms}))
  }
  if (a.status !== 'bothEnded' || f.ms - s.start < 2680) return cancel()
  return next(s, 'releaseAndAdvance')
}

function receiptMatches(b, r) {
  if (b.template === 'photo') return r.template === 'photo' && r.status === 'captured'
  if (b.template !== 'gesture' && !Object.hasOwn(b, 'solo')) return false
  const wanted = b.template === 'gesture' ? b.gesture : b.solo
  return !!wanted && r.template === 'gesture' && r.gesture === wanted &&
    r.status === 'performed' && r.manual === true && r.photo === false
}

// Feed one snapshot at a time, stamped at source. Only the current point
// may advance. An invalid attempt still consumes its sequence number.
export function advance(s, f) {
  check(s)
  if (s.phase === 'disposed' || f?.epoch !== s.epoch) return result(s)
  if (f.stop === true) {
    return result(handle({...ready(s,s.cursor), phase:'disposed', point:null, binding:null}),
      s.phase === 'playing' ? 'release' : null)
  }
  if (s.phase === 'done' || f.cursor !== s.cursor) return result(s)
  if (s.phase === 'playing') return poll(s,f)
  const input = f.press ?? f.receipt
  if (input != null) {
    if (input.epoch !== s.epoch || !natural(input.seq) || input.seq <= s.last) return result(s)
    s = handle({...s, last:input.seq})
    if (input.cursor !== s.cursor || (f.press && f.receipt)) return result(s)
  }
  if (!available(s,f) || !inside(f)) return result(s)
  if (!s.binding) return next(s)
  if (!input) return result(s)
  if (f.receipt) return receiptMatches(s.binding, input) ? next(s) : result(s)
  const {template} = s.binding
  if (input.repeat || input.template !== template || offer(s,f) !== template) return result(s)
  if (template === 'checkIn') return next(s)
  if (!same(input.person, f.person)) return result(s)
  if (template === 'companion') return next(s)
  if (template !== 'wavePair' || !natural(f.ms)) return result(s)
  const {id, generation} = f.person
  return result(handle({...s, phase:'playing', target:freeze({id,generation}),
    start:f.ms, ms:f.ms}), 'startPair')
}
