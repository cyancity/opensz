import { getAudioSettings, subscribeAudioSettings } from '../audio/mixer.js'
import { watchPlayback } from './playback.js'
import { radio } from '../audio/radio/index.js'
import { hasRecording } from './voices/lines.js'
import { createClipCache, fixedIntent } from './speechPack.js'

const preferenceKey = 'opensz.npc.voice.v1'
const cooldown = 3000
const silent = () => false

function delivery(role, greeting) {
  let rate = 1, pitch = 1
  if (/骑手|快递|咖啡师|花艺师/.test(role)) {
    rate = 1.09
    pitch = 1.04
  } else if (/志愿者|编辑|保安|摄影师/.test(role)) {
    rate = .93
    pitch = .96
  } else if (/工程师|统筹/.test(role)) {
    rate = .99
    pitch = .98
  }
  return { rate: rate - (greeting ? .04 : 0), pitch: pitch + (greeting ? .09 : 0) }
}

function chineseVoice(synth, id) {
  // Query each turn. Some engines populate their lists after the first interaction.
  const voices = synth.getVoices().filter(v => v?.localService === true &&
    /^(?:zh|cmn|yue)(?:[-_][a-z0-9]{1,8})*$/i.test(v.lang))
  if (!voices.length) return null
  let index = 0
  for (const c of String(id ?? '')) index = (index * 31 + c.charCodeAt(0)) >>> 0
  return voices[index % voices.length]
}

function volume() {
  const { muted, master, voice } = getAudioSettings()
  return muted ? 0 : master * voice
}

function safely(fn) {
  try { fn() } catch { /* Restricted device. The chat retains its subtitles. */ }
}

// Share one controller across settings and chat. Importing it never opens a device.
export function createNpcSpeech({ host = globalThis, pack, now = () => Date.now() } = {}) {
  const clipFor = createClipCache(host, pack)
  const listeners = new Set()
  let enabled
  let active = null
  let nextDynamic = 0

  function getEnabled() {
    if (enabled === undefined) {
      enabled = true
      safely(() => { enabled = host.localStorage?.getItem(preferenceKey) !== 'off' })
    }
    return enabled && !getAudioSettings().muted
  }

  function setEnabled(value) {
    if (typeof value !== 'boolean') return
    enabled = value
    if (!value) stop()
    safely(() => host.localStorage?.setItem(preferenceKey, value ? 'on' : 'off'))
    for (const notify of listeners) notify()
  }

  function subscribe(notify) {
    listeners.add(notify)
    const off = subscribeAudioSettings(notify)
    return () => { off(); listeners.delete(notify) }
  }

  function finish(turn, cancel = false) {
    if (active !== turn) return
    active = null
    turn.off()
    turn.detach?.()
    turn.restore?.()
    host.removeEventListener?.('blur', stop)
    host.removeEventListener?.('pagehide', stop)
    host.document?.removeEventListener('visibilitychange', onVisibility)
    if (turn.audio) {
      turn.audio.onended = turn.audio.onerror = null
      if (cancel) safely(() => turn.audio.pause())
    }
    if (turn.utterance) {
      turn.utterance.onend = turn.utterance.onerror = null
      if (cancel) safely(() => turn.synth.cancel())
    }
  }

  function stop() {
    if (active) finish(active, true)
  }

  function onVisibility() {
    if (host.document?.hidden) stop()
  }

  function canPlay() {
    return getEnabled() && volume() > 0 && !host.document?.hidden &&
      host.document?.hasFocus?.() !== false
  }

  function onVolume() {
    if (!active) return
    const level = volume()
    if (!level) return stop()
    // A running utterance cannot reliably change gain. Never restart an old line.
    if (active.utterance && active.level !== level) return stop()
    if (active.audio) {
      try {
        active.audio.volume = level
        if (Math.abs(active.audio.volume - level) > .001) stop()
      } catch { stop() }
    }
  }

  function synthesize(turn, text, intent) {
    if (active !== turn) return false
    try {
      if (canPlay()) {
        const synth = host.speechSynthesis
        const voice = synth && chineseVoice(synth, turn.id)
        if (voice) {
          const line = new host.SpeechSynthesisUtterance(text)
          line.voice = voice
          if (line.voice !== voice) {
            finish(turn)
            return false
          }
          line.lang = voice.lang
          turn.level = volume()
          line.volume = turn.level
          const greeting = intent === 'hello' || /^(你好|您好|嗨|哈喽|早呀|又见面)/.test(text)
          Object.assign(line, delivery(turn.role, greeting))
          line.onend = line.onerror = () => finish(turn)
          turn.synth = synth
          turn.utterance = line
          turn.restore??=radio.focus('speech')
          watchPlayback(turn,line,false)
          synth.speak(line)
          return true
        }
      }
    } catch { /* No fallback to the system default or remote voices. */ }
    finish(turn)
    return false
  }

  function play(turn, text, intent) {
    if (!intent) return synthesize(turn, text, intent)
    let audio
    safely(() => { audio = intent === 'brief' ? turn.recording?.(text) : clipFor(text) })
    if (!audio) return synthesize(turn, text, intent)

    function fallback() {
      if (active !== turn || turn.audio !== audio) return false
      turn.detach?.()
      turn.audio = null
      audio.onended = audio.onerror = null
      safely(() => audio.pause())
      return synthesize(turn, text, intent)
    }
    turn.audio = audio
    try {
      audio.volume = volume()
      if (Math.abs(audio.volume - volume()) > .001) return fallback()
      audio.currentTime = 0
      audio.onended = () => { if (turn.audio === audio) finish(turn) }
      audio.onerror = fallback
      turn.restore??=radio.focus('speech')
      watchPlayback(turn,audio,true)
      audio.play()?.catch(fallback)
      return true
    } catch { return fallback() }
  }

  // Call during the click, then pass only this turn's final NPC subtitle to the
  // returned function. A newer click, blur, mute or stop invalidates late replies.
  function begin(person, recording, animate) {
    stop()
    if (!canPlay() || host.navigator?.userActivation?.isActive === false) return silent
    const turn = { recording, animate, id: person?.id, role: person?.role, off: subscribeAudioSettings(onVolume) }
    active = turn
    host.addEventListener?.('blur', stop)
    host.addEventListener?.('pagehide', stop)
    host.document?.addEventListener('visibilitychange', onVisibility)
    return text => {
      if (active !== turn || turn.used) return false
      turn.used = true
      if (typeof text !== 'string' || !canPlay() || !text.trim() || /[<>]/.test(text)) {
        finish(turn)
        return false
      }
      const intent = recording && hasRecording(turn.id, text) ? 'brief' : fixedIntent(text)
      if (!intent) {
        const time = now()
        if (text.length > 56 || time < nextDynamic) {
          finish(turn)
          return false
        }
        nextDynamic = time + cooldown
      }
      return play(turn, text, intent)
    }
  }

  return { begin, stop, getEnabled, setEnabled, subscribe }
}

export const npcSpeech = createNpcSpeech()
