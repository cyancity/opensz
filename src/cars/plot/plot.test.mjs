// node --test src/cars/plot/plot.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, PerspectiveCamera, Vector3 } from 'three'
import { CENTRE_X, MODULES, PAD_SIZE, SLOTS, STYLES, readSlot } from './plotData.js'
import { setPlotCamera } from './plotCamera.js'
import { makeModule } from './modules.js'
import { makePlatform } from './platform.js'

// 无需 WebGL；检查实际提交的顶点、索引和包围盒。
const materials = { solid: { map: true }, print: { map: true }, shadow: { map: true }, glow: { map: true }, glass: {}, light: {} }

test('MOD slot input is limited to known assets and right angles', () => {
  assert.equal(readSlot(null), null)
  assert.equal(readSlot({ type: '__proto__' }), null)
  assert.deepEqual(readSlot({ type: 'studio', rotation: -9, style: {}, src: 'external' }),
    { type: 'studio', rotation: 3, style: 'cedar' })
})

test('all module geometry stays on its own pad in every orientation', () => {
  for (const { id: type } of MODULES) for (const { id: style } of STYLES) {
    const obj = makeModule(materials, type, style, 'A')
    assert.ok(obj.children.length <= 6)
    for (const part of obj.children) {
      const { index, attributes } = part.geometry
      assert.ok(index.array.every(i => i < attributes.position.count))
      for (const a of Object.values(attributes)) assert.ok(a.array.every(Number.isFinite))
      // 柔光和接触阴影会溢出几个像素，不参与实体碰撞。
      if (part.material === materials.shadow || part.material === materials.glow) continue
      const box = new Box3().setFromObject(part, true)
      for (const axis of ['x', 'z']) {
        assert.ok(Math.max(Math.abs(box.min[axis]), Math.abs(box.max[axis])) < PAD_SIZE * .5)
      }
      assert.ok(box.min.y >= -.001)
    }
  }
  for (const a of SLOTS) for (const b of SLOTS) {
    if (a !== b) assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) > PAD_SIZE + 1.5)
  }
})

test('west wing meets the street and original roof', () => {
  const base = makePlatform(materials)
  const bounds = new Box3().setFromObject(base, true)
  assert.equal(bounds.min.y, -24)
  assert.ok(bounds.max.x + CENTRE_X >= -22)
  assert.ok(base.children.length <= 6)
})

test('photo mode centers the subject, then restores the editor frame', () => {
  const size = { width: 1280, height: 800 }
  const options = { top: 84, right: 360, focus: 'A' }
  const orbit = { yaw: -.46, pitch: .6, distance: 1 }
  const camera = new PerspectiveCamera(33, size.width / size.height, .36, 380)
  const center = new Vector3(SLOTS[0].x, 1.75, SLOTS[0].z)
  for (const clean of [false, true, false]) {
    setPlotCamera(camera, size, orbit, options, clean)
    camera.updateMatrixWorld()
    const point = center.clone().project(camera)
    assert.ok(Math.abs(point.x - (clean ? 0 : -options.right / size.width)) < 1e-6)
    assert.ok(Math.abs(point.y - (clean ? 0 : -options.top / size.height)) < 1e-6)
  }
})

test('orbit frames all build pads outside the control panel on desktop and phone', () => {
  for (const [width, height, right, bottom] of [[1440, 900, 340, 0], [390, 844, 0, 305], [844, 390, 310, 0]]) {
    const camera = new PerspectiveCamera(33, width / height, .014, 380)
    const top = 75
    for (const pitch of [.25, .6, 1.49]) for (const yaw of [-.46, 0, 1.8, 2.99, 4.72]) {
      setPlotCamera(camera, { width, height }, { yaw, pitch, distance: 1 }, { top, right, bottom })
      camera.updateMatrixWorld()
      assert.equal(camera.view, null)
      for (const slot of SLOTS) for (const dx of [-3.7, 3.7]) for (const dz of [-3.7, 3.7]) {
        const pos = new Vector3(slot.x + dx, .08, slot.z + dz).project(camera)
        const x = width * (1 + pos.x) / 2, y = height * (1 - pos.y) / 2
        assert.ok(x >= 0 && x <= width - right && y >= top && y <= height - bottom)
      }
    }
  }
})
