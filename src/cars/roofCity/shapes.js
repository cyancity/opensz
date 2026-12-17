import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { seeded } from './streets.js'

// Prelight vertex colours for the always-twilight streets. This avoids
// duplicating the car bay's relatively expensive environment/spot lighting.
export function shade(geometry, tint = 0xffffff, amount = 1) {
  const n = geometry.getAttribute('normal')
  const color = new T.Color(tint), rgb = new Float32Array(n.count * 3)
  for (let i = 0; i < n.count; i++) {
    const k = 1 + amount * (-.29 + .27 * n.getY(i) - .13 * n.getX(i) + .14 * n.getZ(i))
    rgb[i*3] = color.r * k; rgb[i*3+1] = color.g * k; rgb[i*3+2] = color.b * k
  }
  geometry.setAttribute('color', new T.BufferAttribute(rgb, 3))
  return geometry
}
export const unlit = opts => new T.MeshBasicMaterial({ toneMapped: false, ...opts })

// The camera can zoom into the nearest tree crowns. Small alpha-cut leaflets
// keep that silhouette without turning every leaf into a separate mesh.
function canopy(palm) {
  const canvas = document.createElement('canvas'), rand = seeded(6401)
  canvas.width = 128; canvas.height = 256
  const c = canvas.getContext('2d')
  if (palm) {
    for (let i=0;i<29;i++) {
      const y=i*8.2
      for (const side of [-1,1]) {
        const x=64+side*(46+18*rand()), dy=17+13*rand()
        const value=156+Math.floor(99*rand())
        c.fillStyle='rgb('+value+','+value+','+value+')'
        c.beginPath(); c.moveTo(64,y)
        c.quadraticCurveTo(64+side*31,y+4,x,y+dy)
        c.quadraticCurveTo(64+side*28,y+13,64,y+11)
        c.fill()
      }
    }
    c.fillStyle='#e9ede0'; c.fillRect(61,0,6,256)
  } else {
    c.fillStyle='#8d9584'; c.fillRect(0,0,128,256)
    for (let i=0;i<4600;i++) {
      const v=90+Math.floor(165*rand())
      c.fillStyle='rgb('+v+','+v+','+v+')'
      c.beginPath(); c.ellipse(rand()*128,rand()*256,1.3+rand()*3,1.4+rand()*4,rand()*Math.PI,0,Math.PI*2)
      c.fill()
    }
    for (let i=0;i<340;i++) c.clearRect(rand()*128,rand()*256,2+rand()*3,2+rand()*4)
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return unlit({
    map, vertexColors:true, side:palm ? T.DoubleSide : T.FrontSide,
    alphaTest:palm ? .26 : .37, alphaToCoverage:true
  })
}

// Small preassembled models repeat many times. Colouring each face before the
// merge keeps glass, light strips, aluminium, etc. in a single draw.
export function prefab(build) {
  const parts = []
  function part(geometry, tint, x, y, z, ry = 0, rx = 0, rz = 0, light = 1) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (geometry !== g) geometry.dispose()
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')))
    parts.push(shade(g, tint, light).translate(x, y, z))
  }
  const box = (tint, x, y, z, w, h, d, yaw, pitch, roll, light) =>
    part(new T.BoxGeometry(w, h, d), tint, x, y, z, yaw, pitch, roll, light)
  build(part, box)
  const merged = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  return merged
}

export function staticProps(group,view) {
  const props = new Map(), matrix = new T.Matrix4(), euler = new T.Euler(), scale = new T.Vector3()
  const cube = shade(new T.BoxGeometry())
  const cylinder = shade(new T.CylinderGeometry(1, 1, 1, 8))
  const organic = shade(new T.DodecahedronGeometry(1))
  organic.name = 'foliage'
  let scope = null
  const section = parcel => { scope=parcel }
  function put(geo, tint, x, y, z, w = 1, h = 1, d = 1, yaw = 0, pitch = 0, roll = 0) {
    if (!props.has(geo)) props.set(geo, { matrices: [], colors: [], parcels: [] })
    const p = props.get(geo)
    matrix.makeRotationFromEuler(euler.set(pitch, yaw, roll, 'YXZ'))
    matrix.scale(scale.set(w, h, d)).setPosition(x, y, z)
    matrix.toArray(p.matrices, p.matrices.length)
    p.colors.push(tint)
    p.parcels.push(scope)
  }
  const box = (...args) => put(cube, ...args)
  const pole = (tint, x, y, z, radius, height, pitch, roll) => put(cylinder, tint, x, y, z, radius, height, radius, 0, pitch, roll)
  const leaves = (...args) => put(organic, ...args)
  const points = [], colors = [], emitters = []
  const color = new T.Color()
  function gleam(tint, x, y, z) {
    points.push(x, y, z)
    emitters.push(scope || {x,y,z,radius:3})
    color.set(tint).toArray(colors, colors.length)
  }
  function flush() {
    const material = unlit({ vertexColors: true })
    const leafMaterial = view.leaves ??= canopy(false)
    for (const [geo, p] of props) {
      const mat = geo===organic || geo.name==='banyan' ? leafMaterial : geo.name==='palm' ? canopy(true) : material
      const mesh = new T.InstancedMesh(geo, mat, p.colors.length)
      mesh.instanceMatrix.array.set(p.matrices)
      for (let i = 0; i < p.colors.length; i++) mesh.setColorAt(i, color.set(p.colors[i]))
      view.instances(mesh,p.parcels)
      group.add(mesh)
    }
    if (points.length) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 64
      const c = canvas.getContext('2d')
      const halo = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      for (const [r, a] of [[0, 1], [.08, .79], [.22, .29], [.5, .087], [1, 0]]) halo.addColorStop(r, 'rgba(255,255,255,' + a + ')')
      c.fillStyle = halo; c.fillRect(0, 0, 64, 64)
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      const mat = new T.PointsMaterial({
        map: new T.CanvasTexture(canvas), size: 6, transparent: true, depthWrite: false,
        blending: T.AdditiveBlending, vertexColors: true, toneMapped: false
      })
      geo.setIndex(emitters.map((_,i)=>i))
      const haloPoints=new T.Points(geo,mat)
      view.elements(haloPoints,emitters,1)
      group.add(haloPoints)
    }
  }
  return { put, box, pole, leaves, gleam, flush, section }
}

// Collect the quads for many street signs / strips of windows on one atlas.
export function sheets(group, canvas, view) {
  const positions = [], uv = [], indices = [], bounds=[]
  function face(x, y, z, w, h, yaw = 0, u0 = 0, v0 = 0, u1 = 1, v1 = 1, tilt = 0, parcel=null) {
    bounds.push(parcel || {x,y,z,radius:Math.hypot(w,h)*.5})
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    const i = positions.length / 3
    for (const [dx, dy] of [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]) {
      const dz = dy * Math.sin(tilt)
      positions.push(x + dx*cos + dz*sin, y + dy*Math.cos(tilt), z - dx*sin + dz*cos)
    }
    uv.push(u0,v0, u1,v0, u1,v1, u0,v1)
    indices.push(i,i+1,i+2, i,i+2,i+3)
  }
  function flush() {
    function texture(input) {
      const map = new T.CanvasTexture(input)
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 8
      return map
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    const mat=unlit({polygonOffset:true, polygonOffsetFactor:-.5, polygonOffsetUnits:-3})
    if (typeof canvas==='function') view.texture(mat,level=>texture(canvas(level)))
    else mat.map=texture(canvas)
    const mesh=new T.Mesh(geo,mat)
    view.elements(mesh,bounds)
    group.add(mesh)
  }
  return { face, flush }
}
