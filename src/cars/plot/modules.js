import { Batch } from './mesh.js'
import { palettes, potPlant, tree, planter, seating, teaTable, pendant } from './fittings.js'

const dark = 0x1b2330, ivory = 0xffeed6, glazing = 0x8ac2d5
const quarter = Math.PI / 2
export const PARKING_Y = .035

function deck(b, p, x, y, z, w, d) {
  b.box(p.frame, x, y - .058, z, w, .091, d)
  const n = Math.ceil(w / .16)
  for (let i = 0; i < n; i++) {
    b.box(i % 3 ? p.wood : p.slat, x + ((i + .5) / n - .5) * w, y - .013, z, w / n - .006, .026, d)
  }
}

function canopy(b, p, y, z, depth) {
  b.box(p.frame, 0, y - .157, z, 6.59, .18, depth)
  b.box(p.wall, 0, y - .043, z, 6.68, .076, depth + .086)
  b.lit(p.line, 0, y - .211, z + depth / 2 + .007, 6.39, .031, .02)
  for (const s of [-1, 1]) b.lit(p.line, s * 3.30, y - .211, z, .018, .032, depth - .11)
}

function skylight(b, p, y, z, depth) {
  b.box(p.roof, 0, y + .021, z, 6.46, .048, depth - .15)
  const d = depth * .51
  b.shadow(-.26, y + .055, z, 5.742, d + 1.295)
  b.box(p.frame, -.34, y + .145, z, 3.55, .218, d)
  b.lit(0x5e818d, -.34, y + .258, z, 3.429, .026, d - .094)
  b.glass(glazing, -.34, y + .287, z, 3.429, .029, d - .094)
  for (let i = -3; i <= 3; i++) b.box(p.frame, -.34 + i * .564, y + .315, z, .039, .04, d)
  for (let i = 0; i < 8; i++) b.box(p.slat, 2.07 + i * .121, y + .093, z, .082, .104, depth - .48)
  for (const s of [-1, 1]) b.box(p.wall, s * 3.19, y + .131, z, .125, .206, depth - .05)
  planter(b, -2.742, y + .045, z, .578, depth - .77, .197, p.frame)
}

function serviceWall(b, p, y, height) {
  // 背面的高窗、设备格栅与铝合金雨篷，在玩家把入口旋往另一侧时仍有完整立面。
  b.box(p.frame, 0, y + .129, -2.598, 6.062, .254, .141)
  b.box(p.frame, .563, y + height - .766, -2.589, 4.738, .93, .092)
  for (let i = 0; i < 6; i++) {
    const x = -1.371 + .773 * i
    b.lit(i % 3 ? 0x998a73 : 0xdcb483, x, y + height - .76, -2.645, .726, .824, .016)
    b.glass(glazing, x, y + height - .76, -2.678, .733, .822, .042)
  }
  b.box(p.frame, .563, y + height - .287, -2.749, 4.913, .095, .374)
  b.lit(p.line, .563, y + height - .314, -2.943, 4.783, .027, .019)
  for (let i = 0; i < 8; i++) b.box(i % 2 ? p.wood : p.slat, -2.941 + .132 * i, y + height / 2, -2.648, .097, height, .187)
  b.box(p.frame, 1.912, y + .766, -2.631, 1.711, .874, .161)
  for (let i = 0; i < 7; i++) b.box(p.roof, 1.912, y + .449 + i * .104, -2.737, 1.587, .049, .116, 0, .23)
  if (y < 1) planter(b, -.49, y, -2.859, 2.753, .497, .367, p.frame, true)
}

