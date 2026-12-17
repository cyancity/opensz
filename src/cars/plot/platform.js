import { Batch } from './mesh.js'
import { SLOTS, CENTRE_X, PAD_SIZE } from './plotData.js'
import { palettes, planter, tree, seating } from './fittings.js'

export const PAD_Y = .08
const gold = 0xffca8c, metal = 0x65798b, graphite = 0x1b2633
const quarter = Math.PI / 2

// 屋顶与东侧主停车场标高相同，底商落在 RoofCity 的 y=-24。
function podium(b) {
  b.box(graphite, 0, -12.12, 0, 23.43, 23.76, 19.43)
  for (let i = 0; i <= 5; i++) {
    const y = -i * 3.84
    b.box(0x697282, 0, y - .26, 0, 24, .47, 20)
    b.box(0x374359, 0, y - .62, 0, 23.76, .26, 19.76)
    if (i === 0 || i === 5) b.lit(gold, 0, y - .509, 0, 23.94, .046, 19.94)
    for (const side of [-1, 1]) {
      for (let dir = 0; dir < 2; dir++) {
        const n = dir ? 11 : 13
        const edge = side * (dir ? 11.73 : 9.73)
        for (let j = 0; j < n; j++) {
          const offset = (j - (n - 1) * .5) * 1.78
          const lit = b.rand() > .55
          const color = lit ? [0xb29071, 0x997f63, 0x7a9ab3, 0x6388a1][j % 4] : i % 2 ? 0x354562 : 0x2c3a53
          const x = dir ? edge : offset, z = dir ? offset : edge
          const h = i === 5 ? 3.81 : 2.94
          b.lit(color, x, y - .82 - h * .5, z, 1.68, h, .025, dir * quarter)
          for (let k = 0; k < 2; k++) {
            b.box(0x344356, x + (dir ? .045 * side : 0), y - 1.18 - k * 1.53,
              z + (dir ? 0 : .045 * side), 1.77, .079, .112, dir * quarter)
          }
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) b.box(0x8c8d93, side * 11.92, -9.7, i * 2.1, .19, 19, .087)
    b.box(graphite, 0, -19.66, side * 9.98, 10, 1.6, .18)
    b.label('印 力 中 心', 0xffe6bf, 0, -19.65, side * 10.08, 6.6, 1.47, side < 0 ? Math.PI : 0)
  }
}

function rail(b, x, z, length, side = false) {
  const yaw = side ? quarter : 0
  b.glass(0x83b4ce, x, .626, z, length, 1.054, .035, yaw)
  b.box(metal, x, 1.16, z, length, .044, .06, yaw)
  b.box(graphite, x, .06, z, length, .118, .134, yaw)
  b.lit(gold, x, .127, z, length, .024, .055, yaw)
  const count = Math.ceil(length / 2)
  for (let i = 0; i <= count; i++) {
    const d = length * (i / count - .5)
    b.box(metal, x + (side ? 0 : d), .6, z + (side ? d : 0), .05, 1.1, .05)
  }
}

function landing(b) {
  // 原停车场 x=-21.91 的分段护栏中间留 3.6 米入口。
  b.box(graphite, 13.5, -.21, 0, 3.05, .4, 3.75)
  for (let i = 0; i < 16; i++) b.box(0x79593e, 12.094 + .188 * i, .008, 0, .181, .025, 3.5)
  for (const s of [-1, 1]) {
    rail(b, 13.495, s * 1.8, 3.1)
    b.box(graphite, 11.8, 1.37, s * 1.82, .145, 2.74, .145)
    b.lit(gold, 11.8, 1.1, s * 1.737, .073, 2.2, .015)
  }
  b.box(graphite, 11.8, 2.78, 0, .29, .36, 3.79)
  for (const s of [-1, 1]) b.label('天 台 · 西 翼', gold, 11.95 - (s < 0 ? .3 : 0), 2.79, 0, 1.8, .46, s * quarter)
  b.glow(gold, 11.8, .027, 0, 2.1, 3.6)
}

function roof(b) {
  b.box(0x303b4b, 0, -.038, 0, 24, .057, 20)
  for (let i = 0; i < 24; i++) for (let j = 0; j < 20; j++) {
    const x = i - 11.5, z = j - 9.5
    if (Math.abs(x) > 1 && Math.abs(x) < 8 && Math.abs(z) > 1 && Math.abs(z) < 8) continue
    b.box([0x546176, 0x555e6e, 0x4e586a, 0x536174][(i * 3 + j) & 3], x, -.005, z, .987, .01, .987)
  }
  for (const slot of SLOTS) {
    const x = slot.x - CENTRE_X, z = slot.z
    b.box(graphite, x, .022, z, PAD_SIZE + .075, .052, PAD_SIZE + .075)
    b.box(0x44536a, x, .059, z, PAD_SIZE, .042, PAD_SIZE)
    for (const s of [-1, 1]) {
      b.shadow(x + s * 3.647, .005, z, .987, 8.82)
      b.shadow(x, .005, z + s * 3.647, 8.82, .987)
    }
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      b.lit(0x8999ac, x + s * 3.622, .084, z + t * 3.263, .034, .009, .75)
      b.lit(0x8999ac, x + s * 3.263, .084, z + t * 3.622, .75, .009, .034)
    }
    // 地块编号留在中央通道，建筑旋转时保持不动。
    const markerZ = Math.sign(z) * .482
    b.box(graphite, x, .008, markerZ, .64, .012, .64)
    b.label(slot.id, 0xe6cfab, x, .019, markerZ, 1.88, .47, 0, -quarter)
  }
  b.label('WEST    /    69', 0xcad3df, 0, .016, 0, 1.716, .427, 0, -quarter)
  for (const s of [-1, 1]) b.lit(0x9da6b4, 0, .016, s * .228, 1.54, .011, .021)
  for (const s of [-1, 1]) {
    rail(b, 0, s * 9.92, 23.84)
    rail(b, 11.92, s * 5.86, 8.12, true)
    for (const t of [-1, 1]) {
      const x = t * 10.49, z = s * 6.7
      planter(b, x, 0, z, 1.6, 4.73, .443, 0x3e4a58, true)
      tree(b, x, .443, z + s * .65, 1.12, s * t > 0)
      b.shadow(x - t * .341, .007, z + s * .579, 3.16, 4.6)
      b.lit(gold, x - t * .815, .328, z, .013, .046, 4.53)
      b.glow(gold, x - t * .86, .025, z, 1.48, 4.96)
      planter(b, t * 5.03, 0, s * 9.42, 6.98, .55, .263)
      b.lit(gold, t * 5.03, .212, s * 9.124, 6.86, .027, .042)
    }
    for (const z of [1.34, 3.42, 5.5, 7.58, 9.21]) for (const sign of [-1, 1]) {
      b.lit(gold, sign * 1.015, .006, s * z, .058, .009, .41)
      b.glow(gold, sign * 1.015, .014, s * z, .73, 1.31)
    }
    for (const x of [2.14, 7.86, 9.71]) for (const sign of [-1, 1]) {
      b.lit(gold, sign * x, .006, s * .772, .41, .009, .058)
      b.glow(gold, sign * x, .014, s * .772, 1.31, .73)
    }
    b.box(graphite, s * 10.81, 1.19, -3.44, .072, 2.38, .072)
    b.box(graphite, s * 10.81, 2.385, -3.44, 1.37, .084, .15)
    b.lit(0xffe3b3, s * 10.81, 2.33, -3.44, 1.24, .025, .111)
    b.glow(gold, s * 10.81, .016, -3.44, 2.12, 2.25)
  }
  rail(b, -11.92, 0, 19.84, true)
  seating(b, palettes.cedar, -10.528, 0, -1.531, 1.85)
  b.disk(0x384553, -10.542, .197, -.395, .134, .391)
  b.disk(0xb38964, -10.542, .398, -.395, .357, .061)
  b.shadow(-10.542, .009, -.395, .965, .925)
  landing(b)
}

export function makePlatform(materials) {
  const b = new Batch(materials)
  podium(b)
  roof(b)
  return b.end()
}

export function highlight(materials, color) {
  const b = new Batch(materials)
  for (const s of [-1, 1]) {
    b.lit(color, s * 3.663, .025, 0, .054, .017, 7.36)
    b.lit(color, 0, .025, s * 3.663, 7.36, .017, .054)
    for (const t of [-1, 1]) {
      b.lit(color, s * 3.587, .032, t * 3.22, .095, .027, .807)
      b.lit(color, s * 3.22, .032, t * 3.587, .807, .027, .095)
      b.glow(color, s * 3.61, .053, t * 3.61, 1.36, 1.36)
    }
  }
  return b.end()
}
