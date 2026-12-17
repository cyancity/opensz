// Metres, +z forward. The caller owns the wheels, liners and final batch.
export function sportsCar({ kind, detail, spec, add, box, rail, sticker, loft, PART, ART, BODY }) {
  const gt = kind === 'gt3', m = kind === 'm4', saloon = kind === 'sclass'
  if (!gt && !m && !saloon) return

  const W = spec.width / 2, L = spec.length / 2, H = spec.height, R = spec.wheel
  const black = 0x10151c, carbon = 0x242b34, silver = 0xc4cfd7, steel = 0x687684
  const ice = 0xe2f5ff, red = 0xff2429, ruby = 0x740f1d, glass = 0x21364a
  const sides = [-1, 1]
  const sill = H * (saloon ? 0.112 : 0.093)
  const belt = H * (gt ? 0.645 : m ? 0.664 : 0.65)
  const rear = -0.59 * L, front = 0.603 * L
  const arch = R + 0.036
  const clamp = v => Math.max(0, Math.min(1, v))

  // A single loft station makes two opposite caps. Use these for thin
  // convex trim and lenses so they stay visible on mirrored surfaces.
  const panel = (color, points, tag) => add(loft([points]), color, tag)
  const face = (end, color, xy, offset, tag) =>
    panel(color, xy.map(([x, y]) => [x * W, y * H, end * (L + offset)]), tag)
  function oval(end, color, x, y, rx, ry, offset, count, tag, rake = 0) {
    const loop = []
    for (let i = 0; i < count; i++) {
      const a = 2 * Math.PI * i / count
      const dy = ry * Math.sin(a)
      loop.push([x + rx * Math.cos(a), y + dy, end * (L + offset - rake * dy)])
    }
    panel(color, loop, tag)
  }

  // Cut both arches into the sill. Keep the floor inboard of the tyres.
  const stations = detail ? [-1, -0.945, -0.84, -0.31, 0, 0.31, 0.84, 0.945, 1] : [-1, -0.86, 0, 0.86, 1]
  const sections = stations.map(t => [t * L, sill])
  const steps = detail ? (gt ? 7 : 8) : 4
  for (const axle of [rear, front]) {
    sections.push([axle - arch - 0.032, sill], [axle + arch + 0.032, sill])
    for (let i = 0; i <= steps; i++) {
      const angle = Math.PI * i / steps
      sections.push([axle + arch * Math.cos(angle), R + arch * Math.sin(angle)])
    }
  }
  sections.sort((a, b) => a[0] - b[0])
  function width(t) {
    const waist = clamp(1 - (t / 0.55) ** 2)
    const taper = clamp((Math.abs(t) - 0.8) / 0.2)
    return W * (1 - (gt ? 0.057 : m ? 0.033 : 0.016) * waist - (gt ? 0.14 : 0.11) * taper ** 2)
  }
  add(loft(sections.map(([z, bottom]) => {
    const t = z / L, w = width(t)
    const nose = clamp((t - 0.39) / 0.61), tail = clamp((-t - 0.68) / 0.32)
    const haunch = clamp(1 - ((t + 0.59) / 0.33) ** 2)
    const hood = belt - H * ((gt ? 0.205 : 0.084) * nose ** 2 + (gt ? 0.061 : 0.027) * tail)
    const shoulder = Math.max(bottom + 0.064, hood + H * (
      (gt ? 0.048 : 0.018) * haunch + (gt ? 0.065 : 0.006) * nose - 0.008))
    const lip = Math.min(0.065, (shoulder - bottom) * 0.24)
    const flank = s => [
      [s * (w - 0.044), bottom, z],
      ...(detail ? [[s * (w - 0.007), bottom + lip, z]] : []),
      [s * w, shoulder - Math.min(0.084, (shoulder - bottom) * 0.42), z],
      [s * (w - 0.104), shoulder, z],
    ]
    return [...flank(-1), [0, hood, z], ...flank(1).reverse()]
  })), BODY)
  box(black, 0, (sill + R * 1.75) / 2, 0, 2 * (W - 0.255), R * 1.75 - sill, L * 1.73)

  // Short, arched 911 greenhouse, set-back coupe, long four-door cabin.
  const [back, c, a, screen] = (gt ? [-0.705, -0.284, 0.098, 0.485]
    : m ? [-0.729, -0.364, 0.082, 0.416] : [-0.783, -0.485, 0.187, 0.523]).map(t => t * L)
  const base = belt - 0.042, side = W * (gt ? 0.865 : 0.913)
  const crown = W * (gt ? 0.663 : m ? 0.712 : 0.751)
  const top = H - 0.058
  const span = y => side - (side - crown) * (y - base) / (top - base)
  const profile = [
    [back, belt + 0.026], [c - 0.14, top - 0.077], [c, top - 0.023],
    [(a + c) / 2, top], [a, top - 0.012], [a + 0.108, top - 0.055], [screen, belt + 0.012],
  ]
  const panes = detail ? profile : [profile[0], profile[2], profile[4], profile[6]]
  add(loft(panes.map(([z, y]) => [
    [-side, base, z], [-span(y), y, z], [0, y + 0.022, z], [span(y), y, z], [side, base, z],
  ])), glass, PART.glass)
  const roof = detail ? profile.slice(1, -1) : [profile[2], profile[3], profile[4]]
  add(loft(roof.map(([z, y]) => {
    const w = span(y) + 0.012
    return [[-w, y - 0.026, z], [-w + 0.064, y + 0.022, z], [0, y + 0.058, z],
      [w - 0.064, y + 0.022, z], [w, y - 0.026, z]]
  })), m ? carbon : BODY)

  const trim = saloon ? silver : black
  for (const s of sides) {
    const pillar = (y, z) => [s * span(y), y, z]
    const roofEdge = ([z, y]) => pillar(y, z)
    rail(BODY, pillar(belt, screen), roofEdge(roof[roof.length - 1]), 0.036)
    rail(BODY, pillar(belt + 0.018, back), roofEdge(roof[0]), gt ? 0.074 : 0.058)
    if (!detail) continue
    const b = L * (saloon ? -0.046 : -0.174)
    rail(black, pillar(belt, b), pillar(top - 0.015, b - 0.061), 0.039)
    const windowEdge = (y, z) => [s * (span(y) + 0.009), y, z]
    rail(trim, windowEdge(belt + 0.016, back + 0.03), windowEdge(belt + 0.016, screen), 0.013)
    if (saloon) {
      rail(silver, windowEdge(top - 0.021, c), windowEdge(top - 0.021, a), 0.012)
      rail(black, pillar(belt, c - 0.06), pillar(top - 0.052, c), 0.022)
    }
    const skirt = W - (gt ? 0.046 : 0.026)
    box(trim, s * skirt, sill + 0.039, 0, 0.052, saloon ? 0.026 : 0.071, front - rear - 2 * arch - 0.09)
    for (const z of saloon ? [c + 0.129, b + 0.143] : [b + 0.119]) {
      box(saloon ? silver : BODY, s * width(z / L), belt - 0.107, z, 0.031, 0.031, 0.162)
    }
    if (m) {
      const vent = front - arch - 0.106
      const gill = (dy, dz) => [s * (width((vent + dz) / L) + 0.006), belt + dy, vent + dz]
      panel(black, [gill(-0.144, 0.049), gill(-0.165, -0.096), gill(-0.39, 0.012), gill(-0.38, 0.043)])
      panel(silver, [gill(-0.119, 0.052), gill(-0.131, -0.128), gill(-0.154, -0.093), gill(-0.136, 0.049)])
    }
    const mirror = screen - 0.224
    rail(black, [s * (W - 0.155), belt, mirror + 0.035], [s * (W + 0.056), belt + 0.083, mirror], 0.029)
    const mx = s * (W + 0.086), my = belt + 0.102
    add(loft([[-0.064, 0.112], [0.032, 0.109], [0.094, 0.064]].map(([dz, w]) =>
      [[-w, -0.039], [-w * 0.81, 0.052], [w * 0.76, 0.049], [w, -0.031]]
        .map(([dx, dy]) => [mx + dx, my + dy, mirror + dz]))), m ? black : BODY)
    panel(steel, [[-0.092, -0.029], [-0.081, 0.038], [0.077, 0.036], [0.091, -0.023]]
      .map(([dx, dy]) => [mx + dx, my + dy, mirror - 0.066]), PART.glass)
  }

  // Both bumpers share the same per-instance plate row.
  for (const end of sides) {
    const h = end > 0 ? 0.054 : 0.097
    box(saloon ? carbon : black, 0, sill + H * h * 0.39, end * (L - 0.079),
      W * 1.71, H * h, 0.194)
    const plateY = H * (end > 0 ? (gt ? 0.302 : m ? 0.342 : 0.283) : gt ? 0.369 : 0.418)
    sticker(ART.plate, 0, plateY, end * (L + 0.031), 0.445, 0.139, end > 0 ? 0 : Math.PI, PART.plate)
    if (detail) box(black, 0, plateY, end * (L + 0.012), 0.477, 0.163, 0.028)
  }
  if (gt) {
    face(1, black, [[-0.415, 0.152], [-0.343, 0.353], [0.343, 0.353], [0.415, 0.152]], 0.005)
    face(-1, ruby, [[-0.82, 0.48], [-0.82, 0.551], [0.82, 0.551], [0.82, 0.48]], 0.004)
    face(-1, red, [[-0.816, 0.512], [-0.816, 0.539], [0.816, 0.539], [0.816, 0.512]], 0.009, PART.tail)

    // Rear engine cover follows the fall of the deck, below the wing.
    const deck = (x, t, lift = 0) =>
      [x * W, belt - H * 0.061 * (-t - 0.68) / 0.32 + 0.018 + lift, t * L]
    panel(black, [deck(-0.49, -0.904), deck(-0.435, -0.743), deck(0.435, -0.743), deck(0.49, -0.904)])
    if (detail) {
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.116
        panel(steel, [[x - 0.01, -0.901], [x - 0.01, -0.75], [x + 0.01, -0.75], [x + 0.01, -0.901]]
          .map(([u, t]) => deck(u, t, 0.004)))
      }
    }
    const wingY = H * 0.897, wingZ = -L + 0.108
    add(loft([[-0.146, 0.036], [0.079, 0], [0.157, 0.008]].map(([dz, dy]) => {
      const w = W * 0.938, y = wingY + dy, z = wingZ + dz
      return [[-w, y - 0.036, z], [-w, y, z], [w, y, z], [w, y - 0.036, z]]
    })), carbon)
    for (const s of sides) {
      const x = s * W * 0.358
      const hook = [[x, belt - 0.075, -0.843 * L], [x, wingY + 0.071, wingZ + 0.19],
        [x, wingY + 0.072, wingZ + 0.009], [x, wingY - 0.006, wingZ - 0.028]]
      if (detail) {
        for (let i = 1; i < hook.length; i++) rail(black, hook[i - 1], hook[i], 0.028)
      } else {
        rail(black, hook[0], hook[3], 0.037)
      }
      panel(black, [[-0.152, -0.045], [-0.152, 0.099], [0.157, 0.032], [0.139, -0.072]]
        .map(([dz, dy]) => [s * W * 0.937, wingY + dy, wingZ + dz]))
    }
  } else if (saloon) {
    const grille = [[-0.46, 0.541], [-0.424, 0.319], [-0.357, 0.284], [0.357, 0.284],
      [0.424, 0.319], [0.46, 0.541], [0.36, 0.561], [-0.36, 0.561]]
    face(1, silver, grille, 0.004)
    face(1, black, grille.map(([x, y]) => [x * 0.941, 0.42 + (y - 0.42) * 0.88]), 0.008)
    face(1, carbon, [[-0.46, 0.171], [-0.397, 0.248], [0.397, 0.248], [0.46, 0.171]], 0.005)
    if (detail) {
      for (let i = 0; i < 4; i++) {
        const y = 0.336 + i * 0.056, w = 0.37 + i * 0.013
        face(1, silver, [[-w, y], [-w, y + 0.009], [w, y + 0.009], [w, y]], 0.012)
      }
      box(silver, 0, 0.433 * H, L + 0.015, 0.018, 0.222 * H, 0.005)
      box(silver, 0, 0.523 * H, -L - 0.009, 1.42 * W, 0.021, 0.026)
      // Three-point ornament and flush boot medallion.
      for (const end of sides) {
        const y = H * (end > 0 ? 0.619 : 0.572)
        const z = end > 0 ? L - 0.109 : -L - 0.012
        const r = end > 0 ? 0.046 : 0.052
        if (end < 0) {
          oval(-1, silver, 0, y, r + 0.006, r + 0.006, 0.002, 12)
          oval(-1, black, 0, y, r - 0.002, r - 0.002, 0.005, 12)
        } else {
          const rim = (i, radius) => [radius * Math.sin(i * Math.PI / 6), y + radius * Math.cos(i * Math.PI / 6), z]
          for (let i = 0; i < 12; i++) {
            panel(silver, [rim(i, r), rim(i + 1, r), rim(i + 1, r + 0.007), rim(i, r + 0.007)])
          }
        }
        for (let i = 0; i < 3; i++) {
          const a = i * 2 * Math.PI / 3
          rail(silver, [0, y, z], [r * Math.sin(a), y + r * Math.cos(a), z], 0.007)
        }
        if (end > 0) rail(silver, [0, y - r * 0.44, z], [0, H * 0.57, z], 0.009)
      }
    }
  } else {
    box(carbon, 0, H * 0.632, -L + 0.036, W * 1.48, 0.039, 0.115)
    if (detail) {
      oval(1, silver, 0, H * 0.553, 0.044, 0.04, 0.007, 8)
      oval(1, 0x2479aa, 0, H * 0.553, 0.032, 0.029, 0.011, 8)
    }
  }

  for (const s of sides) {
    const frontTrim = (color, points, offset = 0.005, tag) =>
      face(1, color, points.map(([x, y]) => [s * x, y]), offset, tag)
    const rearTrim = (color, points, offset = 0.005, tag) =>
      face(-1, color, points.map(([x, y]) => [s * x, y]), offset, tag)
    if (gt) {
      // Raked circular projectors sit in raised, painted fender pods.
      const cx = s * W * 0.666, cy = H * 0.597, r = W * 0.166
      const count = detail ? 12 : 8
      const pod = (depth, scale, rise) => Array.from({ length: count }, (_, i) => {
        const angle = -i * 2 * Math.PI / count
        const dy = Math.sin(angle) * r * scale * 0.91
        return [cx + r * scale * Math.cos(angle), cy + rise + dy, L + depth - 0.56 * dy]
      })
      add(loft([pod(-0.355, 1.09, -0.067), pod(-0.044, 1, 0)]), BODY)
      const lens = (color, size, depth, tag) =>
        oval(1, color, cx, cy, r * size, r * size * 0.91, depth, count, tag, 0.56)
      if (detail) lens(black, 0.997, -0.04)
      lens(ice, 0.89, -0.036, PART.head)
      if (detail) {
        lens(glass, 0.749, -0.032, PART.glass)
        for (const dx of sides) for (const dy of sides) {
          oval(1, ice, cx + dx * 0.055, cy + dy * 0.048, 0.026, 0.023,
            -0.026 - dy * 0.048 * 0.56, 4, PART.head, 0.56)
        }
      }
      frontTrim(black, [[0.447, 0.161], [0.397, 0.354], [0.788, 0.368], [0.816, 0.199]])
      frontTrim(ice, [[0.472, 0.345], [0.477, 0.366], [0.76, 0.378], [0.759, 0.357]], 0.009, PART.head)
      rearTrim(black, [[0.417, 0.224], [0.49, 0.327], [0.811, 0.337], [0.787, 0.231]])
      rearTrim(red, [[0.537, 0.492], [0.811, 0.488], [0.811, 0.516], [0.51, 0.516]], 0.013, PART.tail)
    } else {
      if (m) {
        // Tall, individually framed kidneys with inset horizontal vanes.
        const kidney = [[0.018, 0.217], [0.018, 0.493], [0.079, 0.519], [0.308, 0.51],
          [0.384, 0.435], [0.354, 0.207], [0.274, 0.166], [0.064, 0.166]]
        frontTrim(steel, kidney)
        frontTrim(black, kidney.map(([x, y]) => [0.19 + (x - 0.19) * 0.91, 0.34 + (y - 0.34) * 0.93]), 0.009)
        if (detail) for (let i = 0; i < 6; i++) {
          const y = 0.217 + i * 0.05
          frontTrim(0x424b58, [[0.042, y], [0.042, y + 0.01], [0.32, y + 0.01], [0.32, y]], 0.013)
        }
      }
      frontTrim(black, [[0.443, 0.178], [0.54, 0.302], [0.794, 0.353], [0.835, 0.188]])
      const inner = m ? 0.348 : 0.469
      frontTrim(black, [[inner, 0.485], [0.839, 0.556], [0.822, 0.429], [0.5, 0.401]])
      frontTrim(ice, [[inner + 0.018, 0.481], [0.823, 0.541], [0.818, 0.514], [0.493, 0.452]], 0.01, PART.head)
      if (detail) {
        if (m) {
          for (const x of [0.48, 0.67]) {
            const y = 0.411 + (x - 0.48) * 0.125
            frontTrim(ice, [[x, y + 0.045], [x + 0.028, y], [x + 0.064, y], [x + 0.023, y + 0.051]], 0.014, PART.head)
            frontTrim(ice, [[x + 0.028, y], [x + 0.064, y], [x + 0.138, y + 0.067], [x + 0.11, y + 0.064]], 0.015, PART.head)
          }
        } else {
          for (let i = 0; i < 3; i++) {
            const x = 0.524 + 0.093 * i, y = 0.424 + i * 0.009
            frontTrim(ice, [[x, y], [x, y + 0.031], [x + 0.061, y + 0.038], [x + 0.054, y]], 0.014, PART.head)
          }
          frontTrim(silver, [[0.498, 0.19], [0.512, 0.205], [0.816, 0.227], [0.818, 0.21]], 0.009)
        }
      }
      const tip = m ? 0.352 : 0.236
      rearTrim(ruby, [[tip, 0.503], [0.837, 0.557], [0.834, 0.416], [0.633, 0.407]])
      rearTrim(red, [[tip, 0.499], [0.834, 0.548], [0.831, 0.506], [0.518, 0.466]], 0.01, PART.tail)
      rearTrim(red, [[m ? 0.579 : tip, 0.489], [0.823, 0.448], [0.82, 0.423], [0.636, 0.423]], 0.014, PART.tail)
    }
    if (!detail) continue
    if (saloon) {
      rearTrim(silver, [[0.457, 0.14], [0.487, 0.195], [0.789, 0.195], [0.743, 0.14]], 0.021)
      rearTrim(black, [[0.491, 0.15], [0.509, 0.185], [0.757, 0.185], [0.721, 0.15]], 0.024)
    } else {
      for (const x of gt ? [0.085] : [0.458, 0.603]) {
        oval(-1, steel, s * x, H * 0.169, 0.066, 0.062, 0.023, 8)
        oval(-1, black, s * x, H * 0.169, 0.051, 0.048, 0.027, 8)
      }
    }
  }
}
