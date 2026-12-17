import { citizen, streetId } from './identity.js'
import { outfitById } from '../sz3/avatar/lookbook.js'
import { residentById } from '../sz3/life/residents.js'

export const regulars = Object.freeze(Array.from({length:8}, (_,i) => String(i)))
export const relationships = Object.freeze(['初识','熟人','朋友','老友'])
const validId = id => typeof id === 'string' && /^(0|[1-9]\d{0,6})$/.test(id)

// Distances are a snapshot for the contact list, never part of the stored
// profile or of either network payload.
export function contacts(nearby, previous = []) {
  const distances = new Map()
  for (const p of Array.isArray(nearby) ? nearby : []) {
    if (!validId(p?.id) || !Number.isFinite(p.distance) || p.distance < 0) continue
    distances.set(p.id, Math.min(p.distance, distances.get(p.id) ?? Infinity))
  }
  const nearest = [...distances.keys()].sort((a,b) => distances.get(a) - distances.get(b))
  return [...new Set([...nearest, ...regulars, ...previous.filter(validId)])]
    .map(id => ({...citizen(id), distance:distances.get(id)}))
}

// Old cards have no exchange nonce. Accept only the exact shape written by
// the earlier scan flow, including a recognised outfit. Ordinary dialogue
// records keep their history, but cannot turn into an invitation.
function exchangeId(id,data) {
  if (!streetId(id) || data?.friend !== true) return ''
  if (typeof data.card === 'string' && /^[a-f0-9]{32}$/.test(data.card)) return data.card
  const legacy = 'legacy-' + id
  if (!outfitById(data.look) || !relationships.includes(data.relation) ||
      typeof data.memory !== 'string' || data.memory.length>160 ||
      !Array.isArray(data.messages) || data.messages.length>48 ||
      !data.messages.every(m => typeof m?.content === 'string' &&
        (m.role==='user' || m.role==='assistant') && m.content.length <= (m.role==='user'?320:1200) &&
        Object.keys(m).sort().join() === 'content,role')) return ''
  const fields = Object.keys(data).sort().join()
  if (fields==='friend,look,memory,messages,relation' ||
      (data.card===legacy && fields==='card,friend,look,memory,messages,relation')) return legacy
  return ''
}

