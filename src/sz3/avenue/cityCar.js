// Distances in metres. Profile stations use fractions of half length and height.
// belt = centre height, rake, rear haunch, nose height, boot height.
// roof = rear foot, roof stations (z, height), front foot.
// window = quarter-light tip, kick-up, A pillar foot, B pillar, side inclination.
const profiles = {
  qin: {
    belt: [.646, .024, .012, .546, .642], corner: .812,
    roof: [-.761, [-.446, .957], [-.309, .989], [-.125, 1], [.092, .99], [.17, .951], .531],
    window: [-.615, .063, .451, -.087, .33], glass: 0x304b60,
  },
  han: {
    belt: [.648, .035, .025, .518, .664], corner: .782,
    roof: [-.836, [-.516, .912], [-.348, .975], [-.167, 1], [.026, .988], [.112, .948], .491],
    window: [-.688, .094, .403, -.116, .37], glass: 0x20374c,
  },
  modely: {
    belt: [.617, .061, .034, .472, .695], corner: .754,
    roof: [-.894, [-.579, .893], [-.368, .966], [-.148, 1], [.045, .983], [.19, .918], .581],
    window: [-.717, .129, .48, -.061, .38], glass: 0x172c3a,
  },
  camry: {
    belt: [.658, .017, .031, .545, .658], corner: .804,
    roof: [-.721, [-.371, .963], [-.286, .993], [-.113, 1], [.069, .991], [.143, .965], .484],
    window: [-.541, .081, .383, -.098, .31], glass: 0x354d5e,
  },
  l9: {
    belt: [.617, .008, .004, .548, .615], corner: .862,
    roof: [-.937, [-.837, .969], [-.774, .995], [-.365, 1], [.126, .994], [.24, .951], .556],
    window: [-.816, .009, .482, -.044, .222], glass: 0x192a36,
  },
}

const black = 0x101721, satin = 0x475565, silver = 0xc3d0d9
const white = 0xe2f3ff, red = 0xff2721, ruby = 0x540f1e
const mix = (a, b, t) => a + (b - a) * t

