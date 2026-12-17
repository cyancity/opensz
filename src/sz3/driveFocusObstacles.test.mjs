import test from 'node:test'
import assert from 'node:assert/strict'
import { createDriveFocus, stepDriveFocus } from './driveFocus.js'
import { followSweep } from './motoring/followObstacles.js'
import { streetFurniture } from './collision/streetLayout.js'
import { avenueTrees } from './collision/avenueLayout.js'
import { sweepAt, registerBox } from './collision/world.js'
import { roadZ } from './avenue/axis.js'

const empty = () => false
const dt = 1 / 60
const radius = 0.105

test('车沿人行道停车，原镜臂避开树干但停在树冠内，远近档均应当帧收回', t => {
  for (const far of [false, true]) {
    const arm = far ? 2.6 : 1.68
    const height = far ? 1.22 : 0.83
    // 保证原静态线段完全畅通，排除附近墙体和其他树干的影响。
    const tree = streetFurniture().trees.find(({ x, z, s }) =>
      s < 1 && sweepAt(x + 0.32, z + arm, x + 0.32, z - 0.09, radius, 0.33, height + 0.03) === 1)
    assert.ok(tree)
    const v = { x: (tree.x + 0.32) * 5, z: (tree.z + arm) * 5, yaw: 0, speed: 0 }
    const f = createDriveFocus()
    const step = () => stepDriveFocus(f, v, dt, far, false, empty, followSweep)
    step()
    const { arm: limited, y } = f
    assert.ok(limited < arm - 0.4 && limited >= 0.37)
    assert.ok(Math.hypot(f.x - tree.x, f.z - tree.z) > 0.72 * tree.s)
    assert.equal(sweepAt(tree.x + 0.32, tree.z, tree.x + 0.32, tree.z, radius, height), 1)
    for (let i = 0; i < 90; i++) {
      step()
      assert.deepEqual([f.arm, f.y], [limited, y])
    }
    t.diagnostic(`arm ${arm} → ${limited.toFixed(3)}u, height ${y.toFixed(3)}u`)

    // 车尾挨着树，后方高车又请求抬高取景，最短镜臂仍须待在树冠下。
    v.z = (tree.z + 0.45) * 5
    const traffic = () => true
    for (let i = 0; i < 60; i++) {
      stepDriveFocus(f, v, dt, far, false, traffic, followSweep)
      assert.ok(f.y < 0.53 * tree.s)
    }
    assert.equal(f.arm, 0.37)
  }
})

test('深南大道团簇树和棕榈树区分冠层与净空，灯臂不改变车辆碰撞', () => {
  const trees = avenueTrees(1)
  for (const palm of [false, true]) {
    const h = palm ? 2 : 1.45
    const tree = trees.find(p => p.palm === palm &&
      sweepAt(p.x + 0.45, p.z, p.x + 0.45, p.z, radius, 0.45, h) === 1)
    assert.ok(tree)
    const x = tree.x + 0.45, z = tree.z
    assert.equal(followSweep(x, z, x, z, radius, h, h), 0)
    assert.equal(followSweep(x, z, x, z, radius, 0.45, 0.45), 1)
  }
  const lamp = streetFurniture().lamps.find(({ x, z, ry }) => {
    const u = x + Math.sin(ry) * 0.56, w = z + Math.cos(ry) * 0.56
    return sweepAt(u, w, u, w, radius, 1.45, 1.45) === 1
  })
  assert.ok(lamp)
  const u = lamp.x + Math.sin(lamp.ry) * 0.56, w = lamp.z + Math.cos(lamp.ry) * 0.56
  assert.equal(followSweep(u, w, u, w, radius, 1.45, 1.45), 0)
  assert.equal(sweepAt(u, w, u, w, radius, 1.45, 1.45), 1)
})

test('建筑硬限位立即收臂，短暂漏检不弹回，离开后单调复位', () => {
  const f = createDriveFocus()
  const x = -91.55, z = roadZ(x, 1)
  const v = { x: x * 5, z: z * 5, yaw: Math.PI / 2, speed: 0 }
  const step = () => stepDriveFocus(f, v, dt, false, false, empty, followSweep)
  const open = step().arm
  assert.equal(open, 1.68)
  const off = registerBox({ x: x - 1, z, w: 0.2, d: 1, height: 2 })
  try {
    assert.ok(Math.abs(step().arm - (0.9 - radius - 0.085)) < 1e-6)
  } finally {
    off()
  }
  const near = f.arm
  for (let i = 0; i < 8; i++) assert.equal(step().arm, near)
  for (let i = 0; i < 180; i++) {
    const previous = f.arm
    step()
    assert.ok(f.arm >= previous && f.arm - previous < 0.1)
  }
  assert.equal(f.arm, open)
})
