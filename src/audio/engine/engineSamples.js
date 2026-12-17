const BASE_URL = (import.meta.env?.BASE_URL || '/') + 'audio/engine/loops'

async function decode(ctx, path, signal) {
  try {
    const res = await fetch(`${BASE_URL}/${path}.ogg`, { signal })
    if (!res.ok || signal.aborted) return
    const bytes = await res.arrayBuffer()
    if (!signal.aborted) return await ctx.decodeAudioData(bytes)
  } catch { /* 缺档、取消或解码失败时继续使用合成声部。 */ }
}

// 每车保留已解码的槽位。stop 后同一实例可以只补齐缺项。
export function createSampleLoader(ctx, profile, buffers, onPops) {
  const ev = profile.kind === 'ev'
  const keys = ev
    ? [...profile.revHz.map((_, i) => `run_${i}`), 'avas']
    : profile.revHz.flatMap((_, i) => [`${i}_on`, `${i}_off`])
  const pops = new Map()
  const popIds = ev ? [] : [1, 2, 3]
  let controller, cancelled, loading
  const pendingPops = new Set()

  function load() {
    if (loading) return loading
    if (!controller) {
      controller = new AbortController()
      // decodeAudioData 无法中止。取消时解除各槽位的等待，迟到结果不得写入下一次点火。
      cancelled = new Promise(resolve => {
        controller.signal.addEventListener('abort', () => resolve(null), { once: true })
      })
    }
    const { signal } = controller
    const read = path => Promise.race([decode(ctx, path, signal), cancelled])
    const loops = keys.filter(key => !buffers.has(key)).map(async key => {
      const buffer = await read(`${profile.loopDir}/${key}`)
      if (buffer && !signal.aborted) buffers.set(key, buffer)
    })
    loading = Promise.all(loops).then(() => {
      if (signal.aborted) return false
      loading = null
      return keys.every(key => buffers.has(key))
    })
    // 燃油回火独立到达，任一段就绪即可使用，不参与主循环的完成条件。
    for (const n of popIds) {
      if (pops.has(n) || pendingPops.has(n)) continue
      pendingPops.add(n)
      read(`pops/pop${n}`).then(buffer => {
        if (signal.aborted) return
        pendingPops.delete(n)
        if (!buffer) return
        pops.set(n, buffer)
        onPops([...pops.values()])
      })
    }
    return loading
  }

  function cancel() {
    controller?.abort()
    pendingPops.clear()
    controller = cancelled = loading = null
  }

  return { load, cancel, missingPops: () => pops.size < popIds.length }
}