// 落地推拉窗、木百叶、侧窗和室内暖光共用同一面宽。二层退让出观景露台。
function pavilion(b, p, y, front, height, studio = false) {
  const back = -2.47, center = (front + back) / 2, d = front - back
  b.box(p.wall, 0, y + height / 2, back, 6.12, height, .16)
  b.lit(0xaa7e58, 0, y + height / 2, back + .085, 5.9, height - .12, .014)
  b.lit(ivory, 0, y + height - .08, back + .128, 5.797, .035, .033)
  b.glow(0xffcf8d, 0, y + height - .69, back + .114, 6.1, 2.7, 0, 0)
  for (const s of [-1, 1]) {
    b.shadow(s * 2.936, y + .009, center, 1.145, d * 1.324)
    b.box(p.wall, s * 3, y + height / 2, back + d * .195, .22, height, d * .39)
    b.glass(glazing, s * 3, y + height / 2, back + d * .69, .037, height - .086, d * .60)
    for (let i = 0; i < 4; i++) {
      b.box(p.frame, s * 3, y + height / 2, back + d * (.39 + i * .2), .101, height, .067)
    }
    b.box(p.frame, s * 3, y + .048, center, .099, .092, d)
    b.box(p.wall, s * 3, y + height / 2, front, .23, height, .194)
    for (let i = 0; i < 5; i++) {
      b.box(i % 2 ? p.wood : p.slat, s * 3.146, y + height / 2, back + .12 + i * .158, .138, height, .085)
    }
    b.lit(p.line, s * 3.082, y + height * .62, front + .113, .05, 1.12, .019)
  }
  b.glass(glazing, 0, y + height / 2, front, 5.88, height - .09, .022)
  b.box(p.frame, 0, y + .05, front, 5.92, .097, .079)
  for (let i = -2; i <= 2; i++) b.box(p.frame, i * 1.04, y + height / 2, front, .047, height, .081)
  for (const x of [-.087, .087]) b.box(p.line, x, y + 1.12, front + .067, .024, .47, .033)
  const start = studio ? 1.34 : 1.746
  for (let i = 0; i < (studio ? 12 : 9); i++) {
    b.box(i % 2 ? p.wood : p.slat, start + i * .132, y + height * .5, front + .14, .082, height, .134, -.29)
  }
  b.shadow(0, y + .008, front, 6.995, .965)
  b.shadow(0, y + .009, back, 6.945, 1.316)
  serviceWall(b, p, y, height)
}

function home(b, p, upstairs) {
  const y = .156
  deck(b, p, 0, y, -.19, 6.47, 5.92)
  b.box(p.frame, 0, .035, 3.045, 4.23, .07, .56)
  b.lit(p.line, 0, .048, 3.33, 4.12, .016, .013)
  b.glow(p.line, 0, .021, 3.297, 5.85, .49)
  pavilion(b, p, y, 1.642, 2.839)
  canopy(b, p, 3.235, -.13, 5.16)
  // 餐客厅和玄关
  b.box(0xb59881, -1.19, y + .013, .066, 2.87, .026, 2.07)
  seating(b, p, -1.31, y + .025, -.572, 2.393)
  teaTable(b, p, -1.22, y + .026, .524)
  for (let i = 0; i < 3; i++) {
    b.box(p.frame, -2.269 + i * .76, 1.68, -2.35, .669, .878, .067)
    b.lit([0x72908b, 0xf6dbb1, 0xba764f][i], -2.269 + i * .76, 1.68, -2.308, .587, .791, .014)
  }
  b.box(p.wood, 1.328, .61, -2.027, 2.76, .91, .618)
  b.box(p.wall, 1.328, 1.094, -2.027, 2.8, .092, .691)
  b.box(p.frame, 1.573, 1.808, -2.23, 2.297, .123, .32)
  b.lit(p.line, 1.573, 1.732, -2.119, 2.165, .021, .057)
  potPlant(b, 2.361, 1.14, -2, .445, p.wall)
  pendant(b, p, -1.47, 2.993, .31, .963)
  pendant(b, p, .81, 2.993, -.53, .698)
  planter(b, 2.471, y, 2.326, 1.33, .618, .406, p.frame, true)
  potPlant(b, -2.581, y, 2.277, .885, p.wall)
  b.glow(p.line, -.78, y + .038, 1.329, 3.84, 2.824)
  if (!upstairs) {
    skylight(b, p, 3.235, -.13, 5.16)
    return
  }
  deck(b, p, 0, 3.343, -.1, 6.44, 5.1)
  pavilion(b, p, 3.343, .779, 2.677)
  canopy(b, p, 6.263, -.766, 4.075)
  skylight(b, p, 6.263, -.766, 4.075)
  // 主卧、玻璃露台和遮阳格栅
  b.box(p.slat, -.695, 3.84, -2.241, 2.407, .98, .126)
  b.box(p.frame, -.695, 3.518, -1.131, 2.314, .35, 2.215)
  b.cushion(p.cushion, -.695, 3.808, -1.089, 2.307, .253, 2.111)
  b.box(p.accent, -.695, 3.961, -.325, 2.31, .068, .456)
  for (const s of [-1, 1]) b.cushion(p.wall, -.695 + s * .55, 4, -1.759, 1, .18, .584, 0, -.13)
  pendant(b, p, 1.37, 6, -.87, .931)
  b.glass(glazing, 0, 3.887, 2.391, 6.17, 1.073, .045)
  b.box(p.frame, 0, 4.441, 2.391, 6.22, .056, .066)
  for (const s of [-1, 1]) {
    b.glass(glazing, s * 3.056, 3.887, 1.608, .045, 1.073, 1.58)
    b.box(p.frame, s * 3.056, 4.441, 1.608, .066, .056, 1.58)
    b.box(p.frame, s * 3.056, 3.887, 2.391, .066, 1.111, .066)
    b.box(p.frame, s * 1.126, 3.887, 2.391, .038, 1.111, .038)
  }
  planter(b, -2.09, 3.344, 1.879, 1.634, .684, .347, p.wall, true)
  seating(b, p, 1.74, 3.344, 1.482, 1.984)
  for (let i = 0; i < 19; i++) b.box(p.wood, -.032 + i * .168, 5.839, 1.692, .103, .123, 1.904)
  b.box(p.frame, 1.49, 5.765, 2.592, 3.233, .112, .126)
}

