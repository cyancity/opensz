// 收油回落声效：排气咕噜（gurgle）+ 回火噼啪（crackle/pop）。
//
// 由 EngineSound 挂到引擎输出总线上使用。接口：
//   const coast = createCoastFx(ctx, profile, destination, popsBuffers)
//   coast.update(rpm, throttle, dt, now, rawRpm?) // 每帧调用，转速单位 rpm
//   coast.backfire                        // 本次点火独享的最近一次回火，时间为音频时钟秒
//   coast.setPops(buffers)                 // 可选：更新 pop 采样
//   coast.triggerGurgle(now)               // 可选：调试触发一次咕噜
//   coast.stop()                           // 停止并断开所有节点（可重复调用）
//
// 行为按缸数分档：
//   四缸（cylinders === 4）：密集咕噜 + 高密度离散噼啪，pop 播放速率偏高。
//   V12（cylinders >= 10 或 layout === 'v12'）：低频连续轰鸣为主，咕噜包络长且重叠，
//     pop 播放速率压低、间隔大，整体连贯。
//   其余（六缸等）：介于两者之间。
// profile.coast 可覆盖 { gain, gurgleHz, crackleGapMs, popPitch, continuous,
//                        rumbleGain, rumbleHz }。

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const rand = (lo, hi) => lo + Math.random() * (hi - lo)
const validRange = (v) => Array.isArray(v) && v.length >= 2 &&
  Number.isFinite(v[0]) && Number.isFinite(v[1]) && v[1] >= v[0]

const NOISE_SECONDS = 1.8
const MAX_EVENTS_PER_UPDATE = 3
const MAX_VOICES = 28
const MAX_GAIN_SCALE = 1.5

