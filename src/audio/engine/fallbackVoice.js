// ---- 合成兜底：实时生成点火脉冲串 ----
// 采样缺失时启用。用一个循环的脉冲串 buffer 太死板（不能变速），
// 这里用 ScriptProcessor 之外的现代做法：按点火频率驱动的 osc + 噪声不可行，
// 所以用「双层变速锯齿 osc（点火频率及其倍频）+ 整形失真 + 滤波」近似。
// 不为完美还原，只为保证每台车都有合理的声音。
export function buildFallbackVoice(ctx, profile, out) {
  const { rpm } = profile
  const cyl = profile.cylinders || 4
  const nodes = []
  const mk = (n) => { nodes.push(n); return n }

  const fireMul = cyl / 2 / 60 // 四冲程：每两转一缸点火一次
  const mkLayer = (mult, type, gainVal) => {
    const osc = mk(ctx.createOscillator())
    osc.type = type
    const g = mk(ctx.createGain())
    g.gain.value = gainVal
    osc.connect(g)
    return { osc, g, mult }
  }

  const electric = profile.kind === 'ev'
  // Keep the emergency oscillator under the sample bank's cabin noise.
  // A dry full-order tone sweeping above 4 kHz is fatiguing on headphones.
  const layers = electric
    ? [mkLayer(2 / 60, 'sine', .35),
       mkLayer((profile.synth.whineOrder || 12) / 240, 'triangle', .16)]
    : [mkLayer(fireMul, 'sawtooth', 0.5),
       mkLayer(fireMul * (profile.synth.order || 2), 'square', 0.2),
       mkLayer(fireMul * 2.02, 'sawtooth', 0.25)]

  // 失真
  const shaper = mk(ctx.createWaveShaper())
  const curve = new Float32Array(256)
  const k = profile.kind === 'ev' ? 1.2 : 2.5
  for (let i = 0; i < 256; i++) {
    const x = (i / 128) - 1
    curve[i] = Math.tanh(k * x)
  }
  shaper.curve = curve

  const lp = mk(ctx.createBiquadFilter())
  lp.type = 'lowpass'
  lp.frequency.value = 2400
  lp.Q.value = 1.2

  const hp = mk(ctx.createBiquadFilter())
  hp.type = 'highpass'
  hp.frequency.value = 120

  const mix = mk(ctx.createGain())
  mix.gain.value = electric ? 0 : 0.35
  const gate = mk(ctx.createGain())
  gate.gain.value = 1

  for (const l of layers) l.g.connect(shaper)
  shaper.connect(lp); lp.connect(hp); hp.connect(mix); mix.connect(gate); gate.connect(out)

  for (const l of layers) l.osc.start()

  function disconnect() {
    layers[0].osc.onended = null
    for (const n of nodes) n.disconnect()
  }

  return {
    nodes,
    fadeTo(samples, done) {
      // 两路独立增益做 120 ms 等功率交叉淡化。逐帧调音和断火不会改写这对包络。
      const now = ctx.currentTime
      const duration = 0.12
      gate.gain.setValueAtTime(1, now)
      samples.gain.setValueAtTime(0, now)
      for (let i = 1; i <= 8; i++) {
        const at = now + duration * i / 8
        const angle = Math.PI / 2 * i / 8
        gate.gain.linearRampToValueAtTime(i === 8 ? 0 : Math.cos(angle), at)
        samples.gain.linearRampToValueAtTime(Math.sin(angle), at)
      }
      layers[0].osc.onended = () => { disconnect(); done() }
      for (const l of layers) l.osc.stop(now + duration)
    },
    set(rpmNow, throttle, fast = false) {
      const t = ctx.currentTime
      for (const l of layers) {
        l.osc.frequency.setTargetAtTime(Math.max(20, rpmNow * l.mult), t, fast ? .01 : .03)
      }
      lp.frequency.setTargetAtTime(800 + rpmNow / rpm.redline * 5000, t, fast ? .014 : .05)
      const gain = electric ? Math.min(1, rpmNow / 800) * (.048 + throttle * .12) : .2 + throttle * .3
      mix.gain.setTargetAtTime(gain, t, fast ? .014 : .05)
    },
    stop() {
      for (const l of layers) { try { l.osc.stop() } catch { /* already stopped */ } }
      disconnect()
    },
  }
}
