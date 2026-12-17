// 轻量 WebAudio 合成音效：全在手势内触发，音量克制，遵循全局静音与环境音通道设置。
import { getAudioCtx } from '../../../../audio/engine/sharedCtx.js'
import { audioBus, getAudioSettings } from '../../../../audio/mixer.js'

function playTones(tones, peak = 0.045) {
  const s = getAudioSettings()
  if (s.muted || !(s.master > 0) || !(s.ambient > 0)) return false
  let ctx
  try {
    ctx = getAudioCtx()
  } catch {
    return false
  }
  if (!ctx || ctx.state === 'closed') return false
  try {
    const dest = audioBus(ctx, 'ambient')
    const base = ctx.currentTime + 0.005
    for (const { hz, endHz, at = 0, dur = 0.08, type = 'sine', vol = 1 } of tones) {
      const t0 = base + at
      const t1 = t0 + dur
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(hz, t0)
      if (endHz) osc.frequency.exponentialRampToValueAtTime(endHz, t1)
      const amp = Math.max(0.0005, peak * vol)
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(amp, t0 + Math.min(0.012, dur * 0.3))
      g.gain.exponentialRampToValueAtTime(0.0001, t1)
      osc.connect(g)
      g.connect(dest)
      osc.onended = () => {
        osc.onended = null
        try { osc.disconnect(); g.disconnect() } catch { /* detached */ }
      }
      osc.start(t0)
      osc.stop(t1 + 0.01)
    }
    return true
  } catch {
    return false
  }
}

export const sfx = {
  // 手机触控短按
  tap: () => playTones([{ hz: 920, endHz: 1180, dur: 0.042, type: 'sine', vol: 0.7 }], 0.036),
  // 操作通过 / 正确提示
  ok: () => playTones([
    { hz: 784, dur: 0.07, at: 0, type: 'sine', vol: 0.9 },
    { hz: 1046.5, dur: 0.11, at: 0.065, type: 'sine', vol: 1 },
  ], 0.045),
  // 选错 / 校验未通过
  warn: () => playTones([
    { hz: 220, endHz: 165, dur: 0.12, at: 0, type: 'triangle', vol: 0.95 },
    { hz: 175, endHz: 145, dur: 0.13, at: 0.11, type: 'triangle', vol: 0.8 },
  ], 0.048),
  // 录屏快门
  rec: () => playTones([
    { hz: 1560, dur: 0.035, at: 0, type: 'square', vol: 0.45 },
    { hz: 1175, dur: 0.055, at: 0.04, type: 'sine', vol: 0.8 },
  ], 0.04),
  // 复现重复核销 Bug 警报
  bug: () => playTones([
    { hz: 680, dur: 0.08, at: 0, type: 'sawtooth', vol: 0.55 },
    { hz: 490, dur: 0.09, at: 0.095, type: 'sawtooth', vol: 0.55 },
    { hz: 680, dur: 0.11, at: 0.2, type: 'triangle', vol: 0.75 },
  ], 0.046),
  // 整环节完成和弦
  done: () => playTones([
    { hz: 523.25, dur: 0.11, at: 0, type: 'sine', vol: 0.85 },
    { hz: 659.25, dur: 0.12, at: 0.08, type: 'sine', vol: 0.9 },
    { hz: 783.99, dur: 0.13, at: 0.16, type: 'sine', vol: 0.95 },
    { hz: 1046.5, dur: 0.22, at: 0.24, type: 'sine', vol: 1 },
  ], 0.048),
}
