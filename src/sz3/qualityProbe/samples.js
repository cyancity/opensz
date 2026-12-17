// Leaf module for renderers. No imports of gameplay, QA or React here.
// The live binding is only populated for the lifetime of an isolated QA session.
export let p0Sample = null

const modes = ['none', 'grey', 'black', 'dense']

// Inspect the actual point range of one vehicle, including the parked batch.
// The alpha coefficient is the one in VehicleSmoke's fragment shader, before
// per-fragment falloff, age fading and blending with the scene.
export function inspectPuffs(params, start, end) {
  if (!Number.isInteger(start) || !Number.isInteger(end) ||
      start < 0 || end < start || !(2 * end <= params?.length)) return
  let particles = 0, sparks = 0, mode = 0, ring
  for (let i = start; i < end; i++) {
    const value = params[2 * i + 1]
    if (value === -2) ring = params[2 * i]
    else if (value === -1) sparks++
    else if (value > 0) {
      particles++
      mode = value
    }
  }
  const result = { particles, sparks, smoke: modes[mode], opacity: mode ? .57 + .07 * mode : 0 }
  if (Number.isFinite(ring)) result.ring = ring
  return result
}

function select(source, keys) {
  const out = {}
  for (const key of keys) {
    const value = source?.[key]
    if (Number.isFinite(value) || typeof value === 'boolean' || typeof value === 'string') out[key] = value
  }
  return out
}

export function connectSamples() {
  const frames = new Map()
  let cameraCar, cameraMode, spawnNearestM, map, trialIcon, impact, pending, lastContactAt = 0
  const sink = {
    spawn(px, pz, walkers, active) {
      if (spawnNearestM !== undefined) return
      let distance = Infinity
      for (let i = 0; i < active; i++) {
        const n = walkers[i]
        if (n.placed) distance = Math.min(distance, Math.hypot(n.x - px, n.z - pz))
      }
      if (Number.isFinite(distance)) spawnNearestM = distance * 5
    },
    camera(v, mode) {
      cameraCar = v
      cameraMode = typeof mode === 'string' ? mode : undefined
    },
    trialIcon(drawn) {
      trialIcon = typeof drawn === 'boolean' ? drawn : undefined
    },
    map(stats) {
      map = select(stats, ['chunks', 'segments', 'labels', 'hatched'])
    },
    impact(event) {
      // A vibration / camera pulse alone is not evidence of a screen flash.
      impact = select(event, ['shakeMs', 'kind', 'strength', 'stopMs'])
      if (event?.fx === false) impact.fx = false
      const pulse = pending = impact
      queueMicrotask(() => { if (pending === pulse) pending = null })
    },
    flash() {
      // contact.js dispatches artFx.hit synchronously after impactFeedback.
      // A standalone flash must not reuse an older pulse's shake duration.
      impact = { ...pending, fx: true }
      pending = null
    },
    contact() {
      lastContactAt = Date.now()
    },
    beginSmoke(vehicles) {
      frames.clear()
      for (const v of vehicles) frames.set(v, { condition: v.condition })
    },
    smoke(v, params, start, end) {
      const frame = frames.get(v)
      if (frame) frame.stats = inspectPuffs(params, start, end)
    },
  }
  p0Sample = sink
  return {
    read() {
      const data = { lastContactAt }
      if (spawnNearestM !== undefined) data.spawnNearestM = spawnNearestM
      if (trialIcon !== undefined) data.trialIcon = trialIcon
      if (map) data.map = { ...map }
      if (impact) data.impact = { ...impact }
      return data
    },
    camera(v) { return v === cameraCar ? cameraMode : undefined },
    vehicle(v) {
      const frame = frames.get(v)
      if (!frame || frame.condition !== v.condition) return {}
      // No submitted points for this car in the last fleet batch.
      if (!('stats' in frame)) return { particles: 0, sparks: 0, smoke: 'none', opacity: 0 }
      return { ...frame.stats }
    },
    dispose() {
      frames.clear()
      cameraCar = null
      if (p0Sample === sink) p0Sample = null
    },
  }
}
