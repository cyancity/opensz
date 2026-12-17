import test from 'node:test'
import assert from 'node:assert/strict'
import { WALK_Y, EDGE, SHELTERS, roadZ, slopeAt } from '../../avenue/axis.js'
import { canopy } from '../../avenue/boulevardDetails.js'
import { crosswalkBars } from '../../avenue/crosswalks.js'
import { pedestrianGround } from '../../avenue/walkSafety.js'
import { BRIDGES } from '../../collision/avenueLayout.js'
import { solidAt } from '../../collision/world.js'
import { HALF, WALK, medianZ } from '../CoreStreets/layout.js'
import { streetFloorAt } from '../streetFloor.js'
import { rainSites, treeSites } from './sites.js'
import { CAPACITY, makeField, tickField } from './field.js'

const sites = rainSites()
const additions = sites.slice(treeSites().length)
const shelters = SHELTERS.flatMap(([at]) => [-1, 1].map(d => {
  const x = at + d * 2, z = roadZ(x, d) + d * 3.08
  return { x, z, d, slope: Math.atan(slopeAt(x, d)) }
}))

test('站亭滴水来自檐口或牌底，落点与灯箱、座板和玻璃留有净空', () => {
  for (const { x, z, d, slope } of shelters) {
    const local = additions.filter(p => p.eave && Math.hypot(p.x - x, p.z - z) < 2)
    assert.ok(local.some(p => !p.splash) && local.some(p => p.splash), x + ',' + z)
    for (const p of local) {
      assert.equal(p.y, WALK_Y)
      const dx = p.x + p.dx - x, dz = p.z + p.dz - z
      const u = dx * Math.cos(slope) + dz * Math.sin(slope)
      const v = d * (dx * Math.sin(slope) - dz * Math.cos(slope))
      assert.ok(Math.abs(u) < canopy.width / 2)
      const panel = Math.abs(u) < canopy.panelWidth / 2 + .04
      const bottom = panel ? canopy.panelMiddle - canopy.panelHeight / 2 : canopy.top - canopy.height
      const edge = panel ? canopy.panelFront : canopy.depth / 2
      assert.ok(v >= edge && v < edge + .025)
      assert.ok(p.height + p.y < bottom && p.height + p.y > bottom - .02)
    }
  }
})

test('整片湿边留在支持面上，远离横道、过街天桥、盲道和会展北广场嵌条', () => {
  const bars = crosswalkBars()
  const forecourt = additions.filter(p => p.y === WALK / 5)
  assert.ok(forecourt.some(p => p.splash) && forecourt.some(p => !p.splash))
  for (const p of additions) {
    assert.ok(!solidAt(p.x, p.z, p.radius))
    assert.ok(p.period > Math.sqrt(p.height / .981) + (p.splash ? .31 : .8))
    if (p.y === WALK_Y) {
      assert.ok(!bars.some(b => Math.hypot(b.x - p.x, b.z - p.z) < p.radius + .34))
      assert.ok(!BRIDGES.some(x => Math.abs(p.x - x) < 1.8))
    }
    for (let i = 0; i < 32; i++) {
      const x = p.x + p.radius * Math.cos(i * Math.PI / 16)
      const z = p.z + p.radius * Math.sin(i * Math.PI / 16)
      assert.equal(streetFloorAt(x, z), p.y)
      assert.ok(pedestrianGround(x, z))
      if (p.y === WALK_Y) {
        const d = z < roadZ(x, -1) ? -1 : 1
        const v = (z - roadZ(x, d)) * d - EDGE
        assert.ok(v >= .39 && v <= 1.96 && (v < 1.09 || v > 1.16))
      } else {
        assert.equal(p.y, WALK / 5)
        assert.ok(z * 5 - medianZ(x * 5) > HALF + 14.3 + .2)
        assert.ok(Math.abs(x * 5 - 12 * Math.round(x * 5 / 12)) > .12)
        assert.ok([-174, -162, -159, -150].every(line => Math.abs(z * 5 - line) > .4))
      }
    }
  }
})

test('切换雨后、车内、低档和减弱动态时不上传瞬间溅点，回到雨天才恢复', () => {
  const f = makeField(sites), { flow } = f
  const visible = { intensity: .92, quality: { effects: 3 }, maxDistance: 12 }
  const hasSpray = () => flow.subarray(0, f.count * 4).some((v, i) => i % 4 === 3 && v !== 0)
  const plaza = { x: -.54, z: -37.1 }
  for (const { x, z } of [...shelters, plaza]) {
    const camera = { x, y: .45, z }
    const rain = tickField(f, visible, camera, .04)
    assert.ok(hasSpray() && rain < CAPACITY)
    for (const change of [{ inVehicle: true }, { quality: { effects: 1 } }, { reducedMotion: true }]) {
      const still = tickField(f, { ...visible, ...change }, camera, .04)
      assert.ok(!f.air && !hasSpray() && still > 0 && still < rain)
      assert.equal(tickField(f, visible, camera, .04), rain)
      assert.ok(f.dirty && f.air && hasSpray())
      tickField(f, visible, camera, .04)
      assert.ok(!f.dirty && f.flow === flow)
    }
  }
})
