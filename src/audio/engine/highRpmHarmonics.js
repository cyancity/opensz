// HighRpmHarmonics —— ICE 引擎高转附加层。
//
// 在原有分段采样之上叠加三层细微的高转细节，让高转不至于像"电子蜂鸣"：
//   1) 点火频率（rpm/60 * cylinders/2）的 ×2 / ×3 / ×4 谐波层，用随机相位的
//      PeriodicWave 而非纯正弦，各阶共用轻微的转速漂移。
//   2) 进气啸叫：循环白噪声 -> 高 Q 带通，中心随转速 2000 -> 5200Hz 扫频。
//   3) 气流带通噪声：循环白噪声 -> 宽带带通，中心随转速 900 -> 3200Hz。
// 所有节点/缓冲只在 create 时分配一次；update 仅调度 AudioParam，不新建对象。
// profile.kind !== 'ice' 时 createHighRpmHarmonics 返回 null。

const TAU_FREQ = 0.012
const TAU_GAIN = 0.05
const MASTER_SCALE = 0.3
const WHISTLE_SCALE = 0.9
const AIRFLOW_SCALE = 0.75

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v }

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function num(v, def, lo = -Infinity, hi = Infinity) {
  let n = NaN
  if (typeof v === 'number') n = v
  else if (typeof v === 'string' && v.trim() !== '') n = Number(v)
  if (!Number.isFinite(n)) return def
  return clamp(n, lo, hi)
}

function pair(v, def) {
  if (Array.isArray(v) && v.length >= 2) {
    const a = num(v[0], NaN, 20, 16000)
    const b = num(v[1], NaN, 20, 16000)
    if (Number.isFinite(a) && Number.isFinite(b)) return a <= b ? [a, b] : [b, a]
  }
  return def
}

function harmonicsOf(v, def) {
  const out = [def[0], def[1], def[2]]
  if (Array.isArray(v)) {
    for (let i = 0; i < 3; i++) {
      if (i < v.length) out[i] = num(v[i], def[i], 0, 2)
    }
  }
  return out
}

