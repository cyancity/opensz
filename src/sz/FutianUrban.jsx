// 福田河道、桥梁、路名牌与外圈地平线。
// 性能改造：所有静态小品（桥/栏杆/立柱/牌面背板/雨棚）按材质分桶烘焙合并成 ~5 个 mesh；
// 文字牌面全部进一张 1024² atlas（1 个 draw）；远景天际线改 instancedMesh。
// 全部静态几何（useMemo 构建、无每帧分配）；唯一动画是水面贴图 offset 流动。
import { useEffect, useMemo } from 'react'
import { streetGround, streetGroundMap } from '../sz3/geo/wongteeGround.js'
import { Y } from './futianSurface.js'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as futian from '../maps/streetGrid.js'
import { waterTexture, seededRandom } from './tex'
import { RCX, RCZ, RX, RZ, inRect, ROAD_SIGNS_FIXED } from '../sz3/collision/roadSigns.js'

// ---------- 契约容错：缺失/为空时降级 ----------
const RIVERS = (Array.isArray(futian.RIVERS) && futian.RIVERS.length ? futian.RIVERS
  : Array.isArray(futian.RIVER) && futian.RIVER.length && Array.isArray(futian.RIVER[0]?.pts) ? futian.RIVER
  : [])
// ============================================================
// 静态合批工具：按材质 key 分桶，几何体克隆+烘焙世界矩阵+烘焙顶点色，最后每桶 merge 成 1 个 mesh
// ============================================================
const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
// 组合矩阵：平移 (x,y,z)，yaw 绕 y、rx 绕 x，缩放 (sx,sy,sz)。顺序 T · R · S
function trs(x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx, rx = 0) {
  _p.set(x, y, z)
  _e.set(rx, yaw, 0)
  _q.setFromEuler(_e)
  _s.set(sx, sy, sz)
  return new THREE.Matrix4().compose(_p, _q, _s)
}

// 基础几何（单位尺寸，靠矩阵缩放）
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1)
const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10) // 半径 0.5 高 1，中心 y=0
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1)

const _c = new THREE.Color()
// 烘焙顶点色（merge 桶材质开 vertexColors，同桶多色合一 draw）
function tintGeo(geo, hex) {
  const n = geo.attributes.position.count
  const arr = new Float32Array(n * 3)
  _c.set(hex)
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
}

function createBatcher() {
  const buckets = new Map()
  return {
    // key=材质桶；geo 用基础几何；mat4 世界矩阵；tint 顶点色
    add(key, geo, mat4, tint = '#ffffff') {
      const g = geo.clone()
      if (mat4) g.applyMatrix4(mat4)
      tintGeo(g, tint)
      let arr = buckets.get(key)
      if (!arr) buckets.set(key, (arr = []))
      arr.push(g)
    },
    build() {
      const out = {}
      for (const [k, list] of buckets) {
        const g = list.length === 1 ? list[0] : mergeGeometries(list, false)
        if (list.length > 1) list.forEach((x) => x.dispose())
        out[k] = g || null
      }
      return out
    },
  }
}

// 桶材质（模块级共享）：solid 哑光 / metal 金属 / lit 自发光灯箱（夜间招牌观感）/ canopy 雨棚玻璃
const MATS = {
  solid: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.85, metalness: 0.04 }),
  metal: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.45, metalness: 0.62 }),
  lit: new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true }),
  canopy: new THREE.MeshPhysicalMaterial({ color: '#9fc4d8', transparent: true, opacity: 0.42, roughness: 0.12, metalness: 0.1 }),
}

// 静态合并 mesh：几何已烘焙世界坐标，矩阵恒等，彻底冻结
function StaticMesh({ geo, mat, shadow = false, name = '' }) {
  if (!geo) return null
  return (
    <mesh
      name={name} geometry={geo} material={mat}
      castShadow={shadow} receiveShadow
      matrixAutoUpdate={false} matrixWorldAutoUpdate={false}
    />
  )
}

// ============================================================
// 招牌 atlas：所有文字牌面（路牌/商铺/地铁/高铁站）画进一张 ≤1024² canvas，全部牌面合并为 1 个 mesh
// ============================================================
const ATLAS_COLS = 4, ATLAS_CW = 256, ATLAS_CH = 64, ATLAS_MAX_H = 1024

