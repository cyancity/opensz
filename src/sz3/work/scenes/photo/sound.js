// 商铺产品拍摄 · 轻量 WebAudio 合成音效（不加载任何外部音频）
// 走项目共享环境音总线，自动遵循主音量与静音设置。
import { getAudioCtx } from '../../../../audio/engine/sharedCtx.js'
import { audioBus, getAudioSettings } from '../../../../audio/mixer.js'

function getDest() {
  const settings = getAudioSettings()
  if (settings.muted || !(settings.master > 0) || !(settings.ambient > 0)) return null
  try {
    const ctx = getAudioCtx()
    if (!ctx) return null
    return { ctx, dest: audioBus(ctx, 'ambient') }
  } catch {
    return null
  }
}

function tone(freq, dur, vol = 0.05, type = 'sine', delay = 0, slideTo = null) {
  const pair = getDest()
  if (!pair) return
  const { ctx, dest } = pair
  try {
    const t0 = ctx.currentTime + 0.005 + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.012, dur * 0.3))
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(gain)
    gain.connect(dest)
    osc.onended = () => {
      osc.onended = null
      try { osc.disconnect(); gain.disconnect() } catch { /* detached */ }
    }
    osc.start(t0)
    osc.stop(t0 + dur + 0.02)
  } catch { /* silent fallback */ }
}

function noiseBurst(dur = 0.045, vol = 0.045, hp = 1200, delay = 0) {
  const pair = getDest()
  if (!pair) return
  const { ctx, dest } = pair
  try {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const ch = buf.getChannelData(0)
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.38))
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = hp
    const gain = ctx.createGain()
    const t0 = ctx.currentTime + 0.005 + delay
    gain.gain.setValueAtTime(vol, t0)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(dest)
    src.onended = () => {
      src.onended = null
      try { src.disconnect(); filter.disconnect(); gain.disconnect() } catch { /* detached */ }
    }
    src.start(t0)
    src.stop(t0 + dur + 0.01)
  } catch { /* silent fallback */ }
}

export function playTap() {
  tone(820, 0.045, 0.032, 'triangle', 0, 620)
}

export function playCheck() {
  tone(660, 0.065, 0.038, 'sine', 0)
  tone(988, 0.09, 0.042, 'sine', 0.055)
}

export function playErr() {
  tone(260, 0.09, 0.045, 'triangle', 0, 210)
  tone(205, 0.12, 0.042, 'triangle', 0.095, 175)
}

export function playFocus() {
  tone(1760, 0.045, 0.035, 'sine', 0)
  tone(2093, 0.065, 0.038, 'sine', 0.06)
}

export function playShutter() {
  // 机械反光板 + 快门帘幕「咔嚓」
  tone(175, 0.045, 0.065, 'triangle', 0, 88)
  noiseBurst(0.04, 0.055, 1800, 0.005)
  noiseBurst(0.05, 0.048, 2600, 0.065)
  tone(145, 0.04, 0.045, 'triangle', 0.068, 95)
}

export function playStamp() {
  // 木印章盖在纸上的低沉「咚」
  tone(160, 0.11, 0.075, 'sine', 0, 64)
  noiseBurst(0.035, 0.04, 700, 0.008)
  tone(523, 0.14, 0.038, 'triangle', 0.14)
  tone(784, 0.18, 0.042, 'sine', 0.22)
}

export function playCash() {
  // 选片结算成功轻和弦
  tone(587, 0.1, 0.04, 'sine', 0)
  tone(880, 0.11, 0.042, 'sine', 0.08)
  tone(1175, 0.2, 0.046, 'sine', 0.16)
}
