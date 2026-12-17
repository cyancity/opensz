import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sportsCar } from './sportsCar.js'
import { cityCar } from './cityCar.js'
import { EXTRA_TYPES } from './trafficModels.js'
import { ART } from './fleetAtlas.js'
import { TYPES } from './trafficFlow.js'

const BODY = 'paint'
const WHITE = 0xf0f4f6, RUBBER = 0x171b23, GRILLE = 0x111720, CHROME = 0xb7c3cb
const GLASS = 0x273c51
export const PART = {
  paint: 1, glass: 2, head: 3, tail: 4, led: 5, plate: 6, route: 7,
  wheel: 8, leftDoor: 12, rightDoor: 13,
}

// Rings go from left sill, across the roof, to right sill, back to front (+z).
// A shared index strip keeps the bonnet, wheel arches and tumblehome smooth.
function loft(rings) {
  const pos = [], idx = []
  const n = rings[0].length
  for (let i = 0; i < rings.length; i++) {
    for (let j = 0; j < n; j++) {
      pos.push(...rings[i][j])
      if (i === 0) continue
      const a = (i - 1) * n + j, b = (i - 1) * n + (j + 1) % n
      idx.push(a, a + n, b + n, a, b + n, b)
    }
  }
  for (const side of [0, 1]) {
    const ring = rings[side * (rings.length - 1)]
    const base = pos.length / 3
    for (const v of ring) pos.push(...v)
    for (let i = 1; i < n - 1; i++) {
      if (side) idx.push(base, base + i + 1, base + i)
      else idx.push(base, base + i, base + i + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function finish(g, color, part, tile) {
  const n = g.attributes.position.count
  const c = new T.Color(color === BODY ? 0xffffff : color)
  const rgb = new Float32Array(n * 3)
  const uv = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    c.toArray(rgb, i * 3)
    if (tile) {
      const [x, y, w, h] = tile
      uv[2 * i] = (x + 3 + (w - 6) * g.attributes.uv.getX(i)) / 1024
      uv[2 * i + 1] = 1 - (y + 3 + (h - 6) * (1 - g.attributes.uv.getY(i))) / 1024
    } else {
      uv[2 * i] = 0.875
      uv[2 * i + 1] = 1 - 992 / 1024
    }
  }
  const tag = color === BODY ? PART.paint : part || 0
  g.setAttribute('finish', new T.Float32BufferAttribute(new Float32Array(n).fill(tag), 1))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  return g
}

export function fleetShape(kind, detail) {
  const spec = TYPES[kind]
  const bus = kind === 'bus', taxi = kind === 'taxi', suv = kind === 'suv'
  const L = spec.length / 2, W = spec.width / 2, H = spec.height, R = spec.wheel
  const axles = bus ? [-3.07, 3.16] : [-L * 0.59, L * 0.603]
  const parts = []
  const add = (g, color, part, tile) => parts.push(finish(g, color, part, tile))
  const box = (c, x, y, z, w, h, d, tag) =>
    add(new T.BoxGeometry(w, h, d).translate(x, y, z), c, tag)
  const sticker = (tile, x, y, z, w, h, yaw, tag) =>
    add(new T.PlaneGeometry(w, h).rotateY(yaw).translate(x, y, z), 0xffffff, tag, tile)
  function rail(color, a, b, radius) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b)
    const delta = to.clone().sub(from)
    const g = new T.CylinderGeometry(radius, radius, delta.length(), 6, 1, true)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()))
    g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
    add(g, color)
  }
  // Use the same cross-sections to form a bevel around the silhouette and cut
  // real wheel openings, rather than placing tyre discs over the bodywork.
  const arch = R + (bus ? 0.05 : 0.035)
  const extra=EXTRA_TYPES[kind]
  if(extra){
    const create=extra.sport?sportsCar:cityCar
    create({kind,detail,spec,add,box,rail,sticker,loft,PART,ART,BODY})
  }else{
  const sill = bus ? 0.255 : 0.166
  const belt = bus ? 1.03 : suv ? 1.03 : taxi ? 0.98 : 0.93
  const taper = bus ? 0.17 : 0.44
  const sections = [-L, -L + taper * 0.32, -L + taper, L - taper, L - taper * 0.32, L]
  for (const z of axles) {
    sections.push(z - arch - 0.03, z + arch + 0.03)
    const segments = detail ? 10 : 2
    for (let i = 0; i <= segments; i++) sections.push(z + arch * Math.cos(i * Math.PI / segments))
  }
  sections.sort((a, b) => a - b)
  add(loft(sections.map(z => {
    const edge = Math.max(0, 1 - (L - Math.abs(z)) / taper)
    const half = W - (bus ? 0.14 : 0.146) * edge ** 2
    const d = Math.min(Math.abs(z - axles[0]), Math.abs(z - axles[1]))
    const base = d < arch + 1e-6 ? R + Math.sqrt(Math.max(0, arch * arch - d * d)) : sill
    const nose = Math.max(0, z - L + 1.06) / 1.06
    const y = bus ? H - 0.29 : belt - edge * (z < 0 ? 0.045 : 0.075) - 0.09 * nose
    const bevel = bus ? 0.06 : 0.045
    if (detail) {
      const lip = Math.min((y - base) * 0.25, 0.071)
      const chin = edge * Math.sign(z) * (bus ? 0.02 : 0.081)
      return [[-half + 0.065, base, z - chin], [-half + 0.009, base + lip, z],
        [-half, y - 0.091, z], [-half + 0.021, y - 0.038, z - chin * 0.35],
        [-half + 0.102, y, z - chin * 0.71], [0, y + 0.022, z - chin * 0.71],
        [half - 0.102, y, z - chin * 0.71], [half - 0.021, y - 0.038, z - chin * 0.35],
        [half, y - 0.091, z], [half - 0.009, base + lip, z], [half - 0.065, base, z - chin]]
    }
    return [[-half + 0.025, base, z], [-half, y - bevel, z], [-half + bevel, y, z],
      [0, y + 0.022, z], [half - bevel, y, z], [half, y - bevel, z], [half - 0.025, base, z]]
  })), bus ? WHITE : BODY)
  box(RUBBER, 0, bus ? 0.668 : 0.464, 0, W * 1.51, bus ? 0.813 : 0.534, L * 1.795)

  if (bus) {
    for (const s of [-1, 1]) {
      const yaw = s * Math.PI / 2
      // Window band, waist strip, passenger doors on the kerb side.
      box(GRILLE, s * W, 2.021, 0, 0.036, 1.51, 10.52)
      box(BODY, s * (W - 0.008), 1.13, 0, 0.04, 0.265, 10.52)
      box(BODY, s * (W - 0.009), 0.642, -0.02, 0.045, 0.8, 4.89)
      box(BODY, s * (W - 0.009), 0.642, -4.45, 0.045, 0.8, 1.55)
      box(BODY, s * (W - 0.009), 0.642, 4.49, 0.045, 0.8, 1.46)
      if (!detail) continue
      for (let i = 0; i < 8; i++) {
        const z = -4.55 + i * 1.3
        sticker(ART.window, s * (W + 0.021), 2.04, z, 1.249, 1.364, yaw, PART.glass)
      }
      sticker(ART.bus, s * (W + 0.018), 0.804, s < 0 ? -1.55 : 0, s < 0 ? 1.73 : 4.78, 0.72, yaw)
      if (s < 0) {
        for (const z of [0, 4.55]) {
          box(GRILLE, -W - 0.026, 1.46, z, 0.013, 2.44, 1.28)
          box(0xf4c869, -W - 0.037, 0.37, z, 0.009, 0.055, 1.22, PART.led)
          box(0xffe4bc, -W - 0.037, 2.62, z, 0.009, 0.065, 1.22, PART.led)
          for (const offset of [-0.45, 0.45]) box(0xeead4a, -W - 0.037, 1.24, z + offset, 0.009, 1.61, 0.039)
          sticker(ART.leftDoor, -W - 0.05, 1.46, z - 0.32, 0.64, 2.44, yaw, PART.leftDoor)
          sticker(ART.rightDoor, -W - 0.05, 1.46, z + 0.32, 0.64, 2.44, yaw, PART.rightDoor)
        }
        sticker(ART.route, -W - 0.04, 2.48, 2.45, 2.37, 0.298, yaw, PART.route)
      }
      rail(GRILLE, [s * 1.08, 2.67, L - 0.1], [s * 1.516, 2.67, L + 0.22], 0.032)
      box(GRILLE, s * 1.516, 2.404, L + 0.22, 0.18, 0.53, 0.14)
      for (let i = 0; i < 4; i++) box(0xff9c1e, s * (W + 0.02), 0.47, -4.82 + i * 3.2, 0.013, 0.065, 0.128, PART.led)
    }
    box(0xdde3e4, 0, 3.036, -0.24, 1.87, 0.328, 5.8)
    if (detail) {
      for (const z of [-1.98, -0.46, 1.06]) {
        add(new T.CylinderGeometry(0.598, 0.598, 0.029, 18).translate(0, H, z), 0x6b7378)
        for (let i = -3; i <= 3; i++) box(CHROME, 0, H + 0.016, z + i * 0.15, 1.31, 0.022, 0.031)
      }
    }
    for (const s of [-1, 1]) {
      box(BODY, 0, 0.58, s * L, 2.21, 0.658, 0.04)
      box(GRILLE, 0, 1.88, s * L, 2.225, 1.947, 0.039)
      box(GLASS, 0, 1.772, s * (L + 0.021), 2.13, 1.425, 0.012, PART.glass)
      sticker(ART.route, 0, 2.666, s * (L + 0.023), 2.132, 0.297, s > 0 ? 0 : Math.PI, PART.route)
      if (detail) {
        if (s > 0) {
          sticker(ART.windshield, 0, 1.772, L + 0.031, 2.13, 1.425, 0, PART.glass)
          for (const x of [-0.51, 0.51]) rail(GRILLE, [x + 0.31, 1.12, L + 0.043], [x - 0.51, 1.29, L + 0.043], 0.016)
          box(GRILLE, 0, 0.719, L + 0.024, 2.153, 0.29, 0.023)
          box(CHROME, 0, 0.882, L + 0.026, 2.153, 0.027, 0.023)
          box(CHROME, 0, 0.713, L + 0.041, 0.282, 0.085, 0.016)
        } else {
          sticker(ART.window, 0, 1.772, -L - 0.031, 2.13, 1.425, Math.PI, PART.glass)
          for (let i = 0; i < 4; i++) box(GRILLE, 0, 0.64 + i * 0.058, -L - 0.025, 1.24, 0.032, 0.037)
        }
      }
    }
  } else {
    const base = belt - 0.026, side = W - 0.053
    const roof = taxi ? WHITE : BODY
    const back = suv ? -L + 0.335 : taxi ? -L + 0.464 : -L + 0.589
    const top = suv ? -1.422 : taxi ? -1.275 : -1.006
    const front = L * 0.524
    const y = H - 0.065
    const crown = side - 0.172
    const profile = [
      [back, belt + 0.012], [top - 0.123, y - 0.089], [top, y],
      [0.254, y], [0.409, y - 0.054], [front, belt + 0.012],
    ]
    add(loft(profile.map(([z, cap]) => {
      const high = (cap - base) / (y - base)
      const shoulder = side - high * 0.172
      return [[-side, base, z], [-shoulder, cap - 0.026, z],
        [shoulder, cap - 0.026, z], [side, base, z]]
    })), GLASS, PART.glass)
    add(loft([[top - 0.126, y - 0.053], [top + 0.082, H - 0.035], [0.23, H - 0.035], [0.404, y - 0.013]]
      .map(([z, cap]) => [[-crown - 0.054, cap - 0.114, z], [-crown, cap, z], [0, cap + 0.035, z],
        [crown, cap, z], [crown + 0.054, cap - 0.114, z]])), roof)
    if (taxi) {
      box(WHITE, 0, H + 0.091, 0, 0.594, 0.193, 0.224)
      for (const s of [-1, 1]) sticker(ART.roof, 0, H + 0.096, s * 0.114, 0.497, 0.166, s > 0 ? 0 : Math.PI, PART.led)
    }
    for (const s of [-1, 1]) {
      const x = s * side
      rail(roof, [x, base, back + 0.038], [s * crown, y - 0.069, top + 0.044], suv ? 0.086 : 0.065)
      rail(roof, [x, base, front - 0.023], [s * crown, y - 0.049, 0.364], 0.04)
      if (!detail) continue
      rail(GRILLE, [x, base, -0.27], [s * crown, y - 0.052, -0.27], 0.047)
      rail(CHROME, [x, belt + 0.001, back], [x, belt + 0.001, front], 0.014)
      box(GRILLE, s * (W + 0.01), belt + 0.035, 0.863, 0.31, 0.079, 0.164)
      box(roof, s * (W + 0.092), belt + 0.103, 0.872, 0.201, 0.111, 0.153)
      box(RUBBER, s * (W - 0.03), 0.193, 0, 0.054, 0.09, 1.825)
      for (const z of [-0.934, 0.019]) box(CHROME, s * (W - 0.001), belt - 0.145, z, 0.031, 0.036, 0.166)
      for (const z of [-0.27, 0.954]) rail(0x38434d, [s * (W - 0.02), 0.245, z], [s * W, belt - 0.063, z], 0.006)
      if (taxi) sticker(ART.taxi, s * (W + 0.003), 0.596, 0.373, 0.897, 0.266, s * Math.PI / 2)
      if (suv) rail(CHROME, [s * 0.596, H, top], [s * 0.596, H, 0.236], 0.024)
    }
    if (detail) {
      // Glazed trapezoids, kept just above the shell. Flip the rear pane's x
      // order to keep its outside face visible and its lettering upright.
      for (const s of [-1, 1]) {
        const [z1, y1] = profile[s > 0 ? 4 : 1]
        const [z2, y2] = profile[s > 0 ? 5 : 0]
        const pane = new T.PlaneGeometry(1, 1)
        const pos = pane.attributes.position
        for (let i = 0; i < 4; i++) {
          const topEdge = i < 2
          pos.setXYZ(i, s * (i % 2 ? 1 : -1) * (topEdge ? crown : side - 0.026),
            (topEdge ? y1 : y2) - 0.014, (topEdge ? z1 : z2) + s * 0.009)
        }
        pane.computeVertexNormals()
        add(pane, 0xffffff, PART.glass, ART.windshield)
      }
      box(GRILLE, 0, 0.38, L, 1.316, 0.221, 0.039)
      box(GRILLE, 0, 0.268, -L, 1.341, 0.095, 0.042)
      box(GRILLE, 0, 0.654, L + 0.011, 1.538, 0.152, 0.035)
      box(GRILLE, 0, 0.707, -L - 0.009, 1.535, 0.157, 0.03)
      box(0x303847, 0, 0.183, L - 0.013, 1.396, 0.049, 0.12)
      for (let i = 0; i < 3; i++) box(0x474f59, 0, 0.315 + i * 0.057, L + 0.021, 1.22, 0.015, 0.011)
      box(CHROME, 0, 0.692, L + 0.013, 0.846, 0.025, 0.034)
      box(0xce2127, 0, belt - 0.211, -L - 0.016, 1.44, 0.033, 0.021, PART.tail)
    }
  }
  // End lamps and plates. Keep luminous trim in a single opaque batch.
  for (const s of [-1, 1]) {
    const x = s * (bus ? 0.905 : 0.573)
    const y = bus ? 0.667 : 0.656
    const z = L + (bus ? 0.034 : 0.018)
    box(0xddeeff, x, y, z, 0.36, 0.087, 0.035, PART.head)
    box(0xf93221, x, y + 0.052, -z, 0.37, 0.102, 0.042, PART.tail)
    if (detail) {
      box(0xf4f8ff, x + s * 0.144, y - 0.061, z, 0.057, 0.126, 0.035, PART.head)
      box(0xe62f20, x + s * 0.143, y - 0.041, -z, 0.053, 0.123, 0.042, PART.tail)
      sticker(ART.plate, 0, s > 0 ? 0.397 : 0.472, s * (L + 0.04), 0.456, 0.143, s > 0 ? 0 : Math.PI, PART.plate)
    }
  }
  }
  for(const s of [-1,1]){
    for (const zAxle of axles) {
      const xWheel = s * (W - 0.115)
      const tire = new T.CylinderGeometry(R, R, 0.246, detail ? 20 : 8)
      // The inner wheel face is hidden by the body. Keep the full tyre radius.
      if (!detail) {
        const skip = tire.groups[s > 0 ? 1 : 2], a = tire.index.array
        tire.setIndex(new T.BufferAttribute(new Uint16Array([...a.slice(0,skip.start),...a.slice(skip.start+skip.count)]),1))
        tire.clearGroups()
      }
      add(tire.rotateZ(Math.PI / 2).translate(xWheel, R, zAxle), RUBBER)
      if (detail) {
        const rim = new T.CircleGeometry(R * (bus ? 0.7 : 0.754), 20)
        rim.rotateY(s * Math.PI / 2).translate(s * (W + 0.01), R, zAxle)
        add(rim, 0xffffff, PART.wheel + (s > 0 ? 1 : 0) + (bus ? 2 : 0), bus ? ART.hub : ART.alloy)
        // Recess behind the tire hides the underside in low-angle views.
        const liner = new T.CylinderGeometry(arch - 0.003, arch - 0.003, 0.129, 16)
        add(liner.rotateZ(Math.PI / 2).translate(s * (W - 0.312), arch, zAxle), RUBBER)
      }
    }
  }
  const merged = mergeGeometries(parts)
  parts.forEach(g => g.dispose())
  return merged
}
