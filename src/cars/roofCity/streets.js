import * as T from 'three'

// Local metres. The two nearby streets are full size, the distance from
// Yinli Centre to the southern boulevard is compressed for the roof diorama.
// u = along a road, v = to the right of its positive travel direction.
export const roads = [
  { key: 'nonglin', name: '农林路', ns: true, at: -36, lanes: 3, lane: 3.2, median: 1.1 },
  { key: 'access', name: '商业街', ns: true, at: 35, lanes: 1, lane: 3.8, median: .2 },
  { key: 'qiaoxiang', name: '侨香路', ns: false, at: -72, lanes: 3, lane: 3.35, median: 1.8 },
  { key: 'shennan', name: '深南大道', ns: false, at: 79, lanes: 4, lane: 3.4, median: 3.3 }
]
export const extent = 196
export const crossingGap = 3.16
export const roadXY = (r, u, v = 0) => r.ns ? [u, r.at + v] : [r.at - v, u]
export const crossings = r => roads.filter(s => s.ns !== r.ns)
export const half = r => r.lanes * r.lane + r.median
export const intervals = (r, margin = 0) => {
  const [a, b] = crossings(r)
  return [[-extent, a.at - half(a) - margin], [a.at + half(a) + margin, b.at - half(b) - margin], [b.at + half(b) + margin, extent]]
}
export function seeded(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
}

// Draw the asphalt, all paint and static lighting onto the same surface.
// This keeps markings stable at a grazing angle with the car camera's 14 mm near plane.
export function streetTexture(level=3) {
  const resolution = [1280,1792,2304,3072][level]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = resolution
  const c = canvas.getContext('2d'), rng = seeded(2216)
  c.translate(resolution / 2, resolution / 2)
  c.scale(resolution / (extent * 2), resolution / (extent * 2))
  const rect = (color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h) }
  function glow(x, z, radiusX, radiusZ, color) {
    c.save()
    c.translate(x, z)
    c.scale(radiusX, radiusZ)
    const g = c.createRadialGradient(0, 0, .03, 0, 0, 1)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    rect(g, -1, -1, 2, 2)
    c.restore()
  }
  const onRoad = (r, draw) => {
    c.save()
    c.translate(...roadXY(r, 0))
    if (!r.ns) c.rotate(Math.PI / 2)
    draw(half(r))
    c.restore()
  }
  rect('#374254', -extent, -extent, extent * 2, extent * 2)
  // Paving, arcade set-backs and tactile stripes.
  for (const r of roads) onRoad(r, w => {
    rect('#697185', -extent, -w - 5.4, extent * 2, w * 2 + 10.8)
    for (let i = -extent; i < extent; i += 1.25) rect('#30394b56', i, -w - 5.4, .082, 2 * w + 10.8)
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 5; i++) rect('#30394b56', -extent, (w + i) * side, extent * 2, .082)
      rect('#afa177', -extent, side * (w + 2.7), extent * 2, .42)
      rect('#8896ac', -extent, side * (w + .08), extent * 2, .2)
    }
  })
  const grain=[1700,4300,8300,15000][level]
  for (const r of roads) onRoad(r, w => {
    rect('#293246', -extent, -w, extent * 2, w * 2)
    for (let i = 0; i < grain; i++) {
      rect(rng() > .5 ? '#090e1d20' : '#a1acc219', rng() * extent * 2 - extent, (rng() * 2 - 1) * w, .18, .16)
    }
  })
  const white = '#c2cbd5', yellow = '#ceaa63'
  function arrow(x, y, left, right) {
    c.fillStyle = white
    rect(white, x - 1.55, y - .115, 2.52, .23)
    c.beginPath()
    c.moveTo(x + 2.2, y); c.lineTo(x + .5, y - .51); c.lineTo(x + .5, y + .51)
    c.fill()
    if (left || right) {
      const d = right ? 1 : -1
      rect(white, x - .76, y, .23, d * .63)
      c.beginPath()
      c.moveTo(x - .64, y + d * 1.12); c.lineTo(x - 1, y + d * .49); c.lineTo(x - .28, y + d * .49)
      c.fill()
    }
  }
  for (const r of roads) onRoad(r, w => {
    const spans = intervals(r)
    for (const [a, b] of spans) {
      if (r.lanes > 1) {
        rect('#172e36', a + crossingGap, -r.median, b - a - crossingGap*2, 2 * r.median)
        rect('#577260', a + crossingGap+.5, -r.median + .3, b - a - crossingGap*2 - 1, 2 * r.median - .6)
      }
      for (const side of [-1, 1]) {
        c.save()
        if (side < 0) c.rotate(Math.PI)
        const start = side > 0 ? a : -b, end = side > 0 ? b : -a
        const zebra = end - 2.75
        for (let i = 0; i < r.lanes; i++) {
          const y = r.median + i * r.lane
          for (const d of [.21, .77]) rect('#171e304d', start + 2.8, y + r.lane * d, end - start - 6, .49)
          if (i > 0) {
            for (let x = start + 4; x < end - 17; x += 6.4) rect(white, x, y - .085, 2.9, .17)
            rect(white, end - 16, y - .085, 12.6, .17)
          }
          if (end < extent) arrow(end - 10.25, y + r.lane / 2, r.lanes > 1 && i === 0, r.lanes > 1 && i === r.lanes - 1)
        }
        if (r.lanes > 1) rect('#753b424d', start + 3, w - r.lane, end - start - 6, r.lane - .15)
        rect(yellow, start + crossingGap, r.median + .16, end - start - 2 * crossingGap, .15)
        rect(white, start, w - .31, end - start, .17)
        rect('#131a2e', start, w - .1, end - start, .12)
        if (end < extent) {
          rect(white, end - 3.44, r.median + .25, .37, w - r.median - .53)
          rect('#959687', zebra, -r.median, 2.55, 2*r.median)
          for (const ox of [.2,2.07]) rect('#ddc693',zebra+ox,-r.median,.23,r.median*2)
          for (const direction of [-1, 1]) for (let y = r.median + .4; y < w - .2; y += .86)
            rect(white, zebra, direction * y - .21, 2.55, .42)
        }
        c.restore()
      }
    }
    // The positions below are also used to place the real lamps and crowns.
    for (const [a, b] of intervals(r, 4)) {
      for (let x = a + 5; x < b; x += 18) {
        for (const side of [-1, 1]) {
          glow(x, side * (w - 1.1), 12.5, 8.3, '#ffc6875c')
          glow(x, side * (w - 1.1), 6, 3, '#fff1c933')
        }
      }
      for (let x = a + 1; x < b; x += 8.7)
        for (const side of [-1, 1]) glow(x, side * (w + 1), 3.74, 3.41, '#07111fec')
    }
    for (const other of crossings(r)) {
      glow(other.at, 0, half(other) * 1.2, w * 1.14, '#5478a432')
      if (r.lanes > 1) for (const s of [-1, 1]) {
        const x = other.at + s * (half(other) + 4)
        glow(x, -s * w * .5, 6, 3.2, '#ff683b15')
      }
    }
  })
  // Recesses at the bases of buildings keep them grounded without a shadow map.
  for (const [x, z, sx, sz] of [[0,0,44,33],[-38,0,25,21],[19,-76,88,41],[113,-66,35,110],[-110,-56,40,140],[-18,58,106,21]]) {
    for (let i = 0; i < 7; i++) rect('#09142d17', x - sx / 2 - i, z - sz / 2 - i, sx + i * 2, sz + i * 2)
  }
  // Stairs, bridge, ticket hall and glazing cast soft penumbras. The garden
  // is baked at grade too, so the fountain has a reflection in the paving.
  for (let i=0;i<6;i++) {
    rect('#05142619',55-i*.46,4-i*.49,46+i*.93,4.35+i*.98)
    rect('#05142625',-43.4-i*.33,-24-i*.33,13.2+i*.66,5.6+i*.66)
    rect('#09182b23',24-i*.35,-50.65-i*.32,11.7+i*.7,3.49+i*.64)
    for (const x of [56.72,99.86]) rect('#08182f20',x-1.62-i*.3,-9.42-i*.28,3.32+i*.6,13.95+i*.56)
  }
  for (let i=0;i<6;i++) glow(-43+i*17.6,-51.2,9,3.9,i%2 ? '#ffc7877f' : '#ffdf9e68')
  for (let i=0;i<3;i++) {
    glow(-90,-16+18*i,3.9,9,'#ffce9577')
    glow(102,19-18*i,3.9,9,'#ffce9577')
  }
  rect('#143e36',26,-19,28,38)
  for (let i=0;i<4100;i++) rect(i%3 ? '#a5e27f15' : '#142d2daa',26+rng()*28,-19+rng()*38,.29,.17)
  rect('#676c7e',26,3.9,28,5.1)
  rect('#676c7e',35,-19,4,38)
  for(let i=0;i<28;i++) rect('#2a4054aa',26+i,3.9,.081,5.1)
  for(let i=0;i<38;i++) rect('#2a4054aa',35,i-19,4,.081)
  for(const x of [28.2,51.7]) for(const z of [-15.6,-7.2,1.1,14.46]) glow(x,z,4.6,3.8,'#05151fe5')
  for (const x of [31.6,48]) {
    for(let i=0;i<4;i++) rect('#0213223c',x-.73-i*.25,-15.2-i*.25,1.46+i*.5,15.31+i*.5)
    for (const z of [3.62,9.16]) glow(x,z,5.1,5.1,'#ffcd8c9b')
  }
  glow(42.8,-5.24,8,8,'#061730fd')
  glow(42.8,-5.24,7.4,7.4,'#4acaca91')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

