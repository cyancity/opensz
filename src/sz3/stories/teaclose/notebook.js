import {guests, fields, valid, full, mismatch, first, change} from './orders.js'

const freeze = Object.freeze
const exactly = (v, keys) => v && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k))
const requireValid = ok => { if (!ok) throw Error('tea.invalid') }

function cup(value, ready = false) {
  requireValid(exactly(value, fields) && fields.every(k =>
    valid(k,value[k]) || !ready && value[k] === ''))
  return freeze({...value})
}
function served(list) {
  requireValid(Array.isArray(list) && list.length <= guests.length)
  return freeze(list.map((v,i) => {
    const drink = cup(v, true)
    requireValid(!mismatch(i, drink))
    return drink
  }))
}
function draft(d) {
  requireValid(exactly(d, ['served','mix','reply','fix']) && typeof d.reply === 'boolean')
  const tray = served(d.served), mix = cup(d.mix)
  if (d.reply) requireValid(tray.length > 0 && fields.every(k => !mix[k]) && d.fix === '')
  else {
    requireValid(tray.length < guests.length)
    requireValid(d.fix === '' || full(mix) && d.fix === mismatch(tray.length, mix))
  }
  return freeze({served:tray, mix, reply:d.reply, fix:d.fix})
}
function decode(raw) {
  if (raw === null) return {draft:null, kept:null}
  requireValid(typeof raw === 'string' && raw.length <= 2048)
  const v = JSON.parse(raw)
  requireValid(exactly(v,['v','draft','kept']) && v.v === 1)
  const kept = v.kept === null ? null : served(v.kept)
  requireValid(!kept || kept.length === guests.length)
  return {draft:v.draft === null ? null : draft(v.draft), kept}
}

// No dates, quotas, names, messages, room IDs or player inventory. An
// incompatible file is left untouched. Storage outages permit a local session.
export function createTea({key, here = () => false, storage = () => localStorage, events} = {}) {
  const listeners = new Set()
  const empty = {active:false, draft:null, kept:null, temporary:false, conflict:false, protected:false}
  let state = freeze(empty), stamp
  function show(patch) {
    state = freeze({...state,...patch})
    for (const fn of [...listeners]) fn()
    return true
  }
  function reload(conflict = false) {
    try { stamp = storage().getItem(key) }
    catch { return show({temporary:true}) }
    try { return show({...empty, ...decode(stamp), conflict}) }
    catch { return show({...empty, temporary:true, protected:true}) }
  }
  reload()
  function current() {
    if (state.temporary) return true
    try {
      if (storage().getItem(key) !== stamp) {
        reload(true)
        return false
      }
    } catch { show({temporary:true}) }
    return true
  }
  function synchronize(e) {
    if (e.key === key || e.key === null) current()
  }
  function publish(patch) {
    if (!current()) return false
    const next = {...state, ...patch, conflict:false}
    if (!next.temporary) {
      const raw = next.draft || next.kept ? JSON.stringify({v:1,draft:next.draft,kept:next.kept}) : null
      try {
        if (raw) storage().setItem(key,raw)
        else storage().removeItem(key)
        stamp = raw
      } catch { next.temporary = true }
    }
    return show(next)
  }
  function subscribe(fn) {
    if (!listeners.size) {
      events?.addEventListener('storage', synchronize)
      current()
    }
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
      if (!listeners.size) events?.removeEventListener('storage', synchronize)
    }
  }
  function start() {
    if (state.active || !current()) return false
    // A new handle invalidates taps from before a pause, even on the same cup.
    const next = {active:true, draft:draft(state.draft || first()), conflict:false}
    return state.draft ? show(next) : publish(next)
  }
  const pause = () => state.active && show({active:false})
  function act(expected, action, value) {
    if (!state.active || !expected || expected !== state.draft || !here()) return false
    if (action === 'close') {
      if (!expected.reply || expected.served.length !== guests.length) return false
      return publish({active:false, draft:null, kept:expected.served})
    }
    const next = change(expected, action, value)
    return !!next && publish({draft:draft(next)})
  }
  function forget(expected) {
    if (state.active || state !== expected || !(state.draft || state.kept)) return false
    return publish({draft:null, kept:null})
  }
  return {getState:() => state, subscribe, start, pause, act, forget}
}
