import { EDGE, WALK_Y, SHELTERS, roadZ, slopeAt } from '../../avenue/axis.js'
import { canopy } from '../../avenue/boulevardDetails.js'
import { BRIDGES } from '../../collision/avenueLayout.js'
import { HALF, WALK, medianZ } from '../CoreStreets/layout.js'

// 保持源点、落点都在世界坐标里。檐口雨滴从招牌下缘或棚沿下缘开始，
// 不让整段雨丝穿过玻璃顶。方向随着各个站亭的实际角度旋转。
export function shelterWater(add, random) {
  const { width, depth, panelWidth, panelHeight, panelFront, panelMiddle, top, height } = canopy
  for (const d of [-1, 1]) for (const [sx] of SHELTERS) {
    const cx = sx + d * 2, cz = roadZ(cx, d) + d * 3.08
    const angle = Math.atan(slopeAt(cx, d)), c = Math.cos(angle), s = Math.sin(angle)
    function place(along, offset, radius, splash = false) {
      const v = d * (EDGE + offset - 3.08)
      const x = cx + c * along - s * v, z = cz + s * along + c * v
      if (BRIDGES.some(b => Math.abs(x - b) < 2)) return
      const ledge = Math.abs(along) < width * .5 && offset > 1.18
      const panel = Math.abs(along) < panelWidth * .5 + .04
      const edge = panel ? panelFront + .018 : depth / 2 + .008
      const h = (panel ? panelMiddle - panelHeight / 2 : top - height) - WALK_Y - .012
      const shift = -d * edge - v
      add({
        x, z, y: WALK_Y, radius, angle: angle + (random() - .5) * .42, splash,
        height: ledge ? h : 1.34 + .54 * random(),
        ...(ledge && { eave: true, dx: -s * shift, dz: c * shift }),
      }, d)
    }
    // 板凳前的溅水和站棚两头的水迹大小不同。留空中间的导向砖。
    for (const sign of [-1, 1]) {
      place(sign * (.52 + .1 * random()), 1.363, .148 + .014 * random())
      place(sign * (1.08 + .13 * random()), 1.32, .089 + .024 * random())
      place(sign * (2.19 + .15 * random()), 1.51, .21 + .033 * random())
      place(sign * (2.92 + .29 * random()), .74, .172 + .044 * random())
    }
    // 细小的单次溅点只在下雨并允许空中层时加入。近檐疏密不齐，
    // 外侧的独立雨线绕开站牌和候车棚，随时钟循环，不喷射到镜头上。
    for (let i = 0; i < 17; i++) {
      place((i + random()) * .158 - 1.343, 1.242 + .123 * random(), .044 + .01 * random(), true)
    }
    for (let i = 0; i < 17; i++) {
      const along = (i + random()) * .54 - 4.59
      const far = Math.abs(along) > 2.05 && random() > .42
      place(along, far ? 1.33 + .25 * random() : .61 + .37 * random(), .05, true)
    }
    for (let i = 0; i < 5; i++) for (const sign of [-1, 1]) {
      place(sign * (2.07 + (i + random()) * .42), .64 + .22 * random(), .045, true)
    }
  }
}

// 会展北广场。匹配 CoreStreets 的石材分区，避开南侧导向砖、格栅、嵌缝、
// 落客道和中轴楼梯。下面的尺寸均为米，表面标高取 WALK，非普通步道。
export function forecourtWater(add, random) {
  const minZ = x => medianZ(x) + HALF + 14.3 + .3
  const edges = [-174, -162, -159, -150]
  function place(x, z, r, splash) {
    if (z - r < minZ(x) || edges.some(line => Math.abs(z - line) < r + .47)) return
    if (Math.abs(x - 12 * Math.round(x / 12)) < r + .14) return
    add({
      x: x / 5, y: WALK / 5, z: z / 5, radius: r / 5,
      angle: (random() - .5) * .71, height: 1.54 + random() * .65, splash,
    }, 0)
  }
  for (let i = -4; i < 4; i++) {
    const x = i * 12
    for (const z of [-177.3, -168, -154.5, -146]) {
      if (Math.abs(x + 6) > 12 && random() < .34) continue
      // 中轴嵌条两侧有连续步行空间，嵌条两头的水迹略宽。
      const alongDrain = z === -177.3 && (i === -1 || i === 0)
      const size = alongDrain ? 1.78 + random() * .28 : 1.03 + random() * 1.04
      const u = alongDrain ? Math.sign(x + 6) * (3.3 + random() * .7) : x + 3 + random() * 6
      place(u, z + (random() - .5) * .64, size, false)
    }
  }
  for (let i = 0; i < 96; i++) {
    const span = i < 70 ? 67 : 18
    const x = (random() - .5) * span
    place(x, -178.9 + random() * 35, .215 + random() * .07, true)
  }
}