// 确定性伪随机（mulberry32），用来生成一次性的噪声缓冲与 PeriodicWave 相位。
function mulberry32(seed) {
  let a = seed >>> 0
  return function rand() {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function cylindersOf(profile) {
  const fromProfile = profile && profile.cylinders
  const fromSynth = profile && profile.synth && profile.synth.cylinders
  return num(fromProfile != null ? fromProfile : fromSynth, 4, 1, 16)
}

// 四冲程点火频率：每两转所有气缸各点火一次。
export function fireHzOf(profile, rpm) {
  const fire = num(rpm, 0, 0, 40000) / 60 * cylindersOf(profile) / 2
  return fire > 0 ? fire : 0
}

function makePeriodicWave(ctx, seed) {
  const rand = mulberry32(seed)
  const count = 7
  const real = new Float32Array(count + 1)
  const imag = new Float32Array(count + 1)
  for (let n = 1; n <= count; n++) {
    const mag = (1 / Math.pow(n, 1.25)) * (0.75 + rand() * 0.5)
    const phase = rand() * Math.PI * 2
    real[n] = mag * Math.cos(phase)
    imag[n] = mag * Math.sin(phase)
  }
  return ctx.createPeriodicWave(real, imag)
}

/**
 * @param {AudioContext|OfflineAudioContext} ctx
 * @param {object} profile profiles.js 的档案对象
 * @param {AudioNode} destination 输出目标（通常是 EngineSound.engineOut）
 * @returns {{update:Function, stop:Function}|null}
 */
export function createHighRpmHarmonics(ctx, profile, destination) {
  if (!profile || profile.kind !== 'ice') return null

  const hr = profile.highRpm && typeof profile.highRpm === 'object' ? profile.highRpm : {}
  const cfg = {
    whistle: num(hr.whistle, 0.55, 0, 2),
    resonance: num(hr.resonance, 0.5, 0, 1.5),
    airflow: num(hr.airflow, 0.6, 0, 2),
    jitter: clamp(num(hr.jitter, 0.02, 0.01, 0.03), 0.01, 0.03),
    whistleHz: pair(hr.whistleHz, [2000, 5200]),
    airflowHz: pair(hr.airflowHz, [900, 3200]),
    harmonics: harmonicsOf(hr.harmonics, [0.42, 0.28, 0.18]),
    gain: num(hr.gain, 1, 0, 2),
  }
  const redline = num(profile.rpm && profile.rpm.redline, 8000, 1000, 30000)
  const idle = num(profile.rpm && profile.rpm.idle, 900, 0, 20000)
  const startAt = num(ctx.currentTime, 0, 0, 1e9)

  const nodes = []
  const sources = []
  const mk = (node) => { nodes.push(node); return node }

  // 一次性 1.5s 白噪声缓冲，供进气啸叫与气流层共用。
  const sr = num(ctx.sampleRate, 44100, 8000, 192000)
  const bufLen = Math.max(1, Math.round(sr * 1.5))
  const noiseBuf = ctx.createBuffer(1, bufLen, sr)
  {
    const data = noiseBuf.getChannelData(0)
    const rand = mulberry32(0x51f15e)
    for (let i = 0; i < bufLen; i++) data[i] = rand() * 2 - 1
  }

  // 总线（幅度克制，避免叠加进 engineOut 后削波）。
  const master = mk(ctx.createGain())
  master.gain.value = MASTER_SCALE * cfg.gain
  master.connect(destination)

  // ---- 谐波层：×2 / ×3 / ×4 点火频率 ----
  const harmonicSum = mk(ctx.createGain())
  harmonicSum.gain.value = 1

  const resFilter = mk(ctx.createBiquadFilter())
  resFilter.type = 'peaking'
  resFilter.frequency.value = clamp(fireHzOf(profile, idle) * 3, 80, 10000)
  resFilter.Q.value = 1 + cfg.resonance * 3
  resFilter.gain.value = cfg.resonance * 4 // dB，共振峰
  harmonicSum.connect(resFilter)
  resFilter.connect(master)

  const mults = [2, 3, 4]
  const layers = []
  for (let i = 0; i < 3; i++) {
    const osc = mk(ctx.createOscillator())
    osc.setPeriodicWave(makePeriodicWave(ctx, 0xa11ce + i * 977))
    osc.frequency.value = Math.max(20, fireHzOf(profile, idle) * mults[i])
    const gain = mk(ctx.createGain())
    gain.gain.value = 0
    osc.connect(gain)
    gain.connect(harmonicSum)
    sources.push(osc)
    layers.push({ osc, gain, mult: mults[i] })
  }

  // ---- 进气啸叫：循环噪声 -> 高 Q 带通 ----
  const whistleSrc = mk(ctx.createBufferSource())
  whistleSrc.buffer = noiseBuf
  whistleSrc.loop = true
  const whistleBp = mk(ctx.createBiquadFilter())
  whistleBp.type = 'bandpass'
  whistleBp.frequency.value = cfg.whistleHz[0]
  whistleBp.Q.value = 8 + clamp(cfg.resonance, 0, 1) * 4
  const whistleGain = mk(ctx.createGain())
  whistleGain.gain.value = 0
  whistleSrc.connect(whistleBp)
  whistleBp.connect(whistleGain)
  whistleGain.connect(master)
  sources.push(whistleSrc)

  // ---- 气流带通噪声 ----
  const airflowSrc = mk(ctx.createBufferSource())
  airflowSrc.buffer = noiseBuf
  airflowSrc.loop = true
  const airflowBp = mk(ctx.createBiquadFilter())
  airflowBp.type = 'bandpass'
  airflowBp.frequency.value = cfg.airflowHz[0]
  airflowBp.Q.value = 1.5 + clamp(cfg.resonance / 1.5, 0, 1) * 1
  const airflowGain = mk(ctx.createGain())
  airflowGain.gain.value = 0
  airflowSrc.connect(airflowBp)
  airflowBp.connect(airflowGain)
  airflowGain.connect(master)
  sources.push(airflowSrc)

  for (const src of sources) src.start(startAt)

  let stopped = false
  let drift = 0
  const intake = profile.loopDir === 'gt3-arrow' ? .38 : .24

  function update(rpm, throttle, cut, now, attack = 0) {
    if (stopped) return
    const t = Number.isFinite(now) ? Math.max(0, now) : (Number.isFinite(ctx.currentTime) ? Math.max(0, ctx.currentTime) : 0)
    const rpmNow = num(rpm, 0, 0, 40000)
    const thr = clamp(num(throttle, 0, 0, 1), 0, 1)
    const cutNow = clamp(num(cut, 1, 0, 1), 0, 1)
    const ratio = clamp(rpmNow / redline, 0, 1)
    const fire = fireHzOf(profile, rpmNow)
    const thrFactor = 0.35 + 0.65 * thr
    const baseLevel = thrFactor * cutNow * .56
    const breath = clamp(attack, 0, 1) * thr

    // 谐波层：各层略错开进入点，随转速上扬增加增益；相位/频率逐帧微扰。
    drift += (Math.random() * 2 - 1 - drift) * .14
    const fundamental = fire * (1 + drift * cfg.jitter * .35)
    for (let i = 0; i < 3; i++) {
      const l = layers[i]
      const w = smoothstep(0.45 + i * 0.03, 0.95, ratio)
      const targetFreq = Math.max(20, fundamental * l.mult)
      l.osc.frequency.setTargetAtTime(targetFreq, t, TAU_FREQ)
      l.gain.gain.setTargetAtTime(cfg.harmonics[i] * w * baseLevel, t, TAU_GAIN)
    }
    resFilter.frequency.setTargetAtTime(clamp(fire * 3, 80, 10000), t, TAU_GAIN)

    // 进气啸叫：中心频率随转速扫频，增益只在高转段显著上扬并带随机微颤。
    const sweep = smoothstep(0.2, 1, ratio)
    const whistleHz = cfg.whistleHz[0] + (cfg.whistleHz[1] - cfg.whistleHz[0]) * sweep
    whistleBp.frequency.setTargetAtTime(whistleHz * (1 + (Math.random() * 2 - 1) * 0.004), t, TAU_GAIN)
    const whistleW = smoothstep(0.45, 0.95, ratio) * (0.45 + 0.55 * thr) * cutNow
    const flutter = 0.85 + Math.random() * 0.3
    whistleGain.gain.setTargetAtTime(cfg.whistle * whistleW * flutter * WHISTLE_SCALE, t, TAU_GAIN)

    // 气流带通噪声：宽带噪声随转速与油门上扬。
    const airflowHz = cfg.airflowHz[0] + (cfg.airflowHz[1] - cfg.airflowHz[0]) * ratio
    airflowBp.frequency.setTargetAtTime(airflowHz, t, TAU_GAIN)
    // A short intake rush on tip-in and clutch engagement. Reuse the broad
    // noise band below the whistle range, with less room as RPM rises.
    const air = smoothstep(0.4, 0.95, ratio) * (0.2 + 0.8 * thr)
    const airflowW = (air + (1 - air) * breath * intake) * cutNow
    airflowGain.gain.setTargetAtTime(cfg.airflow * airflowW * AIRFLOW_SCALE, t, breath > .06 ? .009 : TAU_GAIN)
  }

  function stop() {
    if (stopped) return
    stopped = true
    for (const src of sources) {
      try { src.stop() } catch { /* already stopped */ }
    }
    for (const node of nodes) {
      try { node.disconnect() } catch { /* already disconnected */ }
    }
  }

  return { update, stop }
}
