// Shared Web Audio bus. Reading/changing settings never opens an audio device.
const defaults = Object.freeze({master:1,engine:1,ambient:1,music:1,voice:1,muted:false})
const storageKey = 'opensz.audio.v1'
const channels = ['engine','ambient','music','voice']
const subscribers = new Set()
const contexts = new WeakMap()

function normalize(source,base=defaults) {
  const next={...base}
  for(const key of Object.keys(defaults)){
    const value=source?.[key]
    if(key==='muted'){
      if(typeof value==='boolean')next.muted=value
    }else if(Number.isFinite(value))next[key]=Math.min(1,Math.max(0,value))
  }
  return Object.freeze(next)
}
function readSettings() {
  try { return normalize(JSON.parse(window.localStorage.getItem(storageKey))) }
  catch { return defaults }
}
let settings=readSettings()

export const getAudioSettings=()=>settings
export function subscribeAudioSettings(fn) {
  subscribers.add(fn)
  return ()=>subscribers.delete(fn)
}
export function setAudioSettings(patch) {
  const next=normalize(patch,settings)
  if(Object.keys(defaults).every(k=>settings[k]===next[k]))return settings
  settings=next
  try { window.localStorage.setItem(storageKey,JSON.stringify(settings)) } catch { /* session only */ }
  for(const fn of subscribers)fn()
  return settings
}
export const resetAudioSettings=()=>setAudioSettings(defaults)

export function audioBus(ctx,channel='ambient') {
  let graph=contexts.get(ctx)
  if(!graph){
    graph={master:ctx.createGain()}
    graph.master.connect(ctx.destination)
    for(const key of channels){
      graph[key]=ctx.createGain()
      graph[key].connect(graph.master)
    }
    const apply=(initial=false)=>{
      for(const key of Object.keys(graph)){
        const gain=graph[key].gain
        const level=key==='master'&&settings.muted?0:settings[key]
        if(initial)gain.value=level
        else gain.setTargetAtTime(level,ctx.currentTime,.009)
      }
    }
    apply(true)
    const off=subscribeAudioSettings(apply)
    const onState=()=>{
      if(ctx.state!=='closed')return
      off()
      contexts.delete(ctx)
      ctx.removeEventListener('statechange',onState)
    }
    ctx.addEventListener?.('statechange',onState)
    contexts.set(ctx,graph)
  }
  return channels.includes(channel)?graph[channel]:graph.ambient
}
