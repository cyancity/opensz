// Build the roof insert offline with node src/sz3/geo/buildExpoRidge.mjs.
// Use --street to emit the stand-alone, recessed street-level hall instead.
// Add --check to compare either result in memory without replacing the GLB.
// Metres, Y up, centred on public/sz/glb/expo.glb. No runtime tessellation.
import { readFile, writeFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { EXPO_RIDGE_M } from './landmarkParts.js'
import { EXPO_PLAN } from './expoLayout.js'
import { addExpoEnvelope } from './expoStreetGeometry.mjs'

const street=process.argv.includes('--street')

const length = (a, b) => Math.hypot(EXPO_RIDGE_M[b][0] - EXPO_RIDGE_M[a][0],
  EXPO_RIDGE_M[b][1] - EXPO_RIDGE_M[a][1])
// The parent model is level and aligned to the scene axes. Use its local
// centreline, not the uncorrected bearing of the OSM way.
const span = (length(0, 1) + length(2, 3)) / 2
const half = (length(1, 2) + length(3, 0)) / 4
const bays = 12, pitch = span / bays, steps = 16
const silver = 0xc0ccce, ivory = 0xe4e9e9, shadow = 0x546a71, trim = 0x80959c
const glassBlue = [0x52778b, 0x567e91, 0x638695, 0x577c8e, 0x446475, 0x4a7187]
const height = z => 60 - 2.95 * (z / half) ** 2

// All materials are opaque and use pre-batched vertex colours. Facets have
// local normals so the curved cowl catches the sun without a normal map.
function batch(name, roughness, metalness, emissive = 0) {
  const coords = [], colors = [], indices = []
  const rgb = new T.Color()
  function quad(a, b, c, d, tint, reverse = false) {
    const i = coords.length / 3
    coords.push(...a, ...b, ...c, ...d)
    if (reverse) indices.push(i, i + 2, i + 1, i, i + 3, i + 2)
    else indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    rgb.setHex(tint)
    for (let n = 0; n < 4; n++) colors.push(rgb.r, rgb.g, rgb.b)
  }
  function box(x, y, z, w, h, d, tint) {
    const a = x - w / 2, b = x + w / 2
    const l = y - h / 2, u = y + h / 2
    const n = z - d / 2, s = z + d / 2
    for (const f of [-1, 1]) {
      const x1 = f > 0 ? b : a, z1 = f > 0 ? s : n, y1 = f > 0 ? u : l
      quad([a,l,z1],[b,l,z1],[b,u,z1],[a,u,z1],tint,f < 0)
      quad([x1,l,n],[x1,u,n],[x1,u,s],[x1,l,s],tint,f < 0)
      quad([a,y1,n],[a,y1,s],[b,y1,s],[b,y1,n],tint,f < 0)
    }
  }
  function build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    // Normalized RGBA8 is aligned for glTF and leaves room for the additional
    // street details without a second surface texture or a fourth draw call.
    if (street) {
      const rgba = new Uint8Array(colors.length / 3 * 4)
      for (let i=0,j=0;i<colors.length;i+=3,j+=4) {
        for (let k=0;k<3;k++) rgba[j+k]=Math.round(colors[i+k]*255)
        rgba[j+3]=255
      }
      g.setAttribute('color', new T.BufferAttribute(rgba, 4, true))
    } else g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness, emissive })
    const mesh = new T.Mesh(g, mat)
    mesh.name = mat.name = name
    return mesh
  }
  function alignRidge() {
    const [cx,cz]=[0,1].map(i=>EXPO_RIDGE_M.slice(0,4).reduce((s,p)=>s+p[i]/4,0))
    for(let i=0;i<coords.length;i+=3) {
      const [x,,z]=EXPO_PLAN.at(coords[i],0,coords[i+2])
      coords[i]=cx+x
      coords[i+2]=cz+z
    }
  }
  return { quad, box, build, alignRidge }
}
const frame = batch('RidgeShell', 0.46, 0.25)
const glass = batch('RidgeGlass', 0.22, 0.37, 0x21475a)
const light = batch('RidgeLamps', 0.31, 0.09, 0xffedd0)

