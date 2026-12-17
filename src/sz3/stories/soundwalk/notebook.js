import {cutGuide, mixGuide} from './score.js'

export const chapters = ['street','shelter','cut','mix','finish']
const int = (v,min,max) => Number.isInteger(v) && v >= min && v <= max
const clean = ({stage,street,tree,cut,balance,ending}) => Object.freeze({stage,street,tree,cut,balance,ending})
const first = () => clean({stage:'street',street:0,tree:0,cut:20,balance:16,ending:'rest'})

function valid(draft, final = false) {
  if (!draft || typeof draft !== 'object') return null
  const {stage,street,tree,cut,balance,ending} = draft
  const i = chapters.indexOf(stage)
  if (i < 0 || final && stage !== 'finish' || !int(street,0,1) || !int(tree,0,1) ||
      !int(cut,12,54) || !int(balance,0,100) || !['rest','echo'].includes(ending)) return null
  if (i > 2 && cutGuide(cut) || i > 3 && mixGuide(balance)) return null
  return clean(draft)
}

const field = {street:'street', shelter:'tree', cut:'cut', mix:'balance', finish:'ending'}

// Save only quantized edits. No raw audio, user ID, peer, position, live route,
// room or economic data. Completing a second take is an explicit replacement.
export function createNotebook({key, storage=()=>localStorage, here=()=>false}) {
  const listeners = new Set()
  let saved = {}, temporary = false
  try {
    const raw = storage().getItem(key)
    const record = raw?.length < 2048 && JSON.parse(raw)
    if (record?.v === 1) saved = record
  } catch { temporary = true }
  let state = Object.freeze({
    draft:valid(saved.draft), kept:valid(saved.kept,true),
    active:false, temporary,
  })
  function publish(changes, persist = true) {
    const next = {...state,...changes}
    if (persist) {
      try {
        storage().setItem(key, JSON.stringify({v:1,draft:next.draft,kept:next.kept}))
        next.temporary = false
      } catch { next.temporary = true }
    }
    state = Object.freeze(next)
    for (const fn of listeners) fn()
    return true
  }
  function start() {
    if (state.active) return false
    return publish({active:true,draft:state.draft || first()}, !state.draft)
  }
  const pause = () => state.active && publish({active:false}, false)
  function edit(stage,value) {
    const d = state.draft
    if (!state.active || !d || d.stage !== stage || d[field[stage]] === value) return false
    const draft = valid({...d,[field[stage]]:value})
    return !!draft && publish({draft})
  }
  function advance(expected) {
    const d = state.draft
    if (!state.active || !d || expected !== d || d.stage === 'finish') return false
    const i = chapters.indexOf(d.stage)
    if (i < 2 && !here(d.stage)) return false
    const draft = valid({...d,stage:chapters[i+1]})
    return !!draft && publish({draft})
  }
  function back(expected) {
    const d = state.draft
    if (!state.active || !d || d !== expected) return false
    const i = chapters.indexOf(d.stage)
    if (!i) return false
    return publish({draft:clean({...d,stage:chapters[i-1]})})
  }
  function finish(previewed) {
    const d = state.draft
    if (!state.active || !d || previewed !== d || !valid(d,true)) return false
    return publish({kept:d,draft:null,active:false})
  }
  function erase(kind,memo) {
    if (!['draft','kept'].includes(kind) || !state[kind] || state[kind] !== memo) return false
    return publish(kind === 'draft' ? {draft:null,active:false} : {kept:null})
  }
  return {
    getState:()=>state,
    subscribe(fn) { listeners.add(fn);return ()=>listeners.delete(fn) },
    start,pause,edit,advance,back,finish,erase,
  }
}