export function thread(data,id) {
  const card = exchangeId(id,data)
  const messages = (Array.isArray(data?.messages) ? data.messages.slice(-48) : [])
    .filter(m => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
    .map(({role,content}) => Object.freeze({role,content:content.slice(0,role === 'user' ? 320 : 1200)}))
  return Object.freeze({
    messages:Object.freeze(messages),
    // A player-editable relationship label is never proof of a card exchange.
    friend:!!card, ...(card && {card}),
    ...(card && data.resident===true && residentById(id)?.look===data.look && {resident:true}),
    look:card && outfitById(data.look) ? data.look : null,
    memory:typeof data?.memory === 'string' ? data.memory.trim().slice(0,160) : '',
    relation:relationships.includes(data?.relation) ? data.relation : relationships[0],
  })
}

const hasEntry = entry => entry.friend || !!entry.messages.length || !!entry.memory || entry.relation !== relationships[0]

// Validate before constructing the provider context, on external changes,
// and after an uncooperative provider returns. Saving still compares the
// snapshot inside the write lock. The provider never sees the card nonce.
export async function replyTo(book,id,expected,controller,answer) {
  function valid() {
    if (book.read(id)!==expected) controller.abort()
    return !controller.signal.aborted
  }
  if (!valid()) return null
  const stop = book.subscribe(changed=>{
    if (changed===null || changed===id) valid()
  })
  try {
    const {memory,relation,messages} = expected
    const result = await answer({memory,relation,messages})
    return valid() ? result : null
  } finally { stop() }
}

// One key per contact avoids rewriting all conversations on every turn.
// If storage is blocked the current tab still supports private local chat.
export function createNotebook(scope) {
  const prefix = scope + '/'
  const cache = new Map()
  const listeners = new Set()
  function raw(id) {
    try { return localStorage.getItem(prefix+id) } catch { return undefined }
  }
  function read(id) {
    if (!validId(id)) return thread()
    // Read through even before a queued storage event arrives. A failed
    // write is page-local only until its underlying record changes.
    const value = raw(id), last = cache.get(id)
    if (last && last.value === value) return last.entry
    let data
    try { data = JSON.parse(value) } catch { /* absent or unreadable */ }
    const entry = thread(data,id)
    cache.set(id,{value,entry})
    return entry
  }
  function changed(id,external) {
    for (const notify of listeners) notify(id,external)
  }
  function storage(event) {
    try { if (event.storageArea && event.storageArea!==localStorage) return } catch { return }
    if (event.key===null) {
      cache.clear()
      changed(null,true)
    } else if (event.key?.startsWith(prefix)) {
      const id = event.key.slice(prefix.length)
      if (!validId(id)) return
      read(id)
      changed(id,true)
    }
  }
  function subscribe(fn) {
    if (!listeners.size) globalThis.window?.addEventListener('storage',storage)
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
      if (!listeners.size) globalThis.window?.removeEventListener('storage',storage)
    }
  }
  function ids() {
    const found = new Set(cache.keys())
    try {
      for (let i=0;i<localStorage.length;i++) {
        const key = localStorage.key(i)
        if (key?.startsWith(prefix)) found.add(key.slice(prefix.length))
      }
    } catch { /* private browsing */ }
    return [...found].filter(id => validId(id) && hasEntry(read(id)))
  }
  // The snapshot is checked inside the same short lock as the write. Never
  // hold the lock across a network request or a user prompt.
  async function exclusive(action) {
    let started = false
    try {
      if (globalThis.navigator?.locks?.request) {
        return await navigator.locks.request(prefix,() => {started=true;return action()})
      }
    } catch (error) { if (started) throw error }
    // Browsers without safe cross-tab locking can still chat offline.
    return action(true)
  }
  function write(id,next,expected,localOnly) {
    const before = read(id)
    if (before!==expected) return null
    const previous = cache.get(id)
    const value = hasEntry(next) ? JSON.stringify(next) : null
    let saved = false
    if (!localOnly && previous.value!==undefined) {
      try {
        if (value===null) localStorage.removeItem(prefix+id)
        else localStorage.setItem(prefix+id,value)
        saved = true
      } catch { /* retain the edit in this page only */ }
    }
    const labelFrom = !hasEntry(before) && previous.value==null && !next.friend &&
      !next.messages.length && !next.memory && hasEntry(next) ? before : null
    cache.set(id,{value:saved?value:previous.value,entry:next,labelFrom})
    changed(id,false)
    return saved
  }
  function update(id,delta,expected=cache.get(id)?.entry,localOnly=false) {
    if (!validId(id)) throw new Error('无效的街坊编号')
    const before = read(id)
    if (expected && expected!==before) return null
    const data = {...before}
    for (const key of ['messages','memory','relation']) if (Object.hasOwn(delta,key)) data[key]=delta[key]
    return write(id,thread(data,id),before,localOnly)
  }
  function available(id,expected) {
    const entry = read(id)
    const previous = cache.get(id)
    return streetId(id) && ((!hasEntry(entry) && previous.value==null && (!expected || expected===entry)) ||
      (!!expected && previous.labelFrom===expected))
  }
  function release(id,snapshot) {
    const previous=cache.get(id)
    if (previous && previous.entry===snapshot && previous.value==null && !hasEntry(snapshot)) cache.delete(id)
  }
  function claim(id,look,expected,localOnly=false,resident=false) {
    if (!expected || !available(id,expected)) return null
    const before=cache.get(id).entry
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
    const card = Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
    const next = thread({friend:true,card,look,resident,relation:before.relation==='老友'?'老友':'朋友'},id)
    const saved = write(id,next,before,localOnly)
    return saved===null ? null : {saved,card}
  }
  function erase(id,expected=cache.get(id)?.entry??read(id),localOnly=false) {
    if (!streetId(id) || !expected?.friend) return null
    return write(id,thread(),expected,localOnly)
  }
  return {ids,read,subscribe,exclusive,update,available,claim,erase,release}
}