// Central mechanical box in the existing GLB tops out at 47.4 m. The
// underside overlaps it by 0.3 m, leaving clear air over the barrel roofs.
frame.box(0, 47.94, 0, span - 0.34, 1.68, 2 * half - 0.8, trim)
frame.box(0, 48.69, 0, span, 0.5, 2 * half, ivory)
for (let i = 1; i < bays; i += 2) {
  const x = (i - bays / 2) * pitch
  frame.box(x, 39, 0, 12, 16.5, 29.5, silver)
  frame.box(x, 46.65, 0, 15.8, 1.45, 31.5, shadow)
  for (const s of [-1, 1]) {
    const z = s * 14.8
    frame.box(x, 40, z, 5.3, 13.6, 0.35, shadow)
    for (const t of [-1, 1]) frame.box(x + t * 5.7, 39.1, z, 1, 16.4, 0.6, ivory)
  }
}

// The long meeting hall sits on a recessed glazed floor, with daylight
// visible behind the deep end overhangs. Only the street model lacks the
// underlying building that normally fills this gap.
if (street) {
  const reach = 5*pitch
  for (const side of [-1,1]) {
    const z = side*13.8
    for (let k=-5;k<5;k++) {
      for (let j=0;j<6;j++) {
        const a=(k+j/6)*pitch,b=a+pitch/6
        glass.quad([a,34,z],[b,34,z],[b,47.16,z],[a,47.16,z],
          [0x253b4d,0x384e60,0x2c4355][j%3],side<0)
        frame.quad([a,34,z+side*0.08],[a+0.15,34,z+side*0.08],
          [a+0.15,47.16,z+side*0.08],[a,47.16,z+side*0.08],trim,side<0)
      }
      // Twin white legs under the conference floor align to the seams on
      // the barrel roof. No supports project into the public plaza.
      if (k%2===0) for (const d of [-1,1]) {
        const x=k*pitch+d*1.04
        frame.box(x,40.7,z+side*1.25,1.23,12.95,1.51,ivory)
        frame.box(x,46.72,z+side*1.59,1.55,1.23,2.65,silver)
      }
    }
    for (const y of [37.6,40.8,44.1]) frame.box(0,y,z+side*0.2,reach*2,0.19,0.25,shadow)
    const end=side*(reach-0.13)
    glass.quad([end,34,-13.8],[end,47.16,-13.8],[end,47.16,13.8],[end,34,13.8],0x2a4153,side<0)
  }
}

const point = (x, z, rise = 0) => [x, height(z) + rise, z]
for (let i = 0; i < steps; i++) {
  const a = half * (2 * i / steps - 1), b = half * (2 * (i + 1) / steps - 1)
  const left = -span / 2, right = span / 2
  frame.quad(point(left,a,-0.15),point(left,b,-0.15),point(right,b,-0.15),point(right,a,-0.15),
    street ? 0xe2e6e7 : i === 7 || i === 8 ? trim : i % 4 === 0 ? silver : 0xd1d9dd)
  // Four paired banks of transverse vents are legible in overhead views.
  if (street && [6,9].includes(i)) for (const j of [-3.5,-1.5,1.5,3.5]) {
    const x=j*pitch, lo=x-pitch/2+2.1, hi=x+pitch/2-2.1
    glass.quad(point(lo,a,-0.01),point(lo,b,-0.01),point(hi,b,-0.01),point(hi,a,-0.01),0x40576a)
    frame.quad(point(lo,b-0.5),point(lo,b),point(hi,b),point(hi,b-0.5),silver)
  }
  for (let j = 0; j <= bays; j++) {
    const x = (j - bays / 2) * pitch
    const x0 = Math.max(left, x - 0.79), x1 = Math.min(right, x + 0.79)
    frame.quad(point(x0,a),point(x0,b),point(x1,b),point(x1,a),ivory)
    for (const s of [-1, 1]) {
      const u = s < 0 ? x0 : x1
      frame.quad(point(u,a,-0.19),point(u,a),point(u,b),point(u,b,-0.19),trim,s < 0)
    }
  }
  for (const side of [-1, 1]) {
    const x = side * right, end = x - side * 0.9
    frame.quad(point(x,a,-1.15),point(x,a),point(x,b),point(x,b,-1.15),ivory,side < 0)
    glass.quad([end,48.85,a],point(end,a,-0.43),point(end,b,-0.43),[end,48.85,b],
      glassBlue[i % 6],side < 0)
    const z = b * 0.966
    const high = height(z) - 0.85
    frame.box(end + side * 0.12, (48.9 + high) / 2, z, 0.28, high - 48.9, 0.14, shadow)
  }
}