export function createCoastFx(ctx, profile, destination, popsBuffers = []) {
  if (!profile || profile.kind !== 'ice') return null
  if (!ctx || !destination) return null

  const cylinders = Number(profile.cylinders || profile.synth?.cylinders) || 6
  const isV12 = cylinders >= 10 || profile.layout === 'v12'
  const isFour = cylinders === 4
  const redline = Math.max(2000, Number(profile.rpm?.redline) || 8000)
  const minRpm = Math.max(1200, redline * 0.25)

  const ov = profile.coast || {}
  const popsCfg = profile.pops || {}
  const rawGain = ov.gain ?? popsCfg.gain ?? 0.65
  const gainScale = clamp(Number.isFinite(rawGain) ? rawGain : 0.65, 0.05, MAX_GAIN_SCALE)

  // 按缸数推导的缺省档位
  const cfg = isFour
    ? {
        pulseHz: [18, 35],
        crackleGapMs: [20, 55],
        popPitch: [0.95, 1.3],
        continuous: false,
        envMs: [45, 95],
        bandHz: [240, 700],
        q: 2.1,
        popFallbackHz: [700, 2400],
        rumbleGain: 0.18,
        rumbleHz: 170,
      }
    : isV12
      ? {
          pulseHz: [4, 8],
          crackleGapMs: [140, 320],
          popPitch: [0.45, 0.7],
          continuous: true,
          envMs: [200, 400],
          bandHz: [130, 340],
          q: 0.95,
          popFallbackHz: [180, 700],
          rumbleGain: 1.35,
          rumbleHz: 120,
        }
      : {
          pulseHz: [10, 20],
          crackleGapMs: [45, 110],
          popPitch: [0.75, 1.05],
          continuous: false,
          envMs: [70, 140],
          bandHz: [180, 560],
          q: 1.5,
          popFallbackHz: [450, 1700],
          rumbleGain: 0.22,
          rumbleHz: 160,
        }

  // profile.coast 覆盖项（gurgleHz 是咕噜带通中心频率范围，单位 Hz）
  if (validRange(ov.gurgleHz)) {
    cfg.bandHz = [clamp(ov.gurgleHz[0], 60, 1000), clamp(ov.gurgleHz[1], 60, 1000)]
    if (cfg.bandHz[1] < cfg.bandHz[0]) cfg.bandHz.reverse()
  }
  if (validRange(ov.crackleGapMs)) {
    cfg.crackleGapMs = [clamp(ov.crackleGapMs[0], 8, 3000), clamp(ov.crackleGapMs[1], 8, 3000)]
    if (cfg.crackleGapMs[1] < cfg.crackleGapMs[0]) cfg.crackleGapMs.reverse()
  }
  if (validRange(ov.popPitch)) {
    cfg.popPitch = [clamp(ov.popPitch[0], 0.25, 2), clamp(ov.popPitch[1], 0.25, 2)]
    if (cfg.popPitch[1] < cfg.popPitch[0]) cfg.popPitch.reverse()
  }
  if (typeof ov.continuous === 'boolean') cfg.continuous = ov.continuous
  if (Number.isFinite(ov.rumbleGain)) cfg.rumbleGain = clamp(ov.rumbleGain, 0, 2.5)
  if (Number.isFinite(ov.rumbleHz)) cfg.rumbleHz = clamp(ov.rumbleHz, 60, 400)
  if (validRange(ov.gurgleEnvMs)) {
    cfg.envMs = [clamp(ov.gurgleEnvMs[0], 15, 700), clamp(ov.gurgleEnvMs[1], 15, 700)]
    if (cfg.envMs[1] < cfg.envMs[0]) cfg.envMs.reverse()
  }

  // ---- 节点与共享噪声 buffer（只创建一次） ----
  const sampleRate = Math.max(8000, Number(ctx.sampleRate) || 44100)
  const noiseBuffer = ctx.createBuffer(1, Math.floor(sampleRate * NOISE_SECONDS), sampleRate)
  {
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const noiseDur = NOISE_SECONDS

  const master = ctx.createGain()
  master.gain.value = 0.85
  master.connect(destination)

  // 常驻低频轰鸣层：循环噪声 -> 高通 70Hz -> 低通 ~240Hz -> 增益
  let rumble = null
  if (cfg.continuous) {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer
    src.loop = true
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 80
    hp.Q.value = 0.7
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = cfg.rumbleHz * 1.5
    lp.Q.value = 0.8
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(hp)
    hp.connect(lp)
    lp.connect(gain)
    gain.connect(master)
    try { src.start() } catch { /* ignore */ }
    rumble = { src, hp, lp, gain }
  }

  let pops = Array.isArray(popsBuffers) ? popsBuffers.filter(Boolean) : []
  let stopped = false

  // 已调度的短节点：{ src, nodes: [] }
  const voices = new Set()

  function releaseVoice(entry) {
    if (!voices.has(entry)) return
    voices.delete(entry)
    for (let i = 0; i < entry.nodes.length; i++) {
      try { entry.nodes[i].disconnect() } catch { /* ignore */ }
    }
  }

  function trackVoice(src, nodes) {
    const entry = { src, nodes }
    voices.add(entry)
    src.onended = () => releaseVoice(entry)
    return entry
  }

  function startNoiseBurst(t, dur, centerHz, q, peak, attack) {
    if (voices.size >= MAX_VOICES) return false
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = centerHz
    bp.Q.value = q
    const g = ctx.createGain()
    const safePeak = clamp(peak, 0.0002, 0.5)
    const a = Math.min(attack, dur * 0.45)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(safePeak, t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(bp)
    bp.connect(g)
    g.connect(master)
    const offset = rand(0, Math.max(0, noiseDur - dur - 0.05))
    src.start(t, offset, dur + 0.02)
    trackVoice(src, [src, bp, g])
    return true
  }

  let rpmFactor = 0
  let voiceEnv = 0

  function scheduleGurgle(t, levelFactor) {
    const dur = rand(cfg.envMs[0], cfg.envMs[1]) / 1000
    const lo = cfg.bandHz[0]
    const hi = cfg.bandHz[1]
    // 在档案给定频段内随机取带通中心，随转速轻微上移，不越出频段
    const pos = clamp(0.12 + Math.random() * 0.72 + rpmFactor * 0.16, 0, 1)
    const center = lo + (hi - lo) * pos
    const attack = clamp(0.004 + dur * 0.08, 0.002, 0.035)
    const peak = (rand(0.2, 0.36) * gainScale * levelFactor * (0.82 + 0.18 * rpmFactor))
    return startNoiseBurst(t, dur, center, cfg.q, peak, attack)
  }

  function scheduleCrackle(t, levelFactor) {
    if (pops.length) {
      if (voices.size >= MAX_VOICES) return false
      const buf = pops[Math.floor(Math.random() * pops.length)]
      if (!buf || !(buf.duration > 0)) return scheduleFallbackCrackle(t, levelFactor)
      const rate = rand(cfg.popPitch[0], cfg.popPitch[1])
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = rate
      const g = ctx.createGain()
      const peak = clamp(rand(0.4, 0.65) * gainScale * levelFactor, 0.001, 0.62)
      const natural = buf.duration / rate
      const playDur = Math.min(natural, 0.42)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(peak, t + 0.0015)
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.02, playDur * 0.85))
      src.connect(g)
      g.connect(master)
      src.start(t)
      try { src.stop(t + playDur) } catch { /* ignore */ }
      trackVoice(src, [src, g])
      return true
    }
    return scheduleFallbackCrackle(t, levelFactor)
  }

  function scheduleFallbackCrackle(t, levelFactor) {
    const dur = isV12 ? rand(0.06, 0.15) : rand(0.025, 0.08)
    const center = rand(cfg.popFallbackHz[0], cfg.popFallbackHz[1])
    const peak = rand(0.22, 0.4) * gainScale * levelFactor
    return startNoiseBurst(t, dur, center, 1.2, peak, 0.0015)
  }

  // ---- 状态 ----
  let prevRpm = Number(profile.rpm?.idle) || 0
  let rateSmoothed = 0
  let active = false
  let holdTimer = 0
  let triggerTimer = 0
  let nextGurgle = 0
  let nextCrackle = 0
  let coastStarted = 0
  let armed = false
  const chance = Number.isFinite(popsCfg.chance) ? clamp(popsCfg.chance, 0, 1) : 0.5
  const backfire = { serial: 0, at: -Infinity, duration: 0, rpm: 0 }

  function scheduleInitial(now) {
    coastStarted = now
    const gHz = rand(cfg.pulseHz[0], cfg.pulseHz[1])
    nextGurgle = now + rand(0, Math.min(0.08, 1 / Math.max(1, gHz)))
    nextCrackle = now + rand(cfg.crackleGapMs[0], cfg.crackleGapMs[1]) / 1000
  }

  function update(rpm, throttle, dt, now, rawRpm = rpm) {
    if (stopped) return
    if (!Number.isFinite(rpm) || !Number.isFinite(throttle)) return
    const tNow = Number.isFinite(now) ? Math.max(0, now) : Math.max(0, ctx.currentTime || 0)
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0
    rpm = Math.max(0, rpm)
    if (step === 0) { prevRpm = rpm; return }

    // 平滑转速变化率（rpm/s）
    const rawRate = (rpm - prevRpm) / step
    prevRpm = rpm
    const rateAlpha = 1 - Math.exp(-step / 0.05)
    rateSmoothed += (rawRate - rateSmoothed) * rateAlpha
    rpmFactor = clamp((rpm - minRpm) / Math.max(1, redline - minRpm), 0, 1)

    const lowThrottle = throttle < 0.18
    const highEnough = rpm > minRpm
    const dropping = rateSmoothed < -220

    // 高转换挡或缓慢滑行时，平滑转速可能还在上升。只在真实收油边沿
    // 抽一次，不等待咕噜层激活，也不让后续密集的低声噼啪反复点火。
    const lift = armed && lowThrottle
    if (throttle >= 0.22) armed = true
    else if (lowThrottle) armed = false
    const fired = lift && Number.isFinite(rawRpm) && rawRpm > redline * 0.7 &&
      (!ctx.state || ctx.state === 'running') &&
      tNow >= backfire.at + backfire.duration && Math.random() < chance &&
      scheduleCrackle(tNow, 1)
    if (fired) {
      // 采样和合成共用同一成功分支，音源池满时不会空闪。
      backfire.at = tNow
      backfire.duration = rand(0.08, 0.15)
      backfire.rpm = rawRpm
      backfire.serial++
    }

    if (lowThrottle && dropping && highEnough) {
      triggerTimer += step
      if (!active && triggerTimer >= 0.05) {
        active = true
        holdTimer = 0
        scheduleInitial(tNow)
      }
    } else {
      triggerTimer = Math.max(0, triggerTimer - step * 2)
      if (active) {
        const keep = throttle < 0.22 && highEnough && rateSmoothed < -70
        if (!keep) {
          holdTimer += step
          if (throttle >= 0.22 || !highEnough || holdTimer > 0.18) {
            active = false
            holdTimer = 0
            triggerTimer = 0
          }
        } else {
          holdTimer = 0
        }
      }
    }

    const envTarget = active ? 1 : 0
    voiceEnv += (envTarget - voiceEnv) * (1 - Math.exp(-step / (active ? 0.06 : 0.13)))
    if (!active && voiceEnv < 0.0005) voiceEnv = 0

    // 连续低频轰鸣层：常驻循环源，每帧平滑切增益
    if (rumble) {
      const level = active ? (0.35 + 0.65 * voiceEnv) : voiceEnv * 0.5
      const target = clamp(cfg.rumbleGain * gainScale * level, 0, 2.2)
      try { rumble.gain.gain.setTargetAtTime(target, tNow, 0.11) } catch { /* ignore */ }
      const lpHz = clamp(cfg.rumbleHz + rpmFactor * 110, 120, 300)
      try { rumble.lp.frequency.setTargetAtTime(lpHz, tNow, 0.15) } catch { /* ignore */ }
    }

    if (!active) return

    triggerTimer = 0
    // A single sharp lift can light the exhaust. Subsequent burbles are
    // quieter and thin out as the engine coasts back to idle.
    const heat = Math.exp(-Math.max(0, tNow - coastStarted) / .63)
    const levelFactor = (.24 + .58 * voiceEnv) * (.14 + .61 * heat) * (.45 + .55 * rpmFactor)
    const t = tNow
    let events = fired ? 1 : 0

    while (events < MAX_EVENTS_PER_UPDATE && tNow >= nextGurgle) {
      if (scheduleGurgle(t, levelFactor)) events++
      const hz = rand(cfg.pulseHz[0], cfg.pulseHz[1])
      nextGurgle = tNow + (1 / Math.max(0.5, hz)) * rand(0.82, 1.18)
      if (events >= MAX_EVENTS_PER_UPDATE) break
    }

    while (events < MAX_EVENTS_PER_UPDATE && tNow >= nextCrackle) {
      if (heat > .09 && scheduleCrackle(t, levelFactor * (.36 + .64 * heat))) events++
      const gap = rand(cfg.crackleGapMs[0], cfg.crackleGapMs[1]) / 1000
      nextCrackle = tNow + gap * rand(1, 1.3) * (2.8 - 1.65 * heat)
      if (events >= MAX_EVENTS_PER_UPDATE) break
    }

    // 万一帧间隔很大，丢弃积压，避免下一次 update 补发一串
    if (tNow > nextGurgle + 0.5) nextGurgle = tNow + 1 / Math.max(0.5, (cfg.pulseHz[0] + cfg.pulseHz[1]) * 0.5)
    if (tNow > nextCrackle + 1.5) nextCrackle = tNow + (cfg.crackleGapMs[0] + cfg.crackleGapMs[1]) / 2000
  }

  function setPops(buffers) {
    pops = Array.isArray(buffers) ? buffers.filter(Boolean) : []
  }

  function triggerGurgle(now) {
    if (stopped) return
    const t = Number.isFinite(now) ? Math.max(0, now) : Math.max(0, ctx.currentTime || 0)
    scheduleGurgle(t, Math.max(0.6, 0.28 + 0.72 * voiceEnv))
  }

  function stop() {
    if (stopped) return
    stopped = true
    backfire.duration = 0
    active = false
    voiceEnv = 0
    for (const entry of Array.from(voices)) {
      try { entry.src.onended = null } catch { /* ignore */ }
      try { entry.src.stop() } catch { /* ignore */ }
      for (let i = 0; i < entry.nodes.length; i++) {
        try { entry.nodes[i].disconnect() } catch { /* ignore */ }
      }
      voices.delete(entry)
    }
    if (rumble) {
      try { rumble.src.stop() } catch { /* ignore */ }
      try { rumble.src.disconnect() } catch { /* ignore */ }
      try { rumble.hp.disconnect() } catch { /* ignore */ }
      try { rumble.lp.disconnect() } catch { /* ignore */ }
      try { rumble.gain.disconnect() } catch { /* ignore */ }
      rumble = null
    }
    try { master.disconnect() } catch { /* ignore */ }
  }

  return { setPops, update, triggerGurgle, stop, backfire }
}

export default createCoastFx