function buildSignAtlas(entries) {
  const rows = Math.ceil(entries.length / ATLAS_COLS)
  if (rows * ATLAS_CH > ATLAS_MAX_H) entries = entries.slice(0, Math.floor(ATLAS_MAX_H / ATLAS_CH) * ATLAS_COLS)
  const W = ATLAS_COLS * ATLAS_CW // 1024
  const H = Math.ceil(entries.length / ATLAS_COLS) * ATLAS_CH
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const ctx = c.getContext('2d')
  entries.forEach((en, i) => {
    const col = i % ATLAS_COLS, row = Math.floor(i / ATLAS_COLS)
    const x0 = col * ATLAS_CW, y0 = row * ATLAS_CH
    const w = ATLAS_CW, h = ATLAS_CH
    // 底板竖向微渐变
    const bgc = new THREE.Color(en.bg)
    const g = ctx.createLinearGradient(0, y0, 0, y0 + h)
    g.addColorStop(0, `#${bgc.clone().multiplyScalar(1.12).getHexString()}`)
    g.addColorStop(1, `#${bgc.clone().multiplyScalar(0.86).getHexString()}`)
    ctx.fillStyle = g
    ctx.fillRect(x0, y0, w, h)
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'
    ctx.lineWidth = 2
    ctx.strokeRect(x0 + 2, y0 + 2, w - 4, h - 4)
    // 主文字（超长收缩）
    ctx.fillStyle = en.fg || '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const mainSize = en.sub ? Math.floor(h * 0.5) : Math.floor(h * 0.58)
    let fs = mainSize
    ctx.font = `bold ${fs}px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif`
    while (ctx.measureText(en.text).width > w * 0.86 && fs > 8) {
      fs -= 2
      ctx.font = `bold ${fs}px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif`
    }
    ctx.fillText(en.text, x0 + w / 2, y0 + (en.sub ? h * 0.36 : h * 0.52))
    if (en.sub) {
      ctx.font = `${Math.floor(h * 0.22)}px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif`
      ctx.globalAlpha = 0.9
      ctx.fillText(en.sub, x0 + w / 2, y0 + h * 0.76)
      ctx.globalAlpha = 1
    }
    // uv rect（CanvasTexture flipY：canvas 顶 = v 大）
    en.rect = [
      (col * ATLAS_CW) / W,
      1 - ((row + 1) * ATLAS_CH) / H,
      ((col + 1) * ATLAS_CW) / W,
      1 - (row * ATLAS_CH) / H,
    ]
  })
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

// 牌面网格合并：panels = [{ mat4, entry }]，unit plane 已由 mat4 缩放定位；uv 重映射到 atlas 格
function buildPanelGeo(panels) {
  if (!panels.length) return null
  const geos = []
  for (const p of panels) {
    const g = UNIT_PLANE.clone()
    g.applyMatrix4(p.mat4)
    const uv = g.attributes.uv
    const [u0, v0, u1, v1] = p.entry.rect
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0))
    }
    geos.push(g)
  }
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
  if (geos.length > 1) geos.forEach((x) => x.dispose())
  return merged
}

const PANEL_MAT = new THREE.MeshBasicMaterial({ color: '#ffffff' }) // map 后挂；招牌背光观感，日夜可读

