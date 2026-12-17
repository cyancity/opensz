// 展会签到场景音效：WebAudio 合成，低音量走共享环境音总线，遵循静音与音量设置。
import { getAudioCtx } from '../../../../audio/engine/sharedCtx.js'
import { audioBus, getAudioSettings } from '../../../../audio/mixer.js'

function tone(notes) {
  const settings = getAudioSettings()
  if (settings.muted || !(settings.master > 0) || !(settings.ambient > 0)) return false
  let ctx
  try {
    ctx = getAudioCtx()
  } catch {
    return false
  }
  if (!ctx || ctx.state === 'closed') return false
  try {
    const bus = audioBus(ctx, 'ambient')
    const base = ctx.currentTime + 0.008
    for (const { hz, endHz, at = 0, dur = 0.08, vol = 0.045, type = 'sine' } of notes) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const t0 = base + at
      const t1 = t0 + dur
      osc.type = type
      osc.frequency.setValueAtTime(hz, t0)
      if (endHz) osc.frequency.exponentialRampToValueAtTime(endHz, t1)
      gain.gain.setValueAtTime(0.0001, t0)
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, t1)
      osc.connect(gain)
      gain.connect(bus)
      osc.onended = () => {
        osc.onended = null
        try { osc.disconnect(); gain.disconnect() } catch { /* ignore */ }
      }
      osc.start(t0)
      osc.stop(t1 + 0.015)
    }
    return true
  } catch {
    return false
  }
}

export const sfxTap = () => tone([
  { hz: 740, endHz: 620, dur: 0.045, vol: 0.032, type: 'triangle' },
])

export const sfxBelt = () => tone([
  { hz: 340, endHz: 520, dur: 0.07, vol: 0.04, type: 'triangle' },
  { hz: 880, at: 0.055, dur: 0.06, vol: 0.03, type: 'sine' },
])

export const sfxOk = () => tone([
  { hz: 660, dur: 0.08, vol: 0.042, type: 'sine' },
  { hz: 990, at: 0.065, dur: 0.11, vol: 0.046, type: 'sine' },
])

export const sfxWarn = () => tone([
  { hz: 240, endHz: 195, dur: 0.09, vol: 0.042, type: 'sawtooth' },
  { hz: 195, endHz: 165, at: 0.095, dur: 0.11, vol: 0.036, type: 'triangle' },
])

export const sfxStamp = () => tone([
  { hz: 523.25, dur: 0.12, vol: 0.042, type: 'sine' },
  { hz: 659.25, at: 0.07, dur: 0.14, vol: 0.045, type: 'sine' },
  { hz: 783.99, at: 0.14, dur: 0.22, vol: 0.05, type: 'sine' },
])
