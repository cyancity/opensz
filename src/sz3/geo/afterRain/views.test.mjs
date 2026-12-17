import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { districtViews } from '../../../perf/districtViews.js'
import { rainSites } from './sites.js'
import { makeField, tickField } from './field.js'

const sites = rainSites()
const pool = { pos: [-98.509645, .555, -195.785309], yaw: Math.PI / 2, pitch: -.13, fov: 56 }
const stop = { pos: [-97.002, .45, -195.62], yaw: 2.29, pitch: .018 }
const views = { '福田站': stop, '街树近景': pool, '会展北广场': districtViews.expo }

// 之前只有远处水斑的中心在取景框内。用同一投影评估近处可见面积，避免
// 仅凭入批数量通过。这里只验证几何覆盖，材质、遮挡和明暗仍需实拍检查。
function inspect(lens, width, height, air) {
  const camera = new PerspectiveCamera(lens.fov ?? (width < height ? 88 : 72), width / height, .02, 400)
  camera.position.set(...lens.pos)
  camera.rotation.set(lens.pitch, lens.yaw, 0, 'YXZ')
  camera.updateMatrixWorld()
  const options = { quality: { effects: 3 }, intensity: air ? .92 : .53, inVehicle: !air, maxDistance: 12 }
  const f = makeField(sites)
  const count = tickField(f, options, camera.position, .04)
  const point = new Vector3()
  const visible = (x, y, z) => {
    point.set(x, y, z).project(camera)
    return point.z > 0 && point.z < 1 && Math.abs(point.x) < 1 && Math.abs(point.y) < 1
  }
  let near = 0, traces = 0
  for (let i = 0; i < count * 4; i += 4) {
    const x = f.origin[i], y = f.origin[i + 1], z = f.origin[i + 2]
    const d = Math.hypot(x - lens.pos[0], z - lens.pos[2])
    if (d < .33 || d > f.range * .7) continue
    const r = f.shape[i], angle = f.shape[i + 1], seed = f.shape[i + 2]
    if (!f.flow[i + 3] && d < 2.2 && visible(x, y, z)) {
      const u = point.x, v = point.y
      // 取水斑长短轴各半径的一半，不把整个透明矩形当作亮水面。
      const a = r * .5, b = a * (.51 + .30 * seed)
      const c = Math.cos(angle), s = Math.sin(angle)
      point.set(x + c * a, y, z + s * a).project(camera)
      const dx = point.x - u, dy = point.y - v
      point.set(x - s * b, y, z + c * b).project(camera)
      const area = width * height * Math.abs(dx * (point.y - v) - dy * (point.x - u))
      near = Math.max(near, area)
    }
    if (air && visible(x + f.flow[i] * .5, y + f.origin[i + 3] * .5, z + f.flow[i + 1] * .5)) {
      traces++
    }
  }
  return { near, traces }
}

for (const [label, lens] of Object.entries(views)) {
  test(label + ' 横竖屏均有近处积水，雨线穿过镜内', t => {
    for (const [w, h] of [[375, 812], [844, 390]]) {
      const after = inspect(lens, w, h, false), rain = inspect(lens, w, h, true)
      assert.ok(after.near >= 120 && rain.near === after.near, '近处水斑投影不足')
      assert.ok(rain.traces >= 4, '镜内仅有零星雨线')
      t.diagnostic(w + ' × ' + h + ' 水斑投影约 ' + Math.round(rain.near) + ' px²，穿过镜头的落水轨迹 ' + rain.traces)
    }
  })
}
