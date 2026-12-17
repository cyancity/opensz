import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { batch } from './streetKit.js'
import { signalHeads } from './signalHeads.js'
import { avenuePoles, corePoles } from './trafficSignals.js'
import { trafficNetwork } from './trafficNetwork.js'
import { signalLights } from '../geo/CoreStreets/signalLights.js'
import { signalPoles, ROAD } from '../geo/CoreStreets/layout.js'
import { streetGeometry } from '../geo/CoreStreets/geometry.js'
import { solidAt } from '../collision/world.js'

// 从实际实例矩阵还原司机眼中的灯序，不能假设数组下标等于左右顺序。
function frontLenses(mesh, unit, flow, { x, dir, stop }) {
  const { yaw } = flow.road.laneAt(x, dir, 1)
  const forward = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
  const right = new T.Vector3(-forward.z, 0, forward.x)
  const slots = [], matrix = new T.Matrix4()
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix)
    const pos = new T.Vector3().setFromMatrixPosition(matrix).multiplyScalar(unit)
    const normal = new T.Vector3(0, 0, 1).transformDirection(matrix)
    if (Math.abs(pos.x - x) > .09 || Math.abs(normal.x) < .99) continue
    assert.ok(normal.dot(forward) < -.97, stop.name + ' 灯片必须朝向来车')
    slots.push({ i, u: pos.dot(right) })
  }
  assert.equal(slots.length, 3, stop.name)
  slots.sort((a, b) => a.u - b.u)
  assert.ok(slots[1].u - slots[0].u > .1 && slots[2].u - slots[1].u > .1)
  return slots
}

test('深南、福华双向主灯从司机左到右为红黄绿，并与实际 NPC 车流整周期同步', () => {
  const group = new T.Group(), camera = { position: { x: 0, z: -42 } }
  const frame = batch(group, new T.BoxGeometry(), new T.MeshBasicMaterial())
  const post = batch(group, new T.CylinderGeometry(), new T.MeshBasicMaterial())
  const update = signalHeads(group, frame, post, () => {})
  frame.flush()
  post.flush()
  const main = group.children.find(o => o.geometry?.type === 'CircleGeometry')
  const core = signalLights()
  group.add(core.lenses)
  const { corridors } = trafficNetwork()
  const colors = ['ff3824', 'ffc14e', '29ffd3'], value = new T.Color()
  for (const [id, poles, mesh, unit] of [
    ['shennan', avenuePoles, main, 1], ['fuhua', corePoles, core.lenses, .2],
  ]) {
    const { flow } = corridors.find(c => c.flow.road.id === id)
    assert.equal(mesh.material.side, T.FrontSide)
    for (const pole of poles) {
      const slots = frontLenses(mesh, unit, flow, pole)
      const seen = new Set()
      for (let t = 0; t <= pole.period; t += .5) {
        update(t, camera)
        core.update(t)
        const cue = flow.signalAt(pole.stop, t)
        const active = ['red', 'yellow', 'green'].indexOf(cue)
        seen.add(cue)
        for (const [k, slot] of slots.entries()) {
          mesh.getColorAt(slot.i, value)
          assert.equal(value.getHexString(), active === k ? colors[k] : '16232e',
            pole.stop.name + ' 方向 ' + pole.dir + ' @' + t + ' 秒 ' + cue)
        }
      }
      assert.deepEqual(seen, new Set(['red', 'yellow', 'green']))
    }
  }
  group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); o.dispose?.() })
})

test('福华三路真实灯箱、吊杆和横梁有搭接，灯片贴壳，车道下方留出净空', () => {
  const geometry = streetGeometry()
  const model = new T.Mesh(geometry.mark, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const { lenses } = signalLights()
  const ray = new T.Raycaster(), matrix = new T.Matrix4()
  for (const [i, { x, z, dir }] of signalPoles.entries()) {
    const center = z - dir * 7.56
    for (let k = 0; k < 3; k++) {
      lenses.getMatrixAt(i * 3 + k, matrix)
      ray.set(new T.Vector3().setFromMatrixPosition(matrix), new T.Vector3(dir, 0, 0))
      const [face] = ray.intersectObject(model)
      assert.ok(face && face.distance > 0 && face.distance < .011, '灯面与外壳间距不超过 11 mm')
    }
    for (const offset of [-.81, .81]) {
      ray.set(new T.Vector3(x, .8, center + offset), new T.Vector3(0, 1, 0))
      const hits = ray.intersectObject(model)
      assert.ok(hits[0].point.y - ROAD > 5.4, '灯箱离地净空')
      // 向上射线任意高度至少穿过灯箱、吊杆、横梁之一，直到横梁顶面。
      let depth = 0
      for (const hit of hits) {
        depth += hit.face.normal.y < 0 ? 1 : -1
        if (hit.point.y < 6.89) assert.ok(depth > 0, '灯具断开 @' + hit.point.y)
      }
      assert.ok(hits.at(-1).point.y > 6.89)
      assert.equal(depth, 0)
    }
    assert.ok(solidAt(x / 5, z / 5, .01))
    assert.ok(!solidAt(x / 5, center / 5, .01))
    assert.ok(solidAt(x / 5, center / 5, .01, 1.13))
  }
  for (const geo of Object.values(geometry)) geo.dispose()
  model.material.dispose()
  lenses.geometry.dispose()
  lenses.material.dispose()
  lenses.dispose()
})
