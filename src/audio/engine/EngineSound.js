// Web Audio 引擎声。共享 AudioContext，load() 可与 start() 并行，先合成再淡入录音。
// 每帧物理更新后调用 update() 和可选的 setPosition()，下车 stop()。
// 开油与收油各自按转速交叉淡化。采样、合成和高转层共用点火增益，回火独立。
// profiles.js 将车型映射到循环采样。部分采样混入获授权的实车录音，
// 其余由程序合成。录音来源、加工与许可见 public/audio/engine/CREDITS.md。

import { ENGINE_PROFILES, getEngineProfile } from './profiles.js'
import { createHighRpmHarmonics } from './highRpmHarmonics.js'
import { createCoastFx } from './coastFx.js'
import { createDriveLayers,combustionLevel } from './driveLayers.js'
import { createSampleLoader } from './engineSamples.js'
import { buildFallbackVoice } from './fallbackVoice.js'
import { cancelPulse, ignitionLevel, shiftTime } from './launchPulse.js'

// ---- 工具 ----

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v }

function setSlotParam(param, value, now, tau, prime) {
  if (prime) param.value = value
  else param.setTargetAtTime(value, now, tau)
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

// 分段交叉淡化权重：rpm 位于 revHz[i]..revHz[i+1] 之间时，返回 [i, i+1, t]。
function bandAt(revHz, rpm) {
  if (rpm <= revHz[0]) return [0, 0, 0]
  const last = revHz.length - 1
  if (rpm >= revHz[last]) return [last, last, 0]
  for (let i = 0; i < last; i++) {
    if (rpm < revHz[i + 1]) {
      return [i, i + 1, (rpm - revHz[i]) / (revHz[i + 1] - revHz[i])]
    }
  }
  return [last, last, 0]
}

// 只在相邻采样都能跟随目标音高时混合。可达范围有空档时选音程误差较小的一层，
// 仍由 GainNode 平滑交接。原来的等权点若可达则保持不变。
function iceBlend(low, high, rpm, bend) {
  if (low === high) return 0
  const start = Math.max(low, high * (1 - bend))
  const end = Math.min(high, low * (1 + bend))
  if (start >= end) return rpm < Math.sqrt(start * end) ? 0 : 1
  const mid = (low + high) / 2
  if (mid <= start || mid >= end) return clamp((rpm - start) / (end - start), 0, 1)
  return rpm < mid
    ? 0.5 * clamp((rpm - start) / (mid - start), 0, 1)
    : 0.5 + 0.5 * clamp((rpm - mid) / (end - mid), 0, 1)
}

// ---- 主类 ----

export class EngineSound {
  /**
   * @param {AudioContext} ctx
   * @param {string} profileId profiles.js 里的 id（与车模型 sound 字段一致）
   * @param {object} [opts]
   * @param {boolean} [opts.positional=true] 启用 3D 定位（PannerNode）
   * @param {AudioNode} [opts.destination] 输出目标，默认 ctx.destination
   */
  constructor(ctx, profileId, opts = {}) {
    if (!ctx) throw new Error('EngineSound: AudioContext required')
    this.ctx = ctx
    this.profile = getEngineProfile(profileId)
    if (!this.profile) {
      console.warn(`EngineSound: unknown profile "${profileId}", falling back to fit-spoon`)
      this.profile = ENGINE_PROFILES['fit-spoon']
    }
    this.id = profileId
    // Reserve headroom for the intake and gear transient over the loudest loop.
    this._outputGain = (this.profile.gain || 1) * (this.profile.kind === 'ice' ? .8 : 1)

    // 输出链：engineOut -> (panner?) -> destination
    this.destination = opts.destination || ctx.destination
    this.engineOut = ctx.createGain()
    this.engineOut.gain.value = 0
    this.ambient = opts.ambient
    this._ignition = ctx.createGain()
    this._ignition.connect(this.engineOut)
    if (opts.positional !== false) {
      this.panner = ctx.createPanner()
      this.panner.panningModel = 'HRTF'
      this.panner.distanceModel = 'inverse'
      this.panner.refDistance = 8
      this.panner.maxDistance = 500
      this.panner.rolloffFactor = 1.2
      this.engineOut.connect(this.panner)
      this.panner.connect(this.destination)
    } else {
      this.panner = null
      this.engineOut.connect(this.destination)
    }

    // 状态
    this.started = false
    this.running = false // 引擎点火与否（引擎声输出）
    this.slots = new Map() // key -> { src, gain, kind, idx }
    this.buffers = new Map()
    this.popsBuffers = []
    this._loader = createSampleLoader(ctx, this.profile, this.buffers, buffers => {
      this.popsBuffers = buffers
      this._coastFx?.setPops(buffers)
    })
    this.fallback = null
    this.useSamples = false

    this.rpm = this.profile.rpm.idle
    this.throttle = 0
    this.speed = 0
    this.gear = 1
    this._prevGear = 1
    this._shiftTimer = 0
    this._popTimer = 0
    this._lastT = 0
    this._smoothedRpm = this.rpm
    this._popGain = ctx.createGain()
    this._popGain.gain.value = this.profile.pops?.gain ?? 0.7
    this._popGain.connect(this.engineOut)
    // 高转谐波/进气啸叫/气流噪声层 与 收油咕噜/回火层（ICE 专用，EV 返回 null）
    this._highRpmFx = null
    this._coastFx = null
    this._sampleJitter = 0

    this.volume = 1
  }

  /** 只等待主循环，回火可在点火后逐段补齐。 */
  async load() {
    if (this._disposed) return this
    this._resumeLoad = false
    const job = this._loader.load()
    this._loadJob = job
    const ready = await job
    if (this._loadJob !== job || !ready) return this
    this.useSamples = true
    if (this.started && this.fallback) {
      this._sampleBus = this.ctx.createGain()
      this._sampleBus.gain.value = 0
      this._sampleBus.connect(this._ignition)
      this._startSampleSlots(this._sampleBus)
      const now = this.ctx.currentTime
      const { rpm, throttle, speed, load } = this._voice
      const ev = this.profile.kind === 'ev'
      if (ev) this._updateEv(now, rpm, throttle, speed, 1, true)
      else this._updateIce(now, rpm, throttle, load, 0, true)
      const fading = this._fading = this.fallback
      fading.fadeTo(this._sampleBus, () => {
        if (this._fading === fading) this._fading = null
      })
      this.fallback = null
    }
    return this
  }

  setPosition(x, y, z) {
    if (!this.panner) return
    const p = this.panner.positionX
    const t = this.ctx.currentTime
    if (p && typeof p.setTargetAtTime === 'function') {
      this.panner.positionX.setTargetAtTime(x, t, 0.02)
      this.panner.positionY.setTargetAtTime(y, t, 0.02)
      this.panner.positionZ.setTargetAtTime(z, t, 0.02)
    } else if (this.panner.setPosition) {
      this.panner.setPosition(x, y, z)
    }
  }

  /** 连接 three.js AudioListener 时也可以直接把 panner 暴露出去 */
  get outputNode() { return this.panner || this.engineOut }

  /** 点火：启动循环声部。 */
  start() {
    if (this.started || this._disposed) return
    if (this._resumeLoad) this.load()
    this.started = true
    this.running = true
    this._shiftTimer=0
    this._attack=0
    this._launching=false
    this.throttle=0
    this._prevGear=0
    this._lastT=0
    this._smoothedRpm=this.profile.rpm.idle
    this._ignition.gain.value=1
    this._driveLayers=createDriveLayers(this.ctx,this.profile,this.engineOut,this.ambient)
    if (this.useSamples) this._startSampleSlots()
    else {
      this._voice = { rpm: this.profile.rpm.idle, throttle: 0, speed: 0, load: 1 }
      this.fallback = buildFallbackVoice(this.ctx, this.profile, this._ignition)
    }
    this._highRpmFx = createHighRpmHarmonics(this.ctx, this.profile, this._ignition)
    this._coastFx = createCoastFx(this.ctx, this.profile, this.engineOut, this.popsBuffers)
    const t = this.ctx.currentTime
    this.engineOut.gain.cancelScheduledValues(t)
    this.engineOut.gain.setTargetAtTime(this.volume * this._outputGain, t, this._highRpmFx ? .035 : .4)
  }

  stop() {
    if (this._loadJob) {
      this._resumeLoad = !this.useSamples || this._loader.missingPops()
      this._loadJob = null
      this._loader.cancel()
    }
    if (!this.started) return
    const t = this.ctx.currentTime
    cancelPulse(this,t)
    this.engineOut.gain.setTargetAtTime(0, t, 0.25)
    this.running = false
    this._driveLayers?.stop()
    this._driveLayers=null
    // 延迟真正停止，给淡出留时间。快照当前声部：之后重新点火创建的是新对象，
    // 快照里的旧声部到期一定被清理，不会误杀新声部。
    const slots = [...this.slots.values()]
    const fallback = this.fallback || this._fading
    const sampleBus = this._sampleBus
    const highRpmFx = this._highRpmFx
    const coastFx = this._coastFx
    setTimeout(() => {
      for (const s of slots) { try { s.src.stop() } catch { /* noop */ } s.src.disconnect(); s.gain.disconnect() }
      sampleBus?.disconnect()
      if (fallback) fallback.stop()
      if (highRpmFx) highRpmFx.stop()
      if (coastFx) coastFx.stop()
    }, 1200)
    this.slots.clear()
    this._sampleBus = this._fading = null
    this.fallback = null
    this._highRpmFx = null
    this._coastFx = null
    this._sampleJitter = 0
    this.started = false
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 2)
    if (this.running) {
      this.engineOut.gain.setTargetAtTime(this.volume * this._outputGain, this.ctx.currentTime, 0.1)
    }
  }

  _startSampleSlots(out = this._ignition) {
    const p = this.profile
    const mkSlot = (key, kind, idx) => {
      const buf = this.buffers.get(key)
      if (!buf) return
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      src.loop = true
      // Both banks are crossfaded at the full-file seam offline.
      // Trimming either end skips that blend and jumps to a different phase.
      src.loopStart = 0
      src.loopEnd = buf.duration
      const gain = this.ctx.createGain()
      gain.gain.value = 0
      src.connect(gain)
      gain.connect(out)
      src.start()
      this.slots.set(key, { src, gain, kind, idx, baseDur: buf.duration })
    }
    if (p.kind === 'ev') {
      p.revHz.forEach((_, i) => mkSlot(`run_${i}`, 'run', i))
      mkSlot('avas', 'avas', -1)
    } else {
      p.revHz.forEach((_, i) => {
        mkSlot(`${i}_on`, 'on', i)
        mkSlot(`${i}_off`, 'off', i)
      })
    }
  }

  /**
   * 每帧调用。
   * @param {object} s
   * @param {number} s.rpm      发动机转速
   * @param {number} s.throttle 油门 0..1（0=收油滑行）
   * @param {number} s.speed    车速 km/h（EV 行人提示音用）
   * @param {number} s.gear     当前挡位（变化时触发换挡断油）；升挡传比原来大的值
   * @param {number} [s.shiftLeft] 换挡剩余秒数
   * @param {number} [s.launchHold] 双踏板秒数，0.42 秒起按 launchPhase 断火
   * @param {number} [s.launchPhase] 8 Hz 相位 [0,1)，跨过 READY 时保持连续
   * @param {boolean} [s.launchReady] 蓄力满 2 秒
   * @param {number} [s.launchDrive] 松刹后弹射剩余秒数
   * @param {number} [s.dt]     距上一帧的秒数；不传则按 AudioContext 时钟推算
   */
  update({ rpm, throttle = 0, speed = 0, gear = 1, limp = false, shiftLeft,
    launchReady=false, launchHold, launchPhase, launchDrive=0, coldStart=0, dt } = {}) {
    const p = this.profile
    const now = this.ctx.currentTime
    if (dt == null) dt = this._lastT ? now - this._lastT : 0.016
    this._lastT = now
    rpm = clamp(rpm ?? p.rpm.idle, 0, p.rpm.redline * 1.05)
    throttle = clamp(throttle, 0, 1)
    const opening = throttle - this.throttle
    this.rpm = rpm
    this.throttle = throttle
    this.speed = speed

    if (!this.running) { this.gear = gear; return }

    const shift=p.shift&&gear>0&&this._prevGear>0?Math.sign(gear-this._prevGear):0
    const wasCut=this._shiftTimer>0
    this._shiftTimer=shiftTime(this,shift,gear,shiftLeft,dt)
    const cutting=this._shiftTimer>0
    this._driveLayers?.update(rpm,speed,throttle,shift,now,dt)
    this._prevGear = gear
    this.gear = gear
    const ice=p.kind==='ice'
    const level=ice?combustionLevel(rpm/p.rpm.redline,throttle,limp,now):1
    const canLaunch=ice&&!limp&&throttle>.8&&gear===1&&!shift&&!cutting
    const launching=canLaunch&&launchDrive>0
    const staging=canLaunch&&!launching&&Math.abs(speed)<1&&(launchHold==null?launchReady:launchHold>0)
    const pulsing=staging&&(launchHold==null?launchReady:launchHold>=.42)
    const legacy=pulsing&&launchReady&&launchPhase==null
    const phase=pulsing&&Number.isFinite(launchPhase)&&launchPhase>=0&&launchPhase<1?launchPhase:null
    const beat=legacy?Math.sin(now*2*Math.PI*5.3):0
    const target = legacy ? .36 + .64 * smoothstep(-.65, .25, beat) : level
    ignitionLevel(this, now, target, phase, this._shiftTimer)
    // Keep the on-load recording spinning during cuts. The clutch taking
    // load restores full level and opens the intake, without pitching up twice.
    const load = staging ? .76 : 1
    const engaged=(launching&&!this._launching)||(wasCut&&!cutting&&gear>0&&!shift)
    this._launching=launching
    this._attack = ice && !cutting && !limp
      ? Math.max(engaged ? throttle : 0, opening, this._attack * Math.exp(-dt / .085)) : 0
    this._fast=ice&&(staging||launching||cutting||shift!==0||this._attack>.06)
    if(shift<0)rpm=Math.min(p.rpm.redline,rpm*1.045)
    if(limp)rpm*=1+.035*Math.sin(now*46)
    if(legacy)rpm*=.983+.017*beat
    if(coldStart>0&&p.kind==='ice'&&speed<1&&!launchReady)throttle=Math.max(throttle,.19*coldStart)

    // rpm 平滑，避免爆音
    this._smoothedRpm += (rpm - this._smoothedRpm) * Math.min(1, dt * (this._fast?64:14))

    // 附加层：高转谐波/啸叫/气流 + 收油咕噜/回火
    if (this._highRpmFx) this._highRpmFx.update(this._smoothedRpm, throttle, load, now, this._attack)
    if (this._coastFx) this._coastFx.update(this._smoothedRpm, throttle, dt, now, this.rpm)

    if (this.fallback) {
      // 保存已应用补油、跛行、弹射和冷启动的输入。接续时不重放换挡或回火事件。
      if (this._voice) {
        this._voice.rpm = rpm
        this._voice.throttle = throttle
        this._voice.speed = speed
        this._voice.load = load
      }
      this.fallback.set(this._smoothedRpm, throttle * load, this._fast)
      if (!this._coastFx) this._updatePops(rpm, throttle, dt, now)
      return
    }
    if (!this.useSamples) return

    this._fading?.set(this._smoothedRpm, throttle * load, this._fast)
    if (!ice) this._updateEv(now, rpm, throttle, speed, 1)
    else this._updateIce(now, rpm, throttle, load, dt)

    // 收油放炮由 CoastFx 统一调度（四缸密集 / V12 低沉连续），避免两套随机爆裂叠加过响
    if (!this._coastFx) this._updatePops(rpm, throttle, dt, now)
  }

  _updateIce(now, rpm, throttle, load, dt = 0.016, prime = false) {
    const p = this.profile
    const [lo, hi] = bandAt(p.revHz, rpm)
    const gt3 = p.loopDir === 'gt3-arrow'
    const onAmt = smoothstep(.02, gt3 ? .19 : .28, throttle)
    const gainTime = this._fast ? (gt3 ? .009 : .014) : .032
    const rateTime = this._fast ? (gt3 ? .007 : .011) : .024
    const vtecMult = p.vtec ? 1 + (p.synth.vtecBoost - 1) * smoothstep(p.vtec.rpm - 300, p.vtec.rpm + 400, rpm) : 1
    // 录音已有机械起伏，额外的高转漂移只取车型微扰量的 35%。
    const jitterAmt = clamp(p.highRpm?.jitter ?? 0.02, 0.01, 0.03)
    const hiWeight = smoothstep(0.45, 0.95, rpm / p.rpm.redline)
    this._sampleJitter += ((Math.random() * 2 - 1) - this._sampleJitter) * Math.min(1, dt * 18)
    const timingJit = 1 + this._sampleJitter * jitterAmt * hiWeight * .35
    const t = iceBlend(p.revHz[lo], p.revHz[hi], rpm * timingJit, p.pitchBend)

    for (const slot of this.slots.values()) {
      // 段权重
      let bandW = 0
      if (slot.idx === lo && slot.idx === hi) bandW = 1
      else if (slot.idx === lo) bandW = 1 - t
      else if (slot.idx === hi) bandW = t
      const stateW = slot.kind === 'on' ? onAmt : 1 - onAmt
      const vol = (p.volByBand?.[slot.idx] ?? 1) * vtecMult
      const target = clamp(bandW * stateW * vol * load, 0, 1.2)
      setSlotParam(slot.gain.gain, target, now, gainTime, prime)

      // 音高：段内 playbackRate = rpm / revHz[idx]，用 pitchBend 限制范围，叠加高转微扰
      const anchor = p.revHz[slot.idx]
      const bend = clamp((rpm / anchor) * timingJit, 1 - p.pitchBend, 1 + p.pitchBend)
      setSlotParam(slot.src.playbackRate, bend, now, rateTime, prime)
    }
  }

  _updateEv(now, rpm, throttle, speed, shiftCut, prime = false) {
    const p = this.profile
    const [lo, hi, t] = bandAt(p.revHz, Math.max(rpm, 1))
    // At a stop a quiet cabin bed remains. Wake the rotor as the car
    // rolls, including in reverse. The powertrain reports km/h here.
    const kph = Number.isFinite(speed) ? Math.abs(speed) : 0
    const rolling = smoothstep(0, 9, kph)
    const level = rolling * (.35 + throttle * .65) * shiftCut
    for (const slot of this.slots.values()) {
      if (slot.kind === 'avas') {
        const avas = p.avas
        const target = Math.max(0, 1 - kph / avas.maxSpeed) * avas.gain * shiftCut * (.26 + .74 * rolling)
        setSlotParam(slot.gain.gain, target, now, 0.1, prime)
        setSlotParam(slot.src.playbackRate, 1, now, 0.1, prime)
        continue
      }
      let bandW = 0
      if (slot.idx === lo && slot.idx === hi) bandW = 1
      else if (slot.idx === lo) bandW = 1 - t
      else if (slot.idx === hi) bandW = t
      // Independent noise recordings blend at constant power.
      const target = Math.sqrt(bandW) * level
      setSlotParam(slot.gain.gain, target, now, 0.05, prime)
      const anchor = p.revHz[slot.idx]
      const bend = clamp(rpm / anchor, .44, 1 + p.pitchBend)
      setSlotParam(slot.src.playbackRate, bend, now, 0.05, prime)
    }
  }

  _updatePops(rpm, throttle, dt, now) {
    const p = this.profile
    const pops = p.pops
    if (!pops || !this.popsBuffers.length || p.kind === 'ev') return
    this._popTimer -= dt
    if (this._popTimer > 0) return

    // 收油 + 中高转才放炮
    const coasting = throttle < 0.15
    const hotEnough = rpm > pops.minRpm
    if (!coasting || !hotEnough) { this._popTimer = 0.1; return }

    // 转速越高概率越大；aggression 调整体密度
    const revFactor = clamp((rpm - pops.minRpm) / (p.rpm.redline - pops.minRpm), 0, 1)
    if (Math.random() > pops.chance * (0.4 + revFactor * 0.6)) {
      this._popTimer = 0.15 + Math.random() * 0.25
      return
    }

    // 触发一发放炮连发
    const [minN, maxN] = pops.burst
    const count = minN + Math.floor(Math.random() * (maxN - minN + 1))
    let at = now + 0.02
    for (let i = 0; i < count; i++) {
      const buf = this.popsBuffers[Math.floor(Math.random() * this.popsBuffers.length)]
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = 0.9 + Math.random() * 0.25
      const g = this.ctx.createGain()
      g.gain.value = (0.5 + Math.random() * 0.5) * pops.gain * pops.aggression
      src.connect(g)
      g.connect(this.engineOut)
      src.start(at)
      src.onended = () => { src.disconnect(); g.disconnect() }
      at += 0.03 + Math.random() * 0.09
    }
    this._popTimer = Math.max(0.2, (at - now) + Math.random() * 0.5 / pops.aggression)
  }

  /** 手动触发一发放炮（调试/试听页用）。 */
  triggerPop() {
    if (!this.popsBuffers.length) return
    const buf = this.popsBuffers[Math.floor(Math.random() * this.popsBuffers.length)]
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.connect(this._popGain)
    src.start()
    src.onended = () => src.disconnect()
  }

  dispose() {
    if (this._disposed) return
    this._disposed = true
    this.stop()
    this.buffers.clear()
    this.popsBuffers = []
    this._loader = null
    setTimeout(() => {
      this.engineOut.disconnect()
      if (this.panner) this.panner.disconnect()
      this._popGain.disconnect()
    }, 1400)
  }
}

export default EngineSound