function studio(b, p) {
  deck(b, p, 0, .116, -.023, 6.64, 6.36)
  pavilion(b, p, .116, 2.075, 3.04, true)
  canopy(b, p, 3.401, -.063, 5.53)
  // 双排折板采光顶
  for (const z of [-1.348, 1.116]) {
    b.box(p.roof, 0, 3.636, z, 6.439, .102, 2.432, 0, .18)
    b.lit(0x67868f, 0, 3.618, z - 1.182, 6.42, .421, .025)
    for (let j = 0; j <= 14; j++) {
      b.box(p.frame, -3.189 + .456 * j, 3.701, z, .037, .042, 2.442, 0, .18)
      b.box(p.frame, -3.189 + .456 * j, 3.638, z - 1.193, .037, .461, .042)
    }
  }
  // 半弧无影棚、相机、两把柔光灯
  b.lit(0xe7d7bd, -.91, 1.41, -2.147, 3.76, 2.583, .045)
  b.box(0xf0ead8, -.91, .147, -.974, 3.75, .064, 2.338)
  for (let i = 0; i < 7; i++) {
    const a = (i + .5) * Math.PI / 14
    b.box(p.wall, -.91, .732 - .553 * Math.cos(a), -1.564 - .553 * Math.sin(a), 3.75, .031, .139, 0, -a)
  }
  b.disk(p.wall, -.893, .529, -1.005, .365, .697)
  potPlant(b, -.893, .878, -1.005, .447, p.accent)
  for (const x of [-2.258, .479, -.89]) {
    const camera = x === -.89, z = camera ? 1.422 : .359, y = camera ? 1.381 : 1.872
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3
      b.beam(dark, x, .75, z, x + .323 * Math.sin(a), .171, z + .323 * Math.cos(a), .026)
    }
    b.beam(dark, x, .35, z, x, y, z, .026)
    if (camera) {
      b.box(dark, x, y, z, .31, .223, .192)
      b.beam(dark, x, y, z, x, y, z - .301, .082)
    } else {
      b.box(dark, x, y, z, .625, .974, .167, x < -1 ? -.45 : .45, .235)
      b.lit(ivory, x, y, z + .081, .563, .912, .041, x < -1 ? -.45 : .45, .235)
    }
  }
  b.box(p.wood, 2.394, .511, -.9, .82, .788, 2.38)
  b.box(p.frame, 2.52, 1.284, -.97, .143, .696, 1.13)
  b.lit(0x8db0c1, 2.44, 1.284, -.97, .022, .564, .988)
  b.box(p.frame, -.758, 2.691, 2.248, 3.76, .598, .163)
  b.label('光 影 工 作 室', ivory, -.758, 2.715, 2.338, 2.769, .731)
  b.box(p.frame, 2.397, 1.034, 2.681, 1.029, 1.849, .179)
  b.label('STUDIO   /   01', p.line, 2.397, 1.472, 2.781, .958, .27)
  b.lit(p.line, 2.397, .784, 2.787, .503, .032, .02)
  b.glow(p.line, -.758, .124, 2.258, 4, 1.573)
  potPlant(b, -2.651, .116, 2.75, .839, p.frame)
}