// Keep small road text legible on a close zoom without a huge asphalt map.
export function roadStencils() {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 512
  const pen = c.getContext('2d')
  pen.font = 'bold 100px "Microsoft YaHei",sans-serif'
  pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = '#c4cdd9'
  for (let j = 0; j < 4; j++) pen.fillText('公交专用'[j],64,64+j*128,118)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8
  const geo = new T.PlaneGeometry(1.99,8.1).rotateX(-Math.PI/2)
  const mat = new T.MeshBasicMaterial({ map, toneMapped:false, transparent:true, opacity:.86, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-.5, polygonOffsetUnits:-2 })
  const instances = []
  for (const r of roads) if (r.lanes>1) {
    for (const [a,b] of intervals(r)) for (const s of [-1,1]) {
      const start=s>0 ? a : -b, end=s>0 ? b : -a
      const angle = (r.ns ? -Math.PI/2 : Math.PI) + (s===1 ? 0 : Math.PI)
      for (let i=end-26; i>start+14; i-=58) {
        const [x,z]=roadXY(r,s*i,s*(half(r)-r.lane/2))
        instances.push(new T.Matrix4().makeRotationY(angle).setPosition(x,.019,z))
      }
    }
  }
  const mesh = new T.InstancedMesh(geo,mat,instances.length)
  instances.forEach((m,i)=>mesh.setMatrixAt(i,m))
  return mesh
}
