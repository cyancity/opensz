import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// 模型按材质写进同一顶点缓冲区。基础几何只在 CPU 创建一次，每个模块可独立替换。
const cube = new T.BoxGeometry(1, 1, 1)
const rounded = new RoundedBoxGeometry(1, 1, 1, 2, .14)
const rod = new T.CylinderGeometry(1, 1, 1, 9)
const round = new T.CylinderGeometry(1, 1, 1, 32)
const pot = new T.CylinderGeometry(1, .76, 1, 16)
const ball = new T.SphereGeometry(1, 9, 6)
const tuft = new T.IcosahedronGeometry(1, 0)
const decal = new T.PlaneGeometry(1, 1)
const up = new T.Vector3(0, 1, 0)
const labels = [
  'A', 'B', 'C', 'D', 'WEST    /    69', '光 影 工 作 室', 'STUDIO   /   01',
  'P', 'EV', '天 台 · 西 翼', '印 力 中 心', 'FUTIAN    /    69',
]

function texture(size, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d'), size)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function plotMaterials() {
  // 所有哑光表面共用低反差噪声，拉近看时能看到板材与石材微小的明暗起伏。
  const grain = texture(256, (ctx, n) => {
    const img = ctx.createImageData(n, n)
    let seed = 847
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const value = 217 + (seed >>> 24) * .15
      img.data[i] = img.data[i + 1] = img.data[i + 2] = value
      img.data[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  })
  const soft = texture(128, (ctx, n) => {
    const g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
    g.addColorStop(0, '#ffffffff')
    g.addColorStop(.38, '#ffffffa0')
    g.addColorStop(.8, '#ffffff16')
    g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, n, n)
  })
  const font = texture(1024, ctx => {
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    labels.forEach((text, i) => {
      const wide = text.length > 2
      ctx.font = '600 ' + (wide ? 62 : 108) + 'px "Microsoft YaHei", "PingFang SC", sans-serif'
      ctx.fillText(text, i % 2 * 512 + 256, Math.floor(i / 2) * 128 + 69, 490)
    })
  })
  const paint = { vertexColors: true, toneMapped: false }
  const blend = { ...paint, map: soft, depthWrite: false, transparent: true }
  const materials = {
    solid: new T.MeshStandardMaterial({ vertexColors: true, roughness: .68, metalness: .09, map: grain }),
    light: new T.MeshBasicMaterial(paint),
    glass: new T.MeshStandardMaterial({ vertexColors: true, roughness: .13, metalness: .36,
      transparent: true, opacity: .28, depthWrite: false }),
    print: new T.MeshBasicMaterial({ ...paint, map: font, transparent: true, depthWrite: false }),
    shadow: new T.MeshBasicMaterial({ ...blend, opacity: .8 }),
    glow: new T.MeshBasicMaterial({ ...blend, opacity: .26, blending: T.AdditiveBlending }),
  }
  return {
    materials,
    dispose() {
      grain.dispose()
      soft.dispose()
      font.dispose()
      Object.values(materials).forEach(m => m.dispose())
    },
  }
}

