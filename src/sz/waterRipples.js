// 这三层波纹叠在 Canvas 原有的竖向渐变上，交给 Uint8ClampedArray 舍入。
const layers = [
  { freq: 0.055, amp: 9, alpha: 0.16, phase: 0 },
  { freq: 0.023, amp: 16, alpha: 0.10, phase: 2.1 },
  { freq: 0.11, amp: 5, alpha: 0.12, phase: 4.4 },
]

export function addWaterRipples(data, size) {
  // 偏移只随列变化。保留 JS Number 的双精度和原来的运算顺序。
  const count = layers.length
  const offsets = new Float64Array(size * count)
  for (let x = 0; x < size; x++) {
    for (let j = 0; j < count; j++) {
      const layer = layers[j]
      offsets[x * count + j] = Math.sin(x * layer.freq + layer.phase) * layer.amp
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let hi = 0
      for (let j = 0; j < count; j++) {
        const band = Math.abs(Math.sin((y + offsets[x * count + j]) * 0.55))
        hi += Math.max(0, 1 - band * 3.2) * layers[j].alpha * 255 * 0.55
      }
      const i = (y * size + x) * 4
      const add = Math.min(70, hi)
      data[i] += add * 0.55
      data[i + 1] += add * 0.85
      data[i + 2] += add
    }
  }
}
