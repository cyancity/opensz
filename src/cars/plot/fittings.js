// 公共家具和园艺。一组饰面会同时改变框架、木作、软装、灯带和顶面。
export const palettes = {
  cedar: {
    wall: 0xeee6d4, frame: 0x282f38, roof: 0x92664a, wood: 0xb67546, slat: 0x855334,
    cushion: 0xf7e4c9, accent: 0xc5714f, line: 0xffcf8d, pool: 0x397f87,
  },
  jade: {
    wall: 0xc6d9d4, frame: 0x173a3f, roof: 0x3e7376, wood: 0x8f705c, slat: 0x70584f,
    cushion: 0xc1dad9, accent: 0x398a81, line: 0xaaf7dc, pool: 0x327476,
  },
  sand: {
    wall: 0xf1ccb0, frame: 0x664b41, roof: 0xd8b98d, wood: 0xcf9862, slat: 0xa2714b,
    cushion: 0xf6ead3, accent: 0xaa563d, line: 0xffbc86, pool: 0x3a819a,
  },
}

const foliage = [0x235640, 0x426f4c, 0x2c603e, 0x5d7b49, 0x518867]
const leaves = b => foliage[Math.floor(b.rand() * foliage.length)]

export function potPlant(b, x, y, z, s = 1, potColor = 0x45525b) {
  b.shadow(x, y + .006, z, 1.16 * s, .95 * s)
  b.vase(potColor, x, y + .24 * s, z, .33 * s, .48 * s)
  b.disk(0x352d2a, x, y + .482 * s, z, .30 * s, .018)
  for (let j = 0; j < 13; j++) {
    const angle = j * 2.4
    const r = (.09 + .16 * b.rand()) * s
    b.leaf(leaves(b), x + r * Math.cos(angle), y + (.67 + .3 * b.rand()) * s,
      z + r * Math.sin(angle), .092 * s, .47 * s, .16 * s, -angle, .15, -.28 - r / s)
  }
}

// 插枝和冠层一起长，避免树冠悬空。季花只在少量枝梢上出现。
export function tree(b, x, y, z, scale = 1, flowering = false) {
  const s = scale
  b.shadow(x, y + .007, z, 2.17 * s, 1.84 * s)
  b.beam(0x69513d, x, y, z, x - .1 * s, y + 1.85 * s, z, .086 * s)
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4, r = (.4 + .32 * b.rand()) * s
    const tx = x + r * Math.cos(a), tz = z + r * Math.sin(a)
    const ty = y + (1.7 + j * .072 + b.rand() * .18) * s
    b.beam(0x66513f, x - .06 * s, y + (1 + j * .07) * s, z, tx, ty, tz, .036 * s)
    for (let i = 0; i < 7; i++) {
      const px = tx + (b.rand() - .5) * .67 * s, pz = tz + (b.rand() - .5) * .62 * s
      const py = ty + .36 * b.rand() * s
      b.leaf(leaves(b), px, py, pz, (.17 + b.rand() * .18) * s, .19 * s, .29 * s, a, .31 * b.rand(), i * .13)
      if (flowering && b.rand() < .36) for (let k = 0; k < 4; k++) {
        const r = .12 * s
        b.leaf(k % 2 ? 0xda739c : 0xc05384, px + Math.sin(k * 1.6) * r, py + .156 * s,
          pz + Math.cos(k * 1.6) * r, r, r * .86, r)
      }
    }
  }
}

export function planter(b, x, y, z, w, d, h, potColor = 0x45515c, flower = false) {
  b.shadow(x, y + .006, z, w * 1.08 + .648, d * 1.08 + .648)
  b.box(potColor, x, y + h / 2, z, w, h, d)
  b.box(0x242e3a, x, y + .038, z, w + .023, .076, d + .023)
  b.box(0x433b32, x, y + h, z, w - .08, .014, d - .08)
  const count = Math.ceil(w * d * 15)
  for (let i = 0; i < count; i++) {
    const a = x + (b.rand() - .5) * (w - .18), c = z + (b.rand() - .5) * (d - .18)
    b.leaf(leaves(b), a, y + h + b.rand() * .17, c, .193, .15 + b.rand() * .21, .18, i, .44, .63)
    if (flower && i % 4 === 0) b.leaf(i % 8 ? 0xe280a3 : 0xe8bdde, a, y + h + .38, c, .11, .087, .11)
  }
}

export function seating(b, p, x, y, z, width = 2.1) {
  b.shadow(x, y + .005, z, width * 1.46, 1.65)
  b.box(p.frame, x, y + .14, z, width - .2, .19, .65)
  b.box(p.wood, x, y + .24, z, width, .14, .82)
  b.cushion(p.cushion, x, y + .38, z, width - .16, .18, .78)
  b.cushion(p.cushion, x, y + .625, z - .32, width - .1, .46, .17, 0, -.135)
  for (const sign of [-1, 1]) {
    b.box(p.wood, x + sign * (width / 2 - .055), y + .43, z, .108, .37, .83)
    b.cushion(p.accent, x + sign * (width / 2 - .37), y + .63, z - .04, .37, .35, .15, -.32 * sign, -.27)
  }
}

export function teaTable(b, p, x, y, z) {
  b.shadow(x, y + .007, z, 1.37, 1.14)
  b.disk(p.frame, x, y + .172, z, .21, .344)
  b.disk(p.wood, x, y + .364, z, .496, .066)
  b.disk(p.wall, x, y + .457, z, .082, .12)
  b.disk(0x422e21, x, y + .518, z, .067, .006)
  b.box(p.cushion, x + .19, y + .414, z + .08, .21, .031, .28, .28)
}

export function pendant(b, p, x, y, z, drop) {
  b.beam(p.frame, x, y, z, x, y - drop, z, .012)
  b.disk(p.frame, x, y - drop + .09, z, .12, .064)
  b.lamp(0xffedce, x, y - drop, z, .16, .15, .16)
  b.glow(p.line, x, y - drop, z + .05, 1.33, 1.24, 0, 0)
}