function pack(parts, mapped) {
  let count = 0, nIndices = 0
  for (const { geo } of parts) {
    count += geo.attributes.position.count
    nIndices += geo.index?.count ?? geo.attributes.position.count
  }
  const position = new Float32Array(count * 3)
  const color = new Float32Array(count * 3)
  const normal = new Float32Array(count * 3)
  const uv = mapped && new Float32Array(count * 2)
  const index = count > 65535 ? new Uint32Array(nIndices) : new Uint16Array(nIndices)
  const nm = new T.Matrix3(), v = new T.Vector3(), c = new T.Color()
  let start = 0, k = 0
  for (const {geo, matrix, tint, text} of parts) {
    const {position: p, normal: n, uv: u} = geo.attributes
    nm.getNormalMatrix(matrix)
    c.set(tint)
    for (let i = 0; i < p.count; i++) {
      const j = start + i
      v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(position, j * 3)
      v.fromBufferAttribute(n, i).applyNormalMatrix(nm).toArray(normal, j * 3)
      c.toArray(color, j * 3)
      if (mapped) {
        uv[j * 2] = text === undefined ? u.getX(i) : (text % 2 + u.getX(i)) * .5
        uv[j * 2 + 1] = text === undefined ? u.getY(i) : 1 - (Math.floor(text / 2) + 1 - u.getY(i)) / 8
      }
    }
    const end = geo.index?.count ?? p.count
    for (let i = 0; i < end; i++) index[k++] = start + (geo.index ? geo.index.getX(i) : i)
    start += p.count
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.BufferAttribute(normal, 3))
  geometry.setAttribute('color', new T.BufferAttribute(color, 3))
  if (mapped) geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geometry.setIndex(new T.BufferAttribute(index, 1))
  geometry.computeBoundingSphere()
  return geometry
}

export class Batch {
  constructor(materials) {
    this.materials = materials
    this.parts = new Map()
    this.seed = 6936
  }
  rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  add(kind, geo, tint, matrix, text) {
    if (!this.parts.has(kind)) this.parts.set(kind, [])
    this.parts.get(kind).push({ geo, matrix, tint, text })
  }
  shape(kind, geo, color, x, y, z, w, h, d, angle = 0, tilt = 0, bank = 0, text) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt, angle, bank, 'YXZ'))
    m.scale(new T.Vector3(w, h, d)).setPosition(x, y, z)
    this.add(kind, geo, color, m, text)
  }
  box(...args) { this.shape('solid', cube, ...args) }
  cushion(...args) { this.shape('solid', rounded, ...args) }
  glass(...args) { this.shape('glass', cube, ...args) }
  lit(...args) { this.shape('light', cube, ...args) }
  disk(c, x, y, z, radius, height, kind = 'solid') {
    this.shape(kind, round, c, x, y, z, radius, height, radius)
  }
  vase(c, x, y, z, radius, height) { this.shape('solid', pot, c, x, y, z, radius, height, radius) }
  orb(...args) { this.shape('solid', ball, ...args) }
  lamp(...args) { this.shape('light', ball, ...args) }
  leaf(...args) { this.shape('solid', tuft, ...args) }
  beam(c, x, y, z, x2, y2, z2, r, kind = 'solid') {
    const dir = new T.Vector3(x2 - x, y2 - y, z2 - z)
    const mid = new T.Vector3((x + x2) / 2, (y + y2) / 2, (z + z2) / 2)
    const scale = new T.Vector3(r, dir.length(), r)
    const q = new T.Quaternion().setFromUnitVectors(up, dir.normalize())
    this.add(kind, rod, c, new T.Matrix4().compose(mid, q, scale))
  }
  shadow(x, y, z, w, d, angle = 0) {
    this.shape('shadow', decal, 0x080c19, x, y, z, w, d, 1, angle, -Math.PI / 2)
  }
  glow(c, x, y, z, w, d, angle = 0, tilt = -Math.PI / 2) {
    this.shape('glow', decal, c, x, y, z, w, d, 1, angle, tilt)
  }
  label(text, c, x, y, z, w, h, yaw = 0, tilt = 0) {
    const id = labels.indexOf(text)
    if (id !== -1) this.shape('print', decal, c, x, y, z, w, h, 1, yaw, tilt, 0, id)
  }
  end() {
    const group = new T.Group()
    for (const [kind, list] of this.parts) {
      const material = this.materials[kind]
      const mesh = new T.Mesh(pack(list, !!material.map), material)
      if (kind === 'shadow') mesh.renderOrder = 1
      if (kind === 'glow') mesh.renderOrder = 2
      if (kind === 'glass') mesh.renderOrder = 3
      mesh.matrixAutoUpdate = false
      group.add(mesh)
    }
    this.parts.clear()
    return group
  }
}