function garden(b, p) {
  b.box(p.frame, 0, .055, 0, 6.93, .108, 6.93)
  deck(b, p, 0, .209, -1.466, 6.862, 3.975)
  deck(b, p, -2.392, .209, 1.98, 2.075, 2.92)
  b.box(p.pool, 1.022, .133, 1.986, 4.662, .05, 2.76)
  b.glass(0x8fe5d8, 1.022, .168, 1.986, 4.662, .019, 2.76)
  b.shadow(.794, .181, .645, 5.077, 1.298)
  for (let i = 0; i < 26; i++) {
    const x = -.87 + b.rand() * 3.586, z = 1.191 + b.rand() * 2.007
    b.orb(i % 2 ? 0x73a898 : 0x477c8a, x, .18, z, .058 + b.rand() * .22, .004, .012, -.062)
  }
  for (let i = 0; i < 5; i++) {
    b.box(p.wall, -1.125 + i * .696, .214, 1.296 + .122 * Math.sin(i * 1.78), .552, .145, .701, .071 * Math.cos(i))
  }
  for (let j = 0; j < 16; j++) {
    const x = 1.916 + .923 * b.rand(), z = 2.06 + b.rand()
    b.disk(j % 2 ? 0x4f8f67 : 0x92a65f, x, .185 + j * .001, z, .093 + b.rand() * .126, .01)
    if (j % 5 === 0) b.orb(0xf4c5ce, x, .244, z, .082, .073, .082)
  }
  b.lit(p.line, 1, .159, 3.39, 4.72, .032, .055)
  b.glow(p.line, .593, .199, 3.386, 4.6, .881)
  planter(b, -2.214, .209, 2.333, 1.587, 1.562, .333, p.wall, true)
  tree(b, -2.188, .542, 2.273, .949, true)
  planter(b, 2.878, .209, -1.545, .767, 3.42, .329, p.frame)
  planter(b, -2.874, .209, -1.625, .765, 3.255, .397, p.frame, true)
  for (const s of [-1, 1]) {
    for (const z of [-2.977, .173]) b.box(p.frame, s * 2.301, 1.488, z, .129, 2.565, .129)
    b.box(p.frame, s * 2.305, 2.779, -1.4, .163, .167, 3.783)
    b.lit(p.line, s * 2.2, 2.729, -1.4, .047, .025, 3.628)
  }
  for (let i = 0; i < 20; i++) b.box(p.wood, 0, 2.923, -3.267 + .197 * i, 5.155, .113, .109)
  for (let i = 0; i < 10; i++) {
    const y = 2.692 - .387 * Math.sin(Math.PI * i / 10)
    const y2 = 2.692 - .387 * Math.sin(Math.PI * (i + 1) / 10)
    b.beam(p.frame, -2.3 + i * .46, y, .186, -1.84 + i * .46, y2, .186, .011)
    b.lamp(ivory, -2.3 + i * .46, y - .051, .186, .048, .073, .048)
  }
  seating(b, p, 0, .209, -2.19, 3.19)
  teaTable(b, p, 0, .209, -1.071)
  for (const s of [-1, 1]) pendant(b, p, s * 1.58, 2.9, -1.856, .941)
  b.glow(p.line, 0, .219, -1.826, 5.91, 3.61)
}