for (const side of [-1, 1]) {
  const z = side * (half - 1.07)
  frame.box(0, 56.72, side * (half - 0.61), span - 0.2, 0.58, 1.2, silver)
  frame.box(0, 49.42, side * (half - 0.63), span - 0.1, 0.55, 1.1, shadow)
  for (let i = 0; i < bays * 8; i++) {
    const x = -span / 2 + i * pitch / 8, right = x + pitch / 8
    const tint=street ? [0x2a4356,0x354f62,0x365164,0x304c5c][i%4]
      : glassBlue[(i + 2 * Math.floor(i / 8)) % 6]
    glass.quad([x,48.89,z],[right,48.89,z],[right,56.95,z],[x,56.95,z],tint,side < 0)
    if (i % 8) {
      const line = z + side * 0.045
      frame.quad([x-0.078,49.6,line],[x+0.078,49.6,line],[x+0.078,56.55,line],[x-0.078,56.55,line],shadow,side < 0)
    }
  }
  for (const y of [51.4, 54.2, 56.13]) {
    frame.box(0, y, z + side * 0.13, span - 0.18, 0.15, 0.21, shadow)
    frame.box(side * (span / 2 - 0.62), y, 0, 0.16, 0.16, 2 * half - 1.7, shadow)
  }
  for (let i = 0; i <= bays; i++) {
    const x = (i - bays / 2) * (span - 1.74) / bays
    if (street) {
      // Split ribs catch different highlights on the curved return at
      // the cornice. Tension rods cross alternate panes in the north view.
      const ribs=[[47.6,half-1.4],[48.8,half+0.11],[50.3,half+0.65],
        [55.4,half+0.65],[56.7,half+0.19],[57.45,half-1.32]]
      for (const d of [-1,1]) {
        const a=x+d*0.64
        for(let k=1;k<ribs.length;k++){
          const pt=(i,dx,inset=0)=>[a+dx,ribs[i][0],side*(ribs[i][1]-inset)]
          frame.quad(pt(k-1,-0.32),pt(k-1,0.32),pt(k,0.32),pt(k,-0.32),ivory,side<0)
          frame.quad(pt(k-1,d*0.32,0.46),pt(k,d*0.32,0.46),
            pt(k,d*0.32),pt(k-1,d*0.32),trim,d*side<0)
        }
        const u=side*(half+0.68)
        light.quad([a-0.095,50.38,u],[a+0.095,50.38,u],
          [a+0.095,55.32,u],[a-0.095,55.32,u],ivory,side<0)
      }
      if(i<bays && [1,4,7,10].includes(i)) {
        const left=x+1.05,right=x+pitch-1.19
        for(const s of [-1,1]) {
          const a=52.9-s*3.21,b=52.9+s*3.21,t=side*(half-0.65+s*0.04)
          frame.quad([left,a-0.083,t],[right,b-0.083,t],[right,b+0.083,t],[left,a+0.083,t],silver,side<0)
        }
      }
    } else {
      frame.box(x, 52.72, side * (half - 0.56), 1.72, 8.6, 1.12, silver)
      light.box(x, 52.94, side * (half + 0.025), 0.47, 6.83, 0.12, ivory)
    }
    if (i < bays) {
      const mid = x + (span - 1.74) / bays / 2
      light.box(mid, 49.86, z + side * 0.25, pitch - 2.67, 0.16, 0.12, ivory)
    }
  }
}

