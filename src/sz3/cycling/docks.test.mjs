import test from 'node:test'
import assert from 'node:assert/strict'
import { docks, nearestDock } from './docks.js'
import { streetFloorAt } from '../geo/streetFloor.js'
import { PAVED_WALKS, SIDEWALK_W } from '../streetData.js'
import { pedestrianGround, pedestrianPaths } from '../avenue/walkSafety.js'
import { solidAt, sweepAt } from '../collision/world.js'
import { expoGate } from '../geo/expoMetro.js'
import { streetTerrain } from '../../maps/streetGrid.js'
import { EDGE, WALK_Y, roadZ, SHELTERS } from '../avenue/axis.js'
import { crosswalkBars } from '../avenue/crosswalks.js'
import { crossings, HALF, medianZ, junctions } from '../geo/CoreStreets/layout.js'
import { CONTRACTS, TRANSIT } from '../life/contracts.js'
import { LOCS, DELIVERY_DESTS } from '../locations.js'

const groups = Map.groupBy(docks, d => d.title)
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
function point({ x, z, yaw }, forward, side = 0) {
  const s = Math.sin(yaw), c = Math.cos(yaw)
  return [x + s * forward + c * side, z + c * forward - s * side]
}

test('每组 2–3 辆，独立编号，覆盖枢纽、站口、商圈、广场和深南大道站亭', () => {
  assert.equal(groups.size, 17)
  assert.equal(new Set(docks.map(d => d.id)).size, docks.length)
  for (const group of groups.values()) {
    assert.ok(group.length === 2 || group.length === 3)
    for (const d of group) {
      assert.match(d.id, /^bike-[a-z0-9-]+$/)
      assert.ok(d.title && [d.x, d.z, d.y, d.yaw].every(Number.isFinite))
      assert.match(d.color, /^#[a-f0-9]{6}$/i)
      assert.ok(distance(d, group[0]) <= .6)
    }
  }
  const anchors = [
    [-91.55, -195.51, 5], [30, -92, 5], [24, -86, 7], [0, -34, 11],
    [-1, -44.9, 11], [-37, -47, 4], [-10, roadZ(-10, 1) + 2.51, 5],
  ]
  for (const [x, z, range] of anchors) {
    assert.ok(docks.some(d => distance(d, {x, z}) <= range), `缺少附近车辆 ${x},${z}`)
  }
  for (const [sx, name] of SHELTERS) {
    assert.ok(docks.some(d => [-1, 1].some(side => {
      const x = sx + 2 * side
      return distance(d, {x, z: roadZ(x, side) + side * 3.08}) < 7
    })), name)
  }
})

function checkPaving(d, x, z) {
  const label = `${d.id} @ ${x},${z}`
  assert.equal(streetFloorAt(x, z), d.y, label)
  assert.ok(streetTerrain(x, z), label)
  // pedestrianGround 同时过滤落客道（含边缘 .18 u）、转向车道和路口。
  assert.ok(pedestrianGround(x, z), label)
  assert.ok(!solidAt(x, z, .085), label)
}

test('以 20 cm 步长复核 2 m × 0.8 m 车身，整车位于同一铺装，树和街具留足净空', () => {
  for (const d of docks) {
    assert.ok([WALK_Y, .075, .0674, .0696].includes(d.y), d.id)
    assert.ok(!solidAt(d.x, d.z, .6), d.id)
    for (let i = -5; i <= 5; i++) {
      for (let j = -2; j <= 2; j++) checkPaving(d, ...point(d, i * .04, j * .04))
    }
  }
})

test('每辆车有取车站位和 3.5 m 连续推出空间，前向与 sz.yaw 一致', () => {
  for (const d of docks) {
    const paired = Math.abs(Math.sin(d.yaw)) > .9
    const forward = point(d, .7)
    const approaches = paired ? [point(d, 0, .5), point(d, 0, -.5)] : [point(d, .5)]
    const approach = approaches.find(([x, z]) => streetFloorAt(x, z) === d.y && streetTerrain(x, z))
    assert.ok(approach, d.id)
    assert.equal(nearestDock(...approach), d, d.id)
    for (const [x, z] of [approach, forward]) {
      assert.equal(sweepAt(d.x, d.z, x, z, .095), 1, d.id)
      for (let i = 0; i <= 14; i++) {
        const p = {x: d.x + (x - d.x) * i / 14, z: d.z + (z - d.z) * i / 14}
        checkPaving(d, p.x, p.z)
        for (const other of docks) if (other !== d) assert.ok(distance(p, other) > .25, d.id)
      }
    }
  }
})

test('投资大厦与 D 口各自保留整组车，仍在原站点同一侧', () => {
  const [stop] = SHELTERS.find(([, name]) => name === '投资大厦')
  const x = stop + 2, z = roadZ(x, 1) + 3.08
  const investment = docks.filter(d => d.id.startsWith('bike-investment-'))
  const exit = docks.filter(d => d.id.startsWith('bike-expo-d-'))
  for (const pair of [investment, exit]) {
    assert.equal(pair.length, 2)
    assert.equal(pair[0].title, pair[1].title)
    assert.ok(Math.abs(distance(...pair) - .54) < 1e-6)
  }
  for (const d of investment) {
    assert.ok(d.z > roadZ(d.x, 1) + EDGE && distance(d, { x, z }) < 7, d.id)
  }
  for (const d of exit) {
    assert.ok(d.z > expoGate.z && distance(d, expoGate) < 5, d.id)
    assert.equal(sweepAt(d.x,d.z,27.36,-66.53,.095),1,d.id)
  }
})

// 直行 5 m 后约 4 m/s，制动再行约 1.6 m。前轮伸出 0.68 m，
// 保留低帧率晚一帧刹车的余量。两端都要通过，不能只验离站的前 3.5 m。
test('每个车位车头前 8 m 无刹车撞树、撞墙风险', () => {
  for (const d of docks) {
    const end = point(d, 1.6)
    assert.equal(sweepAt(d.x, d.z, ...end, .053), 1, d.id)
    assert.equal(sweepAt(d.x, d.z, ...end, .046, .125, .125), 1, d.id)
  }
})

// 福华路铺砖共 20 排，导向砖占中线旁的一排。用两边各一排的保守
// 范围检查，车身四角均应落在同一块铺装的外缘，避开通行带。
test('福华路两组车辆沿人行道外侧摆放，车身不压盲道、不越铺装边缘', () => {
  const sidewalks = PAVED_WALKS.filter(w => w.road === '福华路')
  const bikes = docks.filter(d => /^bike-fuhua-/.test(d.id))
  assert.equal(bikes.length, 4)
  for (const d of bikes) {
    const corners = [-.2, .2].flatMap(f => [-.08, .08].map(s => point(d, f, s)))
    const clear = sidewalks.some(({ pts, side }) => corners.every(([u, v]) =>
      pts.some(([x, z], i) => {
        if (!i) return false
        const [ax, az] = pts[i - 1], dx = x - ax, dz = z - az
        const len = Math.hypot(dx, dz)
        if (!len) return false
        const along = ((u - ax) * dx + (v - az) * dz) / len
        const out = side * ((v - az) * dx - (u - ax) * dz) / len
        return along >= 0 && along <= len && out > SIDEWALK_W / 20 && out < SIDEWALK_W / 2
      }),
    ))
    assert.ok(clear, d.id)
  }
})

// People 在折线上随机取出生点，侧移最多 .55 u。检查整段而非只抽样折点。
function clearOfWalkers(x, z) {
  for (const {pts} of pedestrianPaths) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i]
      if (x < Math.min(ax, bx) - 1 || x > Math.max(ax, bx) + 1 ||
          z < Math.min(az, bz) - 1 || z > Math.max(az, bz) + 1) continue
      const dx = bx - ax, dz = bz - az
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx*dx + dz*dz || 1)))
      if (Math.hypot(x - ax - t*dx, z - az - t*dz) < .55 + .08 + .065) return false
    }
  }
  return true
}

