import { sampledFurniture, mulberry } from './furnitureSamples.js'
import { streetSignals, streetCrossings } from '../avenue/signalLayout.js'
import { pavingLayout } from '../geo/pavingLayout.js'
import { roadFootprint, surfaceIndex, cross } from '../geo/roadFootprint.js'

export { mulberry }

// 信号路口的方框半宽（场景单位），与 pavingLayout 里露出车道的方框一致。
const BOX = 16
const RING = 8

function inside(index, x, z) {
  const p = [x, z]
  for (const t of index.nearby(p, p)) {
    if (t.every((a, i) => cross(a, t[(i + 1) % 3], p) <= 1e-12)) return true
  }
  return false
}

// 实际铺上的石材、路缘和盲道。四边形可能被收尖或翻转，逐个三角形取朝上的一面。
function pavedIndex() {
  const index = surfaceIndex(), layout = pavingLayout()
  for (const kind of ['stone', 'curb', 'guide']) {
    for (const { p } of layout[kind]) {
      for (let i = 2; i < p.length; i++) {
        const t = [p[0], p[i - 1], p[i]], c = cross(...t)
        if (c < 0) index.triangle(...t)
        else if (c > 0) index.triangle(t[0], t[2], t[1])
      }
    }
  }
  return index
}

// 方框里车道已经露出沥青。灯杆、树干整周落在沥青上就是站在车道里，
// 原先靠铺面盖住车道才不显眼。这样的灯和树直接去掉，其余位置和随机量不动。
function reseat({ lamps, trees }) {
  const boxes = [...new Set(streetSignals.map(p => p.index))].map(i => streetCrossings[i])
  const inBox = ({ x, z }) => boxes.some(c => Math.abs(x - c.x) <= BOX && Math.abs(z - c.z) <= BOX)
  const roads = roadFootprint(), paved = pavedIndex()
  const onAsphalt = p => {
    const r = p.s ? .065 * p.s : .055
    return inBox(p) && Array.from({ length: RING }, (_, i) => i * 2 * Math.PI / RING)
      .some(a => {
        const x = p.x + r * Math.cos(a), z = p.z + r * Math.sin(a)
        return inside(roads, x, z) && !inside(paved, x, z)
      })
  }
  return { lamps: lamps.filter(p => !onAsphalt(p)), trees: trees.filter(p => !onAsphalt(p)) }
}

let cache
// 复用位置和随机大小，模型和碰撞体必须严格一致。
export function streetFurniture() {
  return cache ??= reseat(sampledFurniture())
}
