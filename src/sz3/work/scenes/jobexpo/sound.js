// 轻量 WebAudio 合成音效（小音量，无外部资源，支持静音）

let ctx = null
let muted = false

function getCtx() {
  if (muted) return null
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext
  if (!AC) return null
  if (!ctx) {
    try {
      ctx = new AC()
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {})
  }
  return ctx
}

function tone({ freq = 520, endFreq = null, dur = 0.11, type = 'sine', vol = 0.07, delay = 0 }) {
  const c = getCtx()
  if (!c) return
  try {
    const t0 = c.currentTime + delay
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (endFreq != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur)
    }
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(gain)
    gain.connect(c.destination)
    osc.start(t0)
    osc.stop(t0 + dur + 0.02)
  } catch {
    // 浏览器限制音频上下文时静默忽略
  }
}

export function isMuted() {
  return muted
}

export function setMuted(v) {
  muted = Boolean(v)
}

export function playOk() {
  tone({ freq: 620, endFreq: 780, dur: 0.09, type: 'triangle', vol: 0.07 })
  tone({ freq: 930, dur: 0.1, type: 'sine', vol: 0.055, delay: 0.06 })
}

export function playPerfect() {
  tone({ freq: 587, dur: 0.09, type: 'triangle', vol: 0.07 })
  tone({ freq: 880, dur: 0.11, type: 'triangle', vol: 0.07, delay: 0.055 })
  tone({ freq: 1175, dur: 0.14, type: 'sine', vol: 0.055, delay: 0.11 })
}

export function playMiss() {
  tone({ freq: 230, endFreq: 165, dur: 0.16, type: 'sawtooth', vol: 0.045 })
}

export function playPick() {
  tone({ freq: 390, endFreq: 480, dur: 0.06, type: 'sine', vol: 0.055 })
}

export function playDrop() {
  tone({ freq: 190, endFreq: 120, dur: 0.09, type: 'triangle', vol: 0.08 })
  tone({ freq: 520, dur: 0.08, type: 'sine', vol: 0.055, delay: 0.05 })
}

export function playStageClear() {
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((f, i) => {
    tone({ freq: f, dur: 0.14, type: 'triangle', vol: 0.065, delay: i * 0.075 })
  })
}

export function playFinish() {
  const chord = [523.25, 659.25, 783.99, 987.77, 1046.5]
  chord.forEach((f, i) => {
    tone({ freq: f, dur: 0.24, type: 'triangle', vol: 0.06, delay: i * 0.07 })
  })
}