// ============================================================
// 1. 河道水面（合并为水面 1 mesh + 驳岸 1 mesh；offset 流动动画保留）
// ============================================================
function buildRibbon(pts, width, y = 0) {
  // 沿中心线生成水平 ribbon：顶点、uv（u=横向0..1，v=弧长/6 平铺）
  const n = pts.length
  if (n < 2) return null
  const pos = [], uv = [], idx = []
  const hw = width / 2
  let arc = 0
  for (let i = 0; i < n; i++) {
    const [x, z] = pts[i]
    const [px, pz] = pts[Math.max(0, i - 1)]
    const [nx, nz] = pts[Math.min(n - 1, i + 1)]
    let dx = nx - px, dz = nz - pz
    const len = Math.hypot(dx, dz) || 1
    dx /= len; dz /= len
    // 法线（水平面内垂直于流向）
    const ox = -dz, oz = dx
    if (i > 0) arc += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1])
    pos.push(x + ox * hw, y, z + oz * hw, x - ox * hw, y, z - oz * hw)
    const v = arc / 6
    uv.push(0, v, 1, v)
    if (i < n - 1) {
      const a = i * 2, b = i * 2 + 1, cc = i * 2 + 2, d = i * 2 + 3
      idx.push(a, b, cc, b, d, cc)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function riverOffset(pts, i, side, dist) {
  const [x, z] = pts[i]
  const [px, pz] = pts[Math.max(0, i - 1)]
  const [nx, nz] = pts[Math.min(pts.length - 1, i + 1)]
  let dx = nx - px, dz = nz - pz
  const len = Math.hypot(dx, dz) || 1
  dx /= len; dz /= len
  return [x + (-dz) * dist * side, z + dx * dist * side]
}

function RiverWater() {
  const data = useMemo(() => {
    if (!RIVERS.length) return null
    const waterGeos = []
    const bankGeos = []
    for (const r of RIVERS) {
      if (!r || !Array.isArray(r.pts) || r.pts.length < 2) continue
      const w = r.width || 3
      const g = buildRibbon(r.pts, w, Y.water)
      if (g) waterGeos.push(g)
      // 两侧驳岸：深色窄条（比水面低 0.002，宽 0.6u，紧贴水缘）
      for (const side of [1, -1]) {
        const line = r.pts.map((_, i) => riverOffset(r.pts, i, side, w / 2 + 0.3))
        const bg = buildRibbon(line, 0.6, Y.water-.002)
        if (bg) bankGeos.push(bg)
      }
    }
    if (!waterGeos.length) return null
    const merge = (list) => {
      const g = list.length === 1 ? list[0] : mergeGeometries(list, false)
      if (list.length > 1) list.forEach((x) => x.dispose())
      return g
    }
    // 共享材质实例：所有河段水面共用一份（offset 动画只需调一处）
    const waterMat = new THREE.MeshStandardMaterial({
      map: waterTexture(),
      bumpMap: waterTexture(),
      bumpScale: 0.6,
      transparent: true,
      opacity: 0.9,
      roughness: 0.15,
      metalness: 0.35,
      color: new THREE.Color('#b8d4dc'),
    })
    const bankMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#3a4149'), roughness: 0.9 })
    return { water: merge(waterGeos), banks: merge(bankGeos), waterMat, bankMat }
  }, [])

  // 水面流动：共享材质，平铺 offset 滚动（v 沿弧长方向）
  useFrame((_, dt) => {
    if (data?.waterMat?.map) data.waterMat.map.offset.y += dt * 0.02
  })

  if (!data) return null
  return (
    <>
      <StaticMesh geo={data.banks} mat={data.bankMat} />
      <StaticMesh geo={data.water} mat={data.waterMat} />
    </>
  )
}

// ============================================================
import { onAvenue } from '../sz3/avenue/axis.js'
import { addRiverBridges } from '../sz3/geo/riverModel.js'

function buildStaticUrban() {
  const B = createBatcher()
  const atlasEntries = []
  const panels = []
  const addPanel = (entry, mat4) => {
    atlasEntries.push(entry)
    panels.push({ entry, mat4 })
  }

  // Bridge slabs and parapets share the collision profile and existing draws.
  addRiverBridges(B, UNIT_BOX, UNIT_CYL)

  // ---- 路名牌：立柱 metal、牌面背板 solid，双面 atlas 牌面 ----
  for (const s of ROAD_SIGNS_FIXED) {
    if ((s.name === '深南大道' || onAvenue(s.x,s.z,1.5))) continue
    const bg = s.ew ? '#1a5fb4' : '#0e7a3a'
    const M = trs(s.x, 0, s.z)
    B.add('metal', UNIT_CYL, M.clone().multiply(trs(0, 1.3, 0, 0, 0.09, 2.6, 0.09)), '#8a9096')
    B.add('solid', UNIT_BOX, M.clone().multiply(trs(0, 2.42, 0, 0, 2.4, 0.5, 0.05)), bg)
    for (const side of [1, -1]) {
      addPanel(
        { text: s.name, bg },
        M.clone().multiply(trs(0, 2.42, side * 0.028, side > 0 ? 0 : Math.PI, 2.34, 0.45, 1))
      )
    }
  }

  // atlas 在收集完所有牌面后统一绘制
  const atlasTex = buildSignAtlas(atlasEntries)
  const panelGeo = buildPanelGeo(panels)
  const buckets = B.build()
  return { buckets, panelGeo, atlasTex }
}

function UrbanStatic() {
  const data = useMemo(() => {
    return buildStaticUrban()
  }, [])
  const panelMat = useMemo(() => {
    if (!data?.atlasTex) return null
    const m = PANEL_MAT.clone()
    m.map = data.atlasTex
    return m
  }, [data])
  if (!data) return null
  return (
    <>
      <StaticMesh name="福田 · 河桥与标牌 · 混凝土" geo={data.buckets.solid} mat={MATS.solid} />
      <StaticMesh name="福田 · 河桥与标牌 · 金属" geo={data.buckets.metal} mat={MATS.metal} />
      <StaticMesh geo={data.buckets.lit} mat={MATS.lit} />
      <StaticMesh geo={data.buckets.canopy} mat={MATS.canopy} />
      {data.panelGeo && panelMat && (
        <mesh
          geometry={data.panelGeo} material={panelMat}
          matrixAutoUpdate={false} matrixWorldAutoUpdate={false}
        />
      )}
    </>
  )
}

// ============================================================
// 6. 外圈地面 + 远景天际线剪影（instanced，1 draw）
// ============================================================
const SKYLINE = (() => {
  const rnd = seededRandom(20261214)
  const out = []
  const N = 64
  const sides = [
    { n: 0.4, x0: RCX - RX - 160, x1: RCX - RX - 30, z0: RCZ - RZ - 60, z1: RCZ + RZ + 60 },
    { n: 0.2, x0: RCX + RX + 30, x1: RCX + RX + 160, z0: RCZ - RZ - 60, z1: RCZ + RZ + 60 },
    { n: 0.2, x0: RCX - RX - 60, x1: RCX + RX + 60, z0: RCZ - RZ - 160, z1: RCZ - RZ - 30 },
    { n: 0.2, x0: RCX - RX - 60, x1: RCX + RX + 60, z0: RCZ + RZ + 30, z1: RCZ + RZ + 160 },
  ]
  for (const sd of sides) {
    const cnt = Math.round(N * sd.n)
    for (let k = 0; k < cnt; k++) {
      const x = sd.x0 + rnd() * (sd.x1 - sd.x0)
      const z = sd.z0 + rnd() * (sd.z1 - sd.z0)
      if (inRect(x, z, -2)) continue
      const w = 10 + rnd() * 24
      const d = 10 + rnd() * 24
      const h = 8 + rnd() * rnd() * 36
      const tint = 0.5 + rnd() * 0.5
      out.push({ x, z, w, d, h, tint, yaw: rnd() * Math.PI })
    }
  }
  return out
})()

function OuterGround() {
  // Both layers span the mall. A solid fallback here would cap the courtyards.
  const surface = useMemo(() => streetGround(RCX, RCZ, RX + 350, RZ + 350), [])
  const paving = useMemo(() => streetGroundMap(RX+350,RZ+350), [])
  useEffect(() => () => { surface.dispose(); paving.dispose() }, [surface,paving])
  const skyline = useMemo(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1)
    geo.translate(0, 0.5, 0) // 底面在 y=0，便于按高度缩放
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: true })
    const inst = new THREE.InstancedMesh(geo, mat, SKYLINE.length)
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    SKYLINE.forEach((b, i) => {
      o.position.set(b.x, -0.05, b.z)
      o.rotation.set(0, b.yaw, 0)
      o.scale.set(b.w, b.h, b.d)
      o.updateMatrix()
      inst.setMatrixAt(i, o.matrix)
      c.setRGB(0.42 * b.tint + 0.2, 0.5 * b.tint + 0.24, 0.58 * b.tint + 0.28)
      inst.setColorAt(i, c)
    })
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    inst.matrixAutoUpdate = false
    inst.matrixWorldAutoUpdate = false
    inst.updateMatrix()
    return inst
  }, [])
  return (
    <>
      {/* 延续市区铺装的纹理比例，降低远景与主地表之间的明度跳变。 */}
      <mesh position={[RCX, Y.outer, RCZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <primitive object={surface} attach="geometry" />
        <meshStandardMaterial map={paving} color="#d5ddcf" roughness={.95} />
      </mesh>
      <primitive object={skyline} />
    </>
  )
}

// ============================================================
// 总装
// ============================================================
export function FutianUrban() {
  return (
    <group>
      <OuterGround />
      <RiverWater />
      <UrbanStatic />
    </group>
  )
}

export default FutianUrban
