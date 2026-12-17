// 福田站迎宾 · WebAudio 轻音效合成（零外部资源，遵循游戏总音量与静音设置）。
import { getAudioCtx } from '../../../../audio/engine/sharedCtx.js'
import { audioBus, getAudioSettings } from '../../../../audio/mixer.js'

function getReadyBus() {
  const settings = getAudioSettings()
  if (settings.muted || !(settings.master > 0) || !(settings.ambient > 0)) return null
  try {
    const ctx = getAudioCtx()
    if (!ctx) return null
    return { ctx, bus: audioBus(ctx, 'ambient') }
  } catch {
    return null
  }
}

function playTone(hz, dur = 0.11, vol = 0.042, type = 'sine', delay = 0, slideTo = null) {
  const env = getReadyBus()
  if (!env) return false
  const { ctx, bus } = env
  try {
    const t = ctx.currentTime + 0.005 + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(hz, t)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.25))
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(gain)
    gain.connect(bus)
    osc.onended = () => {
      try { osc.disconnect(); gain.disconnect() } catch { /* detached */ }
    }
    osc.start(t)
    osc.stop(t + dur + 0.015)
    return true
  } catch {
    return false
  }
}

function playNoise(dur = 0.055, vol = 0.03, filterHz = 2200, delay = 0) {
  const env = getReadyBus()
  if (!env) return false
  const { ctx, bus } = env
  try {
    const len = Math.max(64, Math.floor(ctx.sampleRate * dur))
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = ctx.createBufferSource()
    src.buffer = buf
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = filterHz
    filter.Q.value = 1.4
    const gain = ctx.createGain()
    const t = ctx.currentTime + 0.005 + delay
    gain.gain.setValueAtTime(vol, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(bus)
    src.onended = () => {
      try { src.disconnect(); filter.disconnect(); gain.disconnect() } catch { /* detached */ }
    }
    src.start(t)
    return true
  } catch {
    return false
  }
}

// 翻动纸卡的清脆摩擦音
export function sfxFlip() {
  playNoise(0.05, 0.032, 2600)
  playTone(760, 0.045, 0.018, 'triangle', 0.01, 980)
}

// 轻微确认滴答
export function sfxTick() {
  playTone(920, 0.055, 0.028, 'sine', 0, 1120)
}

// 选中正确 / 通过检查：深圳地铁风格清亮双音
export function sfxCorrect() {
  playTone(880, 0.11, 0.042, 'sine', 0)
  playTone(1318.5, 0.16, 0.045, 'triangle', 0.075)
}

// 误选柔和低沉提示（不刺耳）
export function sfxWrong() {
  playTone(255, 0.11, 0.038, 'triangle', 0, 215)
  playTone(195, 0.13, 0.034, 'sine', 0.085, 175)
}

// 逐捆清点卡片：随序号轻轻上扬的翻卡 + 叮咚
export function sfxCount(stepIndex = 0) {
  const scale = [587.3, 659.3, 784, 880]
  const hz = scale[stepIndex % scale.length]
  playNoise(0.045, 0.028, 2900)
  playTone(hz, 0.1, 0.036, 'sine', 0.02)
}

// 签字落笔沙沙声（带节流避免高频触发）
let lastPenAt = 0
export function sfxPen() {
  const now = performance.now()
  if (now - lastPenAt < 110) return
  lastPenAt = now
  playNoise(0.032, 0.014, 3400)
}

// 盖红色交接印章：低频咚 + 清脆尾音
export function sfxStamp() {
  playTone(150, 0.12, 0.055, 'sine', 0, 68)
  playNoise(0.04, 0.03, 1400, 0.01)
  playTone(1046.5, 0.16, 0.038, 'triangle', 0.07)
}

// 环节完成三和弦
export function sfxComplete() {
  playTone(523.25, 0.13, 0.038, 'sine', 0)
  playTone(659.25, 0.14, 0.04, 'sine', 0.08)
  playTone(783.99, 0.16, 0.042, 'triangle', 0.16)
  playTone(1046.5, 0.24, 0.045, 'sine', 0.24)
}