export function cityCar({ kind, detail, spec, add, box, rail, sticker, loft, PART, ART, BODY }) {
  const W = spec.width / 2, L = spec.length / 2, H = spec.height, R = spec.wheel
  const qin = kind === 'qin', han = kind === 'han', tesla = kind === 'modely'
  const camry = kind === 'camry', suv = kind === 'l9'
  const { belt, roof, window: windows, corner, glass } = profiles[kind]
  const [level, rake, haunch, nose, boot] = belt
  const [quarter, lift, vent, post, lean] = windows
  const end = L - .036, sill = suv ? .202 : tesla ? .174 : .148
  const axles = [-L * .59, L * .603]
  const sides = [-1, 1]

  function waist(t) {
    const ridge = level - rake * t + haunch * Math.max(0, 1 - Math.abs(t + .64) / .38)
    const f = Math.max(0, (Math.abs(t) - .5) * 2)
    return H * mix(ridge, t > 0 ? nose : boot, f * f)
  }

  // Two flat facets at each corner, shared by the wraparound lenses below.
  const inset = (1 - corner) * W
  function halfWidth(z) {
    const d = end - Math.abs(z)
    return W - inset * (d < .105 ? 1 - .61 * d / .105 : .39 * Math.max(0, (.39 - d) / .285))
  }
  const sections = detail ? [0] : []
  const segments = detail ? 6 : 4
  // Oversize the polygon by its apothem so even chord midpoints clear the tyre.
  const arch = (R + (detail ? .029 : .014)) / Math.cos(Math.PI / (2 * segments))
  for (const s of sides) {
    sections.push(s * end, s * (end - .105), s * (end - .39))
  }
  for (const z of axles) {
    sections.push(z - arch - .035, z + arch + .035)
    for (let i = 0; i <= segments; i++) sections.push(z + arch * Math.cos(i * Math.PI / segments))
  }
  sections.sort((a, b) => a - b)
  add(loft(sections.map(z => {
    const d = Math.min(Math.abs(axles[0] - z), Math.abs(axles[1] - z))
    const base = d > arch + 1e-6 ? sill : R + Math.sqrt(Math.max(0, arch * arch - d * d))
    const w = halfWidth(z), y = waist(z / end)
    const lip = Math.min(.065, (y - base) * .24)
    const door = Math.max(0, 1 - Math.abs(z) / (.45 * L))
    const cut = camry ? .133 + .038 * z / L : han ? .081 : tesla ? .097 + .054 * door : .103
    const crease = Math.max(base + lip * 1.3, y - cut)
    const hollow = door * (camry ? .057 : tesla ? .041 : suv ? .009 : .023)
    const side = detail
      ? [[w - .053 - hollow, base], [w - .009 - hollow, base + lip + hollow], [w, crease],
         [w - (suv ? .009 : .021), y - .034], [w - .103, y]]
      : [[w - .019, base], [w, y - .047]]
    return [...side.map(([x, h]) => [-x, h, z]), [0, y + .023, z],
      ...side.reverse().map(([x, h]) => [x, h, z])]
  })), BODY)
  box(black, 0, (sill + 2 * R) / 2, 0, 2 * (W - .252), 2 * R - sill, 1.74 * L)

  // The glass and pillars share an inclined plane on each side. The roof
  // crown continues into both screens, including the Model Y's glass spine.
  const flank = y => W * .901 + (level * H - y) * lean
  const roofTrim = suv ? .052 : tesla || han ? .009 : 0
  const roofH = H - (detail ? roofTrim : tesla ? 0 : .003)
  const canopy = roof.map(p => Array.isArray(p) ? [p[0], p[1] * roofH] : [p, waist(p) + .029])
  const last = canopy.length - 1
  function ceiling(t) {
    const i = canopy.findIndex(([z]) => z >= t)
    const [a, h] = canopy[i - 1], [b, k] = canopy[i]
    return mix(h, k, (t - a) / (b - a))
  }
  const cage = detail ? canopy : [canopy[0], canopy[1], canopy[3], canopy[5], canopy[last]]
  add(loft(cage.map(([t, h]) => {
    const z = t * end, low = waist(t) - .049, high = h - .054
    const a = flank(low), b = flank(high)
    if (!detail) return [[-a, low, z], [-b, high, z], [0, h, z], [b, high, z], [a, low, z]]
    return [[-a, low, z], [-b, high, z], [-b + .082, h - .012, z], [0, h, z],
      [b - .082, h - .012, z], [b, high, z], [a, low, z]]
  })), detail ? BODY : glass, detail ? 0 : PART.glass)
  function skyPane(stations, tint) {
    add(loft(stations.map(([t, h]) => {
      const x = flank(h - .054) - .084, z = t * end
      return [[-x, h - .018, z], [-x, h - .003, z], [0, h + .009, z],
        [x, h - .003, z], [x, h - .018, z]]
    })), tint, PART.glass)
  }
  if (!detail) {
    if (!tesla) {
      add(loft(cage.slice(1, -1).map(([t, h]) => {
        const x = flank(h - .054), z = t * end
        return [[-x, h - .074, z], [-x, h - .044, z], [0, h + .003, z],
          [x, h - .044, z], [x, h - .074, z]]
      })), BODY)
    }
  } else if (tesla) skyPane(canopy, glass)
  else {
    skyPane(canopy.slice(0, 2), glass)
    skyPane(canopy.slice(-2), glass)
    if (han || suv) skyPane(canopy.slice(2, -2), 0x13222f)
  }

  const stations = canopy.slice(1, -1).map(([t]) => t).filter(t => t > quarter && t < vent)
  const panes = [quarter, ...stations, vent]
  const upper = t => ceiling(t) - (suv ? .098 : .083)
  function lower(t) {
    const kick = lift * Math.max(0, 1 - (t - quarter) / (suv ? .08 : .23))
    return Math.min(upper(t) - .023, waist(t) + .012 + kick)
  }
  function sideDetails(s) {
    function strip(ts, color, floor, top, offset, tag) {
      add(loft(ts.map(t => {
        const a = floor(t), b = top(t), z = t * end
        const x = s * (flank(a) + offset), u = s * (flank(b) + offset)
        return [[x - .006, a, z], [u - .006, b, z], [u + .006, b, z], [x + .006, a, z]]
      })), color, tag)
    }
    strip(panes, glass, lower, upper, .005, PART.glass)
    const trim = tesla || suv ? black : silver
    strip([quarter, panes[1], panes[2], vent], trim, t => lower(t) - .014, t => lower(t) + .006, .011)
    for (const t of suv ? [post, -.469] : [post]) {
      strip([t - .022, t + .022], black, t => waist(t) + .015, upper, .014)
    }
    const mirror = vent - .073, h = waist(mirror)
    rail(black, [s * (W - .119), h + .036, mirror * end],
      [s * (W + .064), h + .089, mirror * end], .028)
    box(tesla ? black : BODY, s * (W + .076), h + .109, mirror * end, .187, .096, .147)
    for (const t of [post + .075, post - .307]) {
      box(han || tesla || suv ? satin : silver, s * (W - .002), waist(t) - .119, t * end, .024, .027, .16)
    }
    const a = axles[0] + arch + .041, b = axles[1] - arch - .041
    box(tesla || suv ? black : satin, s * (W - .027), sill + .046, (a + b) / 2, .053, .075, b - a)
  }
  if (detail) sides.forEach(sideDetails)
  if (detail && suv) {
    box(black, 0, roofH + .013, .126 * end, .264, .051, .165)
    box(BODY, 0, roofH + .039, .12 * end, .241, .026, .143)
    box(black, 0, .958 * roofH, -.866 * end, 1.54 * W, .048, .241)
  }

  // A flat trapezoid for grille bars, diffusers and plate recesses.
  // Horizontal sizes are half widths in units of W. Depth is measured outwards.
  function panel(dir, color, low, high, bottom, top, depth = .007, centre = 0) {
    const offsets = dir > 0 ? [-.004, depth] : [-depth, .004]
    add(loft(offsets.map(d => {
      const z = dir * end + d
      return [[W * (centre - bottom), low, z], [W * (centre - top), high, z],
        [W * (centre + top), high, z], [W * (centre + bottom), low, z]]
    })), color)
  }

  // Sweep a rectangular section along x. A path starting at zero crosses
  // the whole car. Otherwise it produces a matched pair of separate lamps.
  function band(dir, color, tag, path, depth, pad = 0) {
    const turn = corner + .61 * (1 - corner)
    // Insert a station at the bumper fold to keep the lens outside the paint.
    const [tip, tipY, height] = path[path.length - 1]
    if (tip > turn) {
      const [, h, thick] = path[path.length - 2]
      const bend = [turn, mix(h, tipY, .42), mix(thick, height, .42)]
      path = path.slice(0, -1).concat([bend], detail ? [[tip, tipY, height]] : [])
    }
    if (!detail && path.length > 3) path = [path[0], ...path.slice(-2)]
    const left = path.map(([x, y, h]) => [-x, y, h]).reverse()
    const runs = path[0][0] === 0 ? [left.concat(path.slice(1))] : [left, path]
    for (const run of runs) {
      add(loft(run.map(([u, y, h]) => {
        const f = Math.max(0, (Math.abs(u) - corner) / (1 - corner))
        const back = f <= .61 ? .105 * f / .61 : .105 + .285 * (f - .61) / .39
        const x = W * u + Math.sign(u) * f * depth * .53
        const z = dir * (end - back + depth)
        const a = y - (h + pad) / 2, b = y + (h + pad) / 2
        const inner = z - dir * (depth + .044)
        return [[x, a, Math.min(z, inner)], [x, a, Math.max(z, inner)],
          [x, b, Math.max(z, inner)], [x, b, Math.min(z, inner)]]
      })), color, tag)
    }
  }
  function light(dir, path) {
    if (detail) band(dir, dir > 0 ? black : ruby, 0, path, .013, .043)
    band(dir, dir > 0 ? white : red, dir > 0 ? PART.head : PART.tail, path, .021)
  }

  const rear = boot * H
  const f = nose * H - .123, r = rear - .139
  const chin = sill + .066
  if (qin) {
    // Qin Plus DM-i: wide dragon mouth, silver brow, stepped arrow lamps.
    panel(1, black, chin, f - .047, .715, .476)
    light(1, [[.398, f - .028, .023], [.572, f, .071], [corner, f + .01, .052], [.949, f + .063, .019]])
    light(-1, [[0, r, .026], [.414, r, .032], [.641, r + .019, .086],
      [corner, r + .023, .071], [.951, r + .038, .016]])
    if (detail) {
      band(1, silver, 0, [[0, f + .005, .077], [.367, f + .009, .046], [.596, f + .052, .014]], .016)
      for (let i = 0; i < 4; i++) {
        const y = mix(chin, f - .047, .14 + i * .21), w = .642 - i * .05
        panel(1, satin, y, y + .011, w, w, .015)
      }
      for (const s of sides) panel(1, black, chin + .043, f - .097, .054, .102, .012, s * .687)
    }
  } else if (han) {
    // Han EV: closed upper face, low air curtain and three diagonal tail knots.
    panel(1, black, chin, chin + .133, .694, .468)
    band(1, silver, 0, [[0, f - .016, .078], [.341, f, .044], [.609, f + .045, .014]], .011)
    light(1, [[.333, f - .017, .018], [.624, f, .052], [corner, f + .008, .038], [.967, f + .062, .012]])
    light(-1, [[0, r + .023, .022], [.472, r + .023, .028], [corner, r + .032, .034], [.967, r + .074, .017]])
    if (detail) {
      band(1, black, 0, [[.547, chin + .071, .047], [.707, chin + .118, .193],
        [corner, f - .102, .054], [.908, f - .061, .018]], .014)
      for (let i = 0; i < 3; i++) {
        const x = .475 + i * .096
        band(-1, red, PART.tail, [[x, r - .058, .019], [x + .067, r + .007, .031]], .023)
      }
    }
  } else if (tesla) {
    // Original Model Y: grille-free snout, upswept eyes, two hooked rear lenses.
    panel(1, black, chin, chin + .101, .608, .514)
    light(1, [[.446, f - .069, .016], [.592, f - .028, .075], [corner, f + .008, .087], [.955, f + .104, .018]])
    light(-1, [[.331, r - .047, .013], [.527, r, .061], [corner, r + .019, .077], [.971, r + .034, .025]])
    if (detail) {
      band(-1, red, PART.tail, [[.524, r - .086, .018], [.724, r - .068, .033], [corner, r - .024, .039]], .024)
      band(1, black, 0, [[.584, chin + .156, .016], [corner, chin + .141, .067], [.903, chin + .166, .017]], .012)
      box(black, 0, rear + .019, -end + .043, 1.43 * W, .028, .116)
    }
  } else if (camry) {
    // XV70: deep V above a fan of horizontal grille blades.
    panel(1, black, chin, f - .097, .773, .334)
    band(1, black, 0, [[0, f - .069, .115], [.315, f - .021, .057], [.551, f, .026]], .009)
    light(1, [[.284, f - .052, .017], [.534, f - .009, .049], [corner, f + .006, .081], [.962, f + .086, .019]])
    light(-1, [[.235, r + .022, .019], [.495, r + .004, .054], [.712, r - .024, .113],
      [corner, r, .092], [.963, r + .087, .018]])
    if (detail) {
      band(1, silver, 0, [[0, f - .117, .017], [.315, f - .058, .024], [.602, f - .036, .012]], .022)
      for (let i = 0; i < 5; i++) {
        const y = mix(chin, f - .097, .105 + i * .184), w = .718 - i * .081
        panel(1, i === 0 ? silver : satin, y, y + .016, w, w - .016, .014)
      }
      panel(-1, silver, r - .041, r - .021, .386, .441, .018)
    }
  } else {
    // L9: continuous star ring above separate low projector pods.
    panel(1, black, chin, chin + .181, .747, .609)
    light(1, [[0, f + .029, .036], [.597, f + .021, .037], [corner, f, .041], [.957, f - .032, .029]])
    light(-1, [[0, r + .029, .046], [.676, r + .029, .046], [corner, r + .016, .049], [.97, r - .018, .036]])
    for (const s of sides) {
      panel(1, black, chin + .139, f - .103, .107, .122, .012, s * .723)
      box(white, s * .723 * W, f - .182, end + .016, .164 * W, .066, .012, PART.head)
    }
    if (detail) {
      for (let i = 0; i < 3; i++) {
        const y = chin + .035 + i * .049
        panel(1, satin, y, y + .01, .682 - .041 * i, .676 - .041 * i, .015)
      }
      panel(-1, black, r + .071, r + .113, .815, .792)
    }
  }
  if (detail) {
    panel(-1, black, sill + .014, chin + (suv || tesla ? .094 : .044), .73, .649)
    band(-1, ruby, 0, [[.565, chin + .087, .017], [.754, chin + .112, .038]], .014)
  }
  for (const s of sides) {
    const y = s > 0 ? (chin + f) / 2 : r - (suv || tesla ? .283 : .218)
    if (detail) box(black, 0, y, s * (end + .017), .489, .165, .031)
    sticker(ART.plate, 0, y, s * L, .456, .143, s > 0 ? 0 : Math.PI, PART.plate)
  }
}