test('避让 NPC 出生带、任务、换乘点与外卖目的地', () => {
  const targets = [...LOCS, ...DELIVERY_DESTS, ...TRANSIT, ...CONTRACTS.flatMap(c => c.steps)]
  for (const d of docks) {
    for (const step of [-.2, 0, .2]) assert.ok(clearOfWalkers(...point(d, step)), d.id)
    for (const {pos: [x, z]} of targets) assert.ok(distance(d, {x, z}) > 2.5, d.id)
  }
})

test('避开深南大道及福华三路横道、盲道和落客区', () => {
  const bars = crosswalkBars()
  for (const d of docks) {
    const {x, z} = d
    if (d.y === WALK_Y) {
      assert.ok(bars.every(b => distance(d, b) > 2), d.id)
      const offset = Math.min(Math.abs(z - roadZ(x, 1)), Math.abs(z - roadZ(x, -1))) - EDGE
      assert.ok(offset > 1.8 && offset < 1.92, d.id)
    } else if (z > -80) {
      const v = z * 5 - medianZ(x * 5)
      const blind = v > 0 ? 14.3 : Math.abs(x) < 20 ? .56 : 1.75
      assert.ok(Math.abs(v) > HALF + blind + 2, d.id)
      // 取横道整段到车位的最近距离。中心五路的站口距路口百米，不能无限延长横道。
      for (const c of crossings) for (let a=-HALF; a<=HALF; a+=.25) {
        const dx = c.atOffset(a) - x*5
        assert.ok(Math.hypot(dx, v-a) > 9.25, d.id)
      }
      assert.ok(junctions.every(j => Math.abs(j.xAt(z * 5) - x * 5) > j.half + 5), d.id)
    }
  }
})

test('最近车只匹配同层，含半径边界，非法参数和范围外返回 null', () => {
  for (const d of docks) assert.equal(nearestDock(d.x, d.z, 0), d)
  const hotel = docks.find(d => d.title.includes('四季'))
  assert.equal(nearestDock(hotel.x, hotel.z + .5, .5), hotel)
  assert.equal(nearestDock(hotel.x, hotel.z + .5, .49), null)
  assert.equal(nearestDock(hotel.x, hotel.z + .58), null)
  const first = docks[0]
  assert.notEqual(streetFloorAt(first.x, first.z + .35), first.y)
  assert.equal(nearestDock(first.x, first.z + .35), null)
  for (const args of [[NaN, 0], [0, Infinity], [0, 0, NaN], [first.x, first.z, -1]]) {
    assert.equal(nearestDock(...args), null)
  }
})