function parking(b, p) {
  b.box(0x515966, 0, PARKING_Y / 2, 0, 6.865, PARKING_Y, 6.91)
  b.box(dark, 0, 1.147, -3.231, 6.708, 2.223, .136)
  b.label('FUTIAN    /    69', p.line, 0, 1.269, -3.308, 3.043, .782, Math.PI)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) b.box(p.wood, s * (1.918 + .163 * i), 1.136, -3.342, .115, 2.188, .081)
  }
  b.shadow(0, .047, -2.844, 7.29, 1.633)
  b.shadow(-2.57, .046, -1.527, 1.38, .916)
  for (let i = 0; i < 36; i++) b.box(p.roof, -3.212 + .184 * i, 1.191, -3.127, .144, 2.123, .117)
  b.box(p.frame, 0, 1.483, -3.034, 1.547, 1.282, .084)
  b.label('P', ivory, 0, 1.483, -2.981, 4.35, 1.085)
  b.box(p.frame, 0, 2.286, -3.161, 6.893, .121, .433)
  b.lit(p.line, 0, 2.242, -2.936, 6.657, .038, .026)
  for (const s of [-1, 1]) {
    b.lit(0xe5dacb, s * 1.527, .041, .067, .064, .008, 5.651)
    b.box(p.frame, s * 1.915, 1.377, -2.625, .119, 2.685, .119)
    b.box(p.frame, s * 1.915, 2.742, -.527, .153, .082, 4.386)
    b.lit(p.line, s * 1.915, 2.692, -.527, .106, .028, 4.233)
    b.glow(p.line, s * 1.915, .049, -.527, 2.39, 6)
    b.box(p.frame, s * .888, .105, -2.61, .678, .139, .17)
    b.lit(p.line, s * .888, .153, -2.52, .402, .047, .018)
    b.lit(p.line, s * 1.3, .042, 2.897, .524, .009, .065)
  }
  b.box(p.frame, 2.651, .41, -1.968, 1.022, .735, 1.284)
  b.box(p.wood, 2.651, .827, -1.968, 1.065, .111, 1.347)
  for (let j = 0; j < 3; j++) b.box(p.roof, 2.659, .201 + .217 * j, -1.309, .907, .136, .045)
  potPlant(b, 2.651, .886, -2.245, .591, p.frame)
  // 充电桩和悬挂的充电线
  b.box(p.wall, -2.57, .932, -1.527, .567, 1.799, .31)
  b.box(dark, -2.57, 1.351, -1.353, .48, .709, .052)
  b.label('EV', p.line, -2.57, 1.351, -1.314, .829, .214)
  b.lit(p.line, -2.57, 1.806, -1.353, .423, .049, .022)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 12, c = (i + 1) * Math.PI / 12
    b.beam(dark, -2.895 + .246 * Math.cos(a), 1.279 - .935 * Math.sin(a), -1.23,
      -2.895 + .246 * Math.cos(c), 1.279 - .935 * Math.sin(c), -1.23, .026)
  }
  planter(b, 2.827, PARKING_Y, 1.58, .931, 2.323, .414, p.frame)
  potPlant(b, -2.773, PARKING_Y, 2.477, .849, p.frame)
}

function empty(b, id) {
  for (let i = -3; i <= 3; i++) {
    b.box(0x3a475a, i, .002, 0, .02, .004, 7.031)
    b.box(0x3a475a, 0, .002, i, 7.031, .004, .02)
  }
  b.disk(0x566983, 0, .01, 0, 1.27, .009)
  b.disk(0x38495e, 0, .02, 0, 1.24, .009)
  b.label(id, 0x91a1b0, 0, .028, 0, 6.12, 1.53, 0, -quarter)
}

export function makeModule(materials, type, style, id) {
  const b = new Batch(materials)
  const p = palettes[style]
  switch (type) {
    case 'villa':
    case 'home': home(b, p, type === 'villa'); break
    case 'studio': studio(b, p); break
    case 'garden': garden(b, p); break
    case 'parking': parking(b, p); break
    default: empty(b, id)
  }
  return b.end()
}