if (street) {
  for(const part of [frame,glass,light]) part.alignRidge()
  addExpoEnvelope({frame,glass,light})
} else {
// Read the actual top skin rather than re-evaluate the Blender modifiers.
// Preserve its face diagonals as well as the heights: every panel floats a
// consistent 14 cm above its source triangles, including the six crests.
const file = await readFile(new URL('../../../public/sz/glb/expo.glb', import.meta.url))
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
const source = scene.getObjectByName('roof')?.geometry?.attributes.position
if (!source) throw Error('Missing roof positions in public/sz/glb/expo.glb')
const roof = Array.from({ length: 97 }, () => Array(21).fill(-Infinity))
for (let i = 0; i < source.count; i++) {
  const u = source.getX(i) / 5.625 + 48, v = 10 - source.getZ(i) / 14
  const a = Math.round(u), b = Math.round(v)
  if (Math.abs(a - u) + Math.abs(b - v) > 1e-5) continue
  roof[a][b] = Math.max(source.getY(i), roof[a][b])
}
if (!roof.every(line => line.every(Number.isFinite))) throw Error('Expo roof vertex grid changed')
const at = (u, v, offset = 0.14) => {
  const i = Math.min(95, Math.floor(u)), a = roof[i][v], b = roof[i + 1][v]
  return [(u - 48) * 5.625, a + (b - a) * (u - i) + offset, (10 - v) * 14]
}
const sheet = [0xbac7cd, 0xc7d2d8, 0xb4c2c9, 0xc9d2d5]
const sky = [0x7097a5, 0x92adb3, 0x7b9ca8, 0x84a8b8]
for (let u = 0; u < 96; u++) {
  for (let v = 0; v < 20; v++) {
    const glazed = [1, 4, 7, 12, 15, 18].includes(v) && u % 8 > 0 && u % 8 < 7
    const tile = glazed ? glass : frame
    tile.quad(at(u,v),at(u+1,v),at(u+1,v+1),at(u,v+1),
      (glazed ? sky : sheet)[(Math.floor(u / 2) + Math.floor(v / 3)) % 4])
  }
}
for (let u = 0; u <= 96; u += 8) {
  const a = Math.max(0, u - 0.21), b = Math.min(96, u + 0.21)
  for (let v = 0; v < 20; v++) {
    frame.quad(at(a,v,0.46),at(b,v,0.46),at(b,v+1,0.46),at(a,v+1,0.46),ivory)
  }
}
// The old end walls finish at the 30 m eaves, leaving open slits below the
// arch. Glaze them right to the roofline and finish with a silver edge beam.
for (const s of [-1, 1]) {
  const x = s * 270.51, u = s > 0 ? 96 : 0
  const line = (v, dy) => [x, roof[u][v] + dy, (10 - v) * 14]
  for (let i = 0; i < 20; i++) {
    const a = (10-i)*14, b = a-14
    const pane = Math.abs(i-9.5) < 1 ? 0x293f51 : glassBlue[i % 6]
    glass.quad([x,0.9,a],[x,0.9,b],line(i+1,-1.63),line(i,-1.63),pane,s<0)
    frame.quad(line(i,-1.63),line(i+1,-1.63),line(i+1,0.46),line(i,0.46),ivory,s<0)
    for (let j = 0; j < 4; j++) {
      const top = roof[u][i] + (roof[u][i+1]-roof[u][i]) * j/4 - 1.56
      const w = j ? 0.1 : 0.37, z = a - j * 3.5
      const dx = x + s*0.09
      frame.quad([dx,0.8,z-w],[dx,top,z-w],[dx,top,z+w],[dx,0.8,z+w],j?shadow:silver,s<0)
    }
  }
  frame.box(x, 0.5, 0, 0.42, 1, 280, trim)
  for (const y of [8.3, 15.1, 21.9, 27.6]) frame.box(x + s*0.15, y, 0, 0.15, 0.22, 280, trim)
  for (const z of [-139.5,-14,14,139.5]) {
    const top = Math.abs(z) > 80 ? 30.4 : 38.2
    frame.box(x+s*0.28, top/2, z, 0.28, top, 1.21, ivory)
    light.box(x+s*0.48, top/2, z, 0.14, top-1.2, 0.29, silver)
  }

  // Long elevations. Narrow fins and contrast below the sheltered entrances
  // preserve the existing canopy and keep the underside open.
  const z = s * 139.43
  for (let i = 0; i < 96; i++) {
    const a = (i - 48) * 5.625, b = a + 5.625
    const tint = Math.abs(a) < 74 ? glassBlue[i % 6] : glassBlue[(i + 3) % 6]
    glass.quad([a,1.2,z],[b,1.2,z],[b,28.7,z],[a,28.7,z],tint,s<0)
    const w = i % 8 ? 0.12 : 0.6
    frame.quad([a-w,1.16,z+s*0.07],[a+w,1.16,z+s*0.07],[a+w,28.7,z+s*0.07],[a-w,28.7,z+s*0.07],
      i % 8 ? shadow : silver,s<0)
  }
  frame.box(0, 29.41, z, 540.9, 1.89, 1.5, ivory)
  frame.box(0, 0.65, z, 540, 1.3, 0.36, trim)
  for (const y of [7.6, 13.6, 19.6, 25.6]) {
    frame.box(0, y, z+s*0.16, 540, 0.27, 0.13, shadow)
  }
  for (let i = 0; i < 12; i++) {
    const mid = -247.5 + i * 45
    light.box(mid, 26, z+s*0.18, 41, 0.2, 0.11, ivory)
    frame.box(mid - 22.5, 15, z+s*0.27, 1.6, 30, 0.3, silver)
  }
  // Four entry banks sit between the original canopy supports at 32 m
  // centres. Thin visible fronts only, keeping the sheltered approach clear.
  for (const center of [-48, -16, 16, 48]) {
    function panel(mesh, x, y, width, h, d, tint) {
      const a = center + x - width/2, b = a + width, w = z + s*d
      mesh.quad([a,y,w],[b,y,w],[b,y+h,w],[a,y+h,w],tint,s<0)
    }
    frame.box(center, 4.62, z+s*0.42, 24, 0.62, 0.9, ivory)
    frame.box(center, 7.05, z+s*0.4, 24.5, 0.43, 0.72, trim)
    light.box(center, 4.34, z+s*0.8, 23.3, 0.17, 0.12, ivory)
    panel(frame,0,0,23.1,4.4,0.46,0x172832)
    for (let k = -3; k <= 3; k++) {
      const x = k*3.25
      panel(glass,x,0.08,3.07,3.04,0.51,0x294450)
      panel(glass,x,3.2,3.07,1.04,0.51,0x738893)
      panel(frame,x+1.59,0,0.13,4.36,0.54,trim)
      panel(frame,x,0,0.06,3.13,0.58,silver)
      panel(frame,x,1.45,3.05,0.09,0.59,ivory)
      panel(frame,x,0.03,3.05,0.18,0.58,trim)
      for (const t of [-1,1]) panel(frame,x+t*0.17,0.85,0.055,0.97,0.63,ivory)
    }
    for (const t of [-1,1]) {
      frame.box(center+t*11.67,2.21,z+s*0.49,0.5,4.42,0.69,silver)
      light.box(center+t*11.67,2.65,z+s*0.84,0.12,2.64,0.08,ivory)
    }
  }
}
}
const group = new T.Group()
group.name = 'SZCEC_Futian_Conference'
group.add(frame.build(), glass.build(), light.build())
// Three's exporter uses FileReader for its in-memory binary blob, even in Node.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend?.()
  }
}
const output = await new GLTFExporter().parseAsync(group, { binary: true })
const name = street ? 'expo-street.glb' : 'expo-ridge.glb'
const target = new URL(name, import.meta.url)
const data = new Uint8Array(output)
if (process.argv.includes('--check')) {
  if (!(await readFile(target)).equals(data)) throw Error(`${name} differs from the generated model`)
  console.log(`${name} matches byte for byte`)
} else {
  await writeFile(target, data)
}
console.log(name, { bytes: output.byteLength, boundsM: new T.Box3().setFromObject(group),
  triangles: group.children.reduce((s, o) => s + o.geometry.index.count / 3, 0) })
