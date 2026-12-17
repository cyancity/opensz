import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { Y, offsetPolyline, sampleAlong, SIDEWALKS } from '../streetData.js'
import { streetFurniture } from '../collision/streetLayout.js'
import { solidAt } from '../collision/world.js'
import { streetFloorAt } from '../geo/streetFloor.js'
import { SIGNAL, streetSignals } from './signalLayout.js'
import { streetLamp, streetPole } from './streetLamp.js'

test('每根路灯的 +Z 灯臂垂直于铺装切线并指向车行道', t => {
  // 沿真实采样折线复原局部向量，独立于实例 yaw 的计算；直段和弯段均检查。
  const sites = new Map()
  const key = (x, z) => x + ',' + z
  for (const { pts, side } of SIDEWALKS) {
    const lateral = -side * .72
    const path = offsetPolyline(pts, lateral)
    for (const p of sampleAlong(pts, 7.2, { lateral, start: 5 })) {
      const [ax, az] = path[p.seg], [bx, bz] = path[p.seg + 1]
      const id = key(p.x, p.z)
      if (!sites.has(id)) sites.set(id, [])
      sites.get(id).push({ dx: bx - ax, dz: bz - az, side })
    }
  }
  const { lamps } = streetFurniture()
  assert.ok(lamps.length > 0)
  for (const { x, z, ry } of lamps) {
    const ux = Math.sin(ry), uz = Math.cos(ry)
    assert.ok(sites.get(key(x, z))?.some(({ dx, dz, side }) => {
      const len = Math.hypot(dx, dz)
      return Math.abs(dx * ux + dz * uz) < 1e-6 * len && side * (dz * ux - dx * uz) > .99999 * len
    }), '灯臂朝向 ' + key(x, z))
  }
  t.diagnostic('已核对通用路灯 ' + lamps.length + ' 根')
})

test('路灯和通用信号杆触地且保留原挂高，灯柱保留实体碰撞', () => {
  const lamp = streetLamp()
  const signal = streetPole(SIGNAL.radius * .75, SIGNAL.radius, SIGNAL.height, 8)
  for (const [geo, height, points] of [
    [lamp.pole, 1.5, streetFurniture().lamps], [signal, SIGNAL.height, streetSignals],
  ]) {
    geo.computeBoundingBox()
    assert.ok(Math.abs(geo.boundingBox.max.y - height) < 1e-6)
    for (const { x, z } of points) {
      const floor = streetFloorAt(x, z)
      assert.ok(Y.paving + geo.boundingBox.min.y <= floor, '悬空杆脚 ' + x + ',' + z)
      assert.ok(solidAt(x, z, .005), '缺失杆身碰撞 ' + x + ',' + z)
    }
  }
  for (const geo of [...Object.values(lamp), signal]) geo.dispose()
})

test('沿灯臂纵剖面射线检查灯罩搭接，发光片贴合可见且法线向下', () => {
  const lamp = streetLamp()
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster(new Vector3(), new Vector3(0, 1, 0))
  function height(geo, z) {
    ray.ray.origin.set(.004, 0, z)
    const hits = ray.intersectObject(new Mesh(geo, material))
    assert.ok(hits.length, '未射中灯具')
    return [hits[0].distance, hits.at(-1).distance]
  }
  lamp.pole.computeBoundingBox()
  assert.ok(height(lamp.arm, 0)[0] < lamp.pole.boundingBox.max.y)
  for (const z of [.45, .50, .56]) {
    const [lo, hi] = height(lamp.head, z)
    const [arm] = height(lamp.arm, z)
    const [glass] = height(lamp.glow, z)
    assert.ok(arm > lo && arm < hi, '灯臂必须嵌入灯罩')
    assert.ok(lo > glass && lo - glass < .002, '发光片应在灯罩下方 1 cm 以内')
    assert.ok(lamp.glow.attributes.normal.getY(0) < -.999)
  }
  for (const geo of Object.values(lamp)) geo.dispose()
  material.dispose()
})
