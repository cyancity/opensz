import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, makeLanes, phase } from './traffic.js'
import { roads, crossings, intervals, half, extent, crossingGap } from './streets.js'

test('each median leaves the zebra crossings open and buses fit into their lane', () => {
  const { lanes } = makeLanes()
  for (const r of roads) {
    for (const [a,b] of intervals(r)) assert.ok(b-a > 2*crossingGap)
  }
  // The crossing stripe extends from the corner to 2.75 m outside it.
  assert.ok(crossingGap >= 2.75)
  for (const { r, offset, sign, vehicles, stops } of lanes) {
    const busLane = vehicles.some(v => v.bus)
    const radius = busLane ? 1.24 : .92
    assert.ok(offset-radius > r.median && offset+radius < half(r))
    for (const s of crossings(r)) {
      if (s.key !== 'access') assert.ok(stops.some(u => Math.abs(u - sign*s.at + half(s) + 3.8) < 1e-7))
    }
  }
})

test('queues release without crossing an opposing green, including at variable frame times', () => {
  const {lanes} = makeLanes()
  const frames = [1/60, 1/30, .15, .051, .139]
  const moved = new Set(), stopped = new Set()
  let time = 0, minGap = Infinity, conflicts = 0
  for (let tick=0;time<300;tick++) {
    const dt=frames[tick%frames.length]
    time+=dt
    advance(lanes,time,dt)
    // The renderer pre-rolls the initial distribution by 21 seconds.
    if (time<21) continue
    for (const row of lanes) {
      const {r,sign,vehicles}=row
      const otherGreen = phase(time,!r.ns)===2
      const junctions = crossings(r).filter(s=>s.key!=='access')
      for (let i=0;i<vehicles.length;i++) {
        const v=vehicles[i], lead=vehicles.at(i-1)
        minGap=Math.min(minGap,lead.u+(i ? 0 : extent*2)-lead.half-v.u-v.half)
        if (v.v<.1) stopped.add(row)
        if (v.v>6 && stopped.has(row)) moved.add(row)
        if (otherGreen) for (const s of junctions) {
          if (Math.abs(sign*v.u-s.at) < half(s)+v.half) conflicts++
        }
      }
    }
  }
  assert.equal(conflicts,0)
  assert.ok(minGap>=1.449)
  assert.equal(moved.size,lanes.length)
})
