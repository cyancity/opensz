import React, { useEffect, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

// Enable with ?perf=1 in the URL
export const PERF_ON = new URLSearchParams(location.search).get('perf') === '1'

// ---------------------------------------------------------------------------
// Tiny module-level store: plain object + subscriber Set. Written ~4x/sec by
// PerfProbe (never from React state), read by PerfHud + window.__perf.
// ---------------------------------------------------------------------------
const store = {
  fps: 0,
  frameMs: 0,
  p50: 0,
  p95: 0,
  drawCalls: 0,
  triangles: 0,
  textures: 0,
  geometries: 0,
  heapMB: 0,
  dpr: 1,
}
const subs = new Set()

function publish() {
  // expose latest numbers for devtools reading
  window.__perf = { ...store }
  for (const fn of subs) fn()
}

const RING_SIZE = 120

// Sorted-copy scratch buffer reused across publishes (no per-frame allocation;
// the one sort per publish is 120 elements, 4x/sec — negligible).
const sortScratch = new Float32Array(RING_SIZE)

function PerfProbeInner() {
  const gl = useThree((s) => s.gl)

  useEffect(() => {
    // EffectComposer renders multiple passes per frame; with autoReset=true the
    // counters would only ever reflect the LAST pass. Turn autoReset off and
    // reset manually at frame start so we count the WHOLE frame.
    gl.info.autoReset = false
    return () => {
      gl.info.autoReset = true
    }
  }, [gl])

  useEffect(() => {
    // Mutable sampling state kept in refs-ish module closure per mount.
    // No allocations inside useFrame.
    state.ring = state.ring || new Float32Array(RING_SIZE)
    state.idx = 0
    state.count = 0
    state.lastT = performance.now()
    state.lastPublish = 0
    return undefined
  }, [])

  useFrame(() => {
    const now = performance.now()
    const delta = now - state.lastT
    state.lastT = now

    // 1) Read renderer.info accumulated during the PREVIOUS frame's render
    //    (autoReset=false), then reset so the upcoming render starts clean.
    const info = gl.info
    store.drawCalls = info.render.calls
    store.triangles = info.render.triangles
    store.textures = info.memory.textures
    store.geometries = info.memory.geometries
    info.reset()

    // 2) Frame-time ring buffer (ignore absurd deltas like tab switching)
    if (delta > 0 && delta < 250) {
      state.ring[state.idx] = delta
      state.idx = (state.idx + 1) % RING_SIZE
      if (state.count < RING_SIZE) state.count++
    }

    // 3) Publish ~4x per second
    if (now - state.lastPublish >= 250) {
      state.lastPublish = now
      const n = state.count
      if (n > 0) {
        sortScratch.set(state.ring.subarray(0, n))
        const sorted = Array.prototype.slice.call(sortScratch, 0, n) // small, 4x/sec only
        sorted.sort((a, b) => a - b)
        store.p50 = sorted[Math.floor(n * 0.5)]
        store.p95 = sorted[Math.min(n - 1, Math.floor(n * 0.95))]
        store.frameMs = delta
        store.fps = 1000 / Math.max(sorted[Math.floor(n * 0.5)], 0.01)
      }
      store.dpr = gl.getPixelRatio()
      const mem = performance.memory
      store.heapMB = mem ? mem.usedJSHeapSize / 1048576 : 0
      publish()
    }
  })

  return null
}

// per-mount sampling state (module singleton is fine: only one Canvas/probe)
const state = {
  ring: null,
  idx: 0,
  count: 0,
  lastT: 0,
  lastPublish: 0,
}

export function PerfProbe() {
  // Split inner component so useFrame is never even registered when off
  if (!PERF_ON) return null
  return <PerfProbeInner />
}

const panelStyle = {
  position: 'fixed',
  top: 8,
  right: 8,
  zIndex: 99999,
  pointerEvents: 'none',
  fontFamily: 'ui-monospace, Consolas, Menlo, monospace',
  fontSize: 11,
  lineHeight: 1.45,
  color: '#9fffcf',
  background: 'rgba(0, 0, 0, 0.62)',
  padding: '6px 9px',
  borderRadius: 6,
  whiteSpace: 'pre',
  userSelect: 'none',
}

export function PerfHud() {
  const [, force] = useState(0)

  useEffect(() => {
    if (!PERF_ON) return undefined
    const cb = () => force((x) => x + 1)
    subs.add(cb)
    return () => subs.delete(cb)
  }, [])

  if (!PERF_ON) return null

  const heap = store.heapMB > 0 ? `heap ${store.heapMB.toFixed(0)} MB\n` : ''
  return (
    <div className="debug-frame-stats" style={panelStyle}>
      {`fps  ${store.fps.toFixed(0)}  (${store.p50.toFixed(1)}ms p50 / ${store.p95.toFixed(1)}ms p95)
draw ${store.drawCalls}  tris ${(store.triangles / 1000).toFixed(0)}k
geo  ${store.geometries}  tex ${store.textures}  dpr ${store.dpr.toFixed(2)}
${heap}`}
    </div>
  )
}
