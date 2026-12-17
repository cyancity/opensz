import {getAudioCtx} from '../../../audio/engine/sharedCtx.js'
import {audioBus,getAudioSettings} from '../../../audio/mixer.js'
import {previewFocus} from '../../../audio/radio/preview.js'
import {isPaused} from '../../screen/pause.js'
import {lengths} from './score.js'

const base = (import.meta.env?.BASE_URL || '/') + 'audio/field/'
const channel = key => key === 'car-pass' ? 'engine' : 'ambient'
const audible = (s,key) => !s.muted && s.master > 0 && s[channel(key)] > 0

// Only public, project-local CC0 assets. No location, profile, microphone,
// referrer, request body, remote URL, external redirects or credentials.
async function readClip(key,signal) {
  const url = new URL(base+key+'.mp3',location.href)
  if (url.origin !== location.origin) throw Error()
  const response = await fetch(url,{signal,mode:'same-origin',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
  if (!response.ok || Number(response.headers.get('content-length')) > 128000) throw Error()
  const bytes = await response.arrayBuffer()
  if (!bytes.byteLength || bytes.byteLength > 128000) throw Error()
  return bytes
}

// Each mounted editor owns its short takes. Closing releases its PCM, never
// suspends the game's AudioContext and never alters live ambient settings.
export function createPlayer({
  open=getAudioCtx, read=readClip, settings=getAudioSettings, bus=audioBus, hidden=isPaused, focus,
}={}) {
  const clips = new Map(), voices = new Set()
  const preview = previewFocus(()=>[...voices].some(v=>audible(settings(),v.key)),focus)
  let job = null
  function stop() {
    preview.stop()
    job?.abort()
    job = null
    for (const voice of voices) {
      try { voice.node.stop() } catch { /* already ended */ }
      voice.release()
    }
  }
  function schedule(ctx,layer,from) {
    const buffer = clips.get(layer.key)
    if (!buffer || layer.end <= from || !audible(settings(),layer.key)) return
    const begin = Math.max(layer.start,from)
    const duration = layer.end - begin
    const at = ctx.currentTime + begin - from
    const gain = ctx.createGain(), node = ctx.createBufferSource()
    const voice = {node,key:layer.key,release:()=>{
      if (!voices.delete(voice)) return
      if (voices.size) preview.refresh()
      else preview.stop()
      node.onended = null
      node.disconnect()
      gain.disconnect()
    }}
    voices.add(voice)
    node.onended = voice.release
    node.buffer = buffer
    node.connect(gain)
    gain.connect(bus(ctx,channel(layer.key)))
    const fade = Math.min(layer.fade,duration / 2)
    gain.gain.setValueAtTime(0,at)
    gain.gain.linearRampToValueAtTime(layer.volume, at+(from > layer.start ? Math.min(fade,.018) : fade))
    gain.gain.setValueAtTime(layer.volume,at+duration-fade)
    gain.gain.linearRampToValueAtTime(0,at+duration)
    node.start(at,layer.offset + (begin-layer.start),duration)
  }
  async function load(key,ctx,signal) {
    if (clips.has(key)) return
    const data = await read(key,signal)
    if (signal.aborted) return
    const buffer = await ctx.decodeAudioData(data)
    if (signal.aborted || buffer.numberOfChannels !== 1 || Math.abs(buffer.duration-lengths[key])>.15 ||
        buffer.length*4 > 5600000) return
    clips.set(key,buffer)
  }
  async function play(plan,from=0) {
    stop()
    if (hidden()) return 'stopped'
    const keys = [...new Set(plan.layers.filter(s=>s.end>from).map(s=>s.key))]
    if (!keys.every(k=>Object.hasOwn(lengths,k))) return 'visual'
    const enabled = keys.filter(key=>audible(settings(),key))
    if (!enabled.length) return 'muted'
    const run = job = new AbortController()
    const signal = run.signal
    let timer
    try {
      // Synchronous on the play button gesture, never on mount or resume.
      const ctx = open()
      if (!ctx || ctx.sampleRate > 96000) return 'visual'
      const abandon = new Promise(resolve=>{
        signal.addEventListener('abort',()=>resolve(false),{once:true})
        timer=setTimeout(()=>run.abort(),2200)
      })
      await Promise.race([Promise.allSettled(enabled.map(key=>load(key,ctx,signal))),abandon])
      if (job !== run || hidden()) return 'stopped'
      if (signal.aborted || ctx.state !== 'running' || enabled.some(key=>!clips.has(key))) return 'visual'
      for (const layer of plan.layers) schedule(ctx,layer,from)
      if (voices.size) preview.start()
      return voices.size ? 'playing' : 'muted'
    } catch {
      if (job !== run) return 'stopped'
      stop()
      return 'visual'
    } finally {
      clearTimeout(timer)
    }
  }
  return {play,stop,dispose(){stop();clips.clear()}}
}
