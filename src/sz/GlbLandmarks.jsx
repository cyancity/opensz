// 福田 GLB 精模地标：会展中心 / 平安金融中心 / 市民中心 / 山姆会员商店（印力中心）
// 模型为米制、Y-up、原点在建筑基座中心；场景 1u = 5m，统一 scale 0.2。
// 性能改造：每个 GLB 经 mergeStatic 按材质合并成 5~6 个 mesh（原 40~90 个 mesh/地标），
// 合并结果冻结矩阵；平安航空灯球保留独立小 mesh 做闪烁动画（不投影）。
// 山姆屋顶附加程序化停车场平面（canvas 贴图）与南面登楼坡道、招牌。
import { Suspense, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { mergeStatic } from '../perf/merge.js'
import { signTexture } from './tex.js'
import { distanceUnits, quality } from '../perf/settings.js'
import { getState, sz } from '../sz3/store.js'
import { SAMS_POS, createSamsRange, samsInspection } from './samsRange.js'
import { paintParkingAsphalt } from './parkingAsphalt.js'

const S = 0.2

// 克隆 GLB 场景 → mergeStatic 按材质分桶合并（世界矩阵烘焙进顶点，结果相对原 group 原点）
// keepMeshes：需要保持独立（动画/交互）的 mesh 名称正则，合并时跳过，另行返回
function prepMerged(scene, { keepRe = null } = {}) {
  const clone = scene.clone(true)
  clone.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = true
    if (keepRe && (keepRe.test(o.name) || keepRe.test(o.material?.name || ''))) {
      o.userData.noMerge = true
    }
  })
  clone.updateWorldMatrix(true, true)
  // 摘下要独立的 mesh（保留世界变换）
  const kept = []
  if (keepRe) {
    clone.traverse((o) => {
      if (o.isMesh && o.userData.noMerge) {
        const m = new THREE.Mesh(o.geometry, o.material.clone())
        m.castShadow = false // 小球/小灯不投影，省 shadow pass
        m.receiveShadow = true
        o.matrixWorld.decompose(m.position, m.quaternion, m.scale)
        kept.push(m)
      }
    })
  }
  const { group, stats } = mergeStatic(clone)
  // mergeStatic 输出根 matrixAutoUpdate=false 且矩阵为恒等（顶点已按相对根烘焙），直接可用
  return { group, kept, stats }
}

// 合并后的 GLB 组：外层普通 group 承接缩放/定位（矩阵自动更新），内层冻结不动
function MergedGlb({ data, scale = S, position = [0, 0, 0], extra = null }) {
  return (
    <group scale={scale} position={position}>
      <primitive object={data.group} />
      {data.kept.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
      {extra}
    </group>
  )
}

// ---------- 平安金融中心：599m 塔，航空灯球 1.2s 周期闪烁 ----------
export function PingAnGlb() {
  const { scene } = useGLTF(import.meta.env.BASE_URL+'sz/glb/pingan.glb')
  const data = useMemo(() => prepMerged(scene, { keepRe: /beacon/i }), [scene])
  const beacons = data.kept
  useFrame(({ clock }) => {
    if (!beacons.length) return
    const t = (clock.elapsedTime % 1.2) / 1.2
    const flash = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2)), 6)
    for (const b of beacons) b.material.emissiveIntensity = 1.2 + flash * 7
  })
  return <MergedGlb data={data} position={[-91, 0, -70]} />
}

// ---------- 市民中心：486m 展翅屋顶（界外北面，随地图扩展可见） ----------
export function CivicGlb() {
  const { scene } = useGLTF(import.meta.env.BASE_URL+'sz/glb/civic.glb')
  const data = useMemo(() => prepMerged(scene), [scene])
  return (
    <>
      <MergedGlb data={data} position={[-4.6, 0, -286.4]} />
    </>
  )
}

// ---------- 山姆屋顶停车场贴图：沥青底 + 垂直车位排 + 车道 + 零星停放车辆（懒生成+缓存） ----------
let _parkingTex = null
function parkingTexture() {
  if (_parkingTex) return _parkingTex
  // 平面覆盖屋面内净区约 185×167m，canvas 1024²，米 → 像素比例分别换算
  const W = 1024, H = 928
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const ctx = c.getContext('2d')
  const MX = 185.5, MZ = 167.3 // 贴图对应的米制跨度
  const sx = W / MX, sy = H / MZ
  const rnd = paintParkingAsphalt(ctx, W, H)
  // 车位排：沿 x 方向排开的垂直车位（2.5m 宽 × 5m 深），排间行车道 6.5m，沿深度方向循环
  const stallW = 2.5, stallD = 5, aisle = 6.5, margin = 3
  ctx.strokeStyle = 'rgba(232,234,228,0.85)'
  ctx.lineWidth = 2
  const carColors = ['#c8ccd2', '#3a4a5c', '#7a2e28', '#23272c', '#d8d8d4', '#4a5e46', '#565e68']
  for (let z0 = margin; z0 + stallD < MZ - margin; z0 += stallD + aisle) {
    ctx.beginPath()
    ctx.moveTo(margin * sx, (z0 + stallD) * sy)
    ctx.lineTo((MX - margin) * sx, (z0 + stallD) * sy)
    ctx.stroke()
    for (let x = margin; x + stallW <= MX - margin; x += stallW) {
      ctx.beginPath()
      ctx.moveTo(x * sx, z0 * sy)
      ctx.lineTo(x * sx, (z0 + stallD) * sy)
      ctx.stroke()
      if (rnd() < 0.34) {
        const cw = 1.9 * sx, cl = 4.6 * sy
        const cx = (x + stallW / 2) * sx - cw / 2
        const cz = (z0 + 0.2) * sy
        ctx.fillStyle = carColors[Math.floor(rnd() * carColors.length)]
        ctx.fillRect(cx, cz, cw, cl)
        ctx.fillStyle = 'rgba(255,255,255,0.10)'
        ctx.fillRect(cx, cz, cw, cl * 0.35)
      }
    }
    const ay = (z0 + stallD + aisle / 2) * sy
    ctx.strokeStyle = 'rgba(210,214,206,0.4)'
    ctx.setLineDash([14, 18])
    ctx.beginPath()
    ctx.moveTo(margin * sx, ay)
    ctx.lineTo((MX - margin) * sx, ay)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.strokeStyle = 'rgba(232,234,228,0.85)'
  }
  ctx.strokeStyle = 'rgba(232,234,228,0.7)'
  ctx.lineWidth = 3
  ctx.strokeRect(margin * sx, margin * sy, (MX - margin * 2) * sx, (MZ - margin * 2) * sy)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  _parkingTex = tex
  return tex
}

// ---------- 山姆会员商店（印力中心）：188×169m 大盒 + 屋顶停车场 + 南侧登楼坡道 + 招牌 ----------
// GLB 轮廓=OSM way 925221217 印力中心，质心 (-996.4,-307.9)u（坐标已是 u，不得再乘 0.2！）
// GLB 局部范围 x[-88,99.5] z[-80.2,89.1]m ×0.2 → 场景足迹 x[-1014,-976.5] z[-323.9,-290.1]u，屋面 y=18m=3.6u
const SAMS_URL = import.meta.env.BASE_URL+'sz/glb/sams.glb'
const ROOF = { cx: -994.4, cz: -306.7, y: 3.62, w: 39.9, d: 33.5 }
// 坡道：沿南面东西向，东低西高，西端抵西南角屋面标高
const RAMP = (() => {
  const len = 34, rise = 3.5, z = -288.1
  const slope = -Math.atan2(rise, len)
  return { len: Math.hypot(len, rise), slope, z, cx: -996.4, cy: 2.0 }
})()

// 坡道 + 双侧护栏静态合并（一次 useMemo，3 盒 2 材质 → 2 桶 2 mesh）
function useSamsRamp() {
  return useMemo(() => {
    const grp = new THREE.Group()
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(RAMP.len, 0.3, 4),
      new THREE.MeshStandardMaterial({ color: '#3a3f46', roughness: 0.9 })
    )
    deck.receiveShadow = true
    grp.add(deck)
    const railMat = new THREE.MeshStandardMaterial({ color: '#8a8f96', roughness: 0.7, metalness: 0.3 })
    for (const zo of [-1.9, 1.9]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(RAMP.len, 0.28, 0.14), railMat)
      rail.position.set(0, 0.42, zo)
      grp.add(rail)
    }
    const { group } = mergeStatic(grp)
    return group
  }, [])
}

export function SamsGlb() {
  const advance = useMemo(() => createSamsRange(samsInspection(new URLSearchParams(location.search))), [])
  const [near, show] = useState(() => advance(distanceUnits[quality.distance]+24, sz.pos, null, getState().ride?.target?.pos) === 2)
  const requested = useRef(near ? 2 : 0)
  useFrame(({camera}) => {
    if (requested.current === 2) return
    const next = advance(distanceUnits[quality.distance]+24, sz.pos, camera, getState().ride?.target?.pos)
    if (next <= requested.current) return
    requested.current = next
    if (next === 1) useGLTF.preload(SAMS_URL)
    else show(true)
  }, .5)
  // 远端资源异步加载时，让已显示的平安、市民中心和会展屋面保持在场。
  return near ? <Suspense fallback={null}><SamsModel/></Suspense> : null
}

function SamsModel() {
  const { scene } = useGLTF(SAMS_URL)
  const data = useMemo(() => prepMerged(scene), [scene])
  const ramp = useSamsRamp()
  const parkTex = useMemo(() => {
    try { return parkingTexture() } catch { return null }
  }, [])
  const samsSign = useMemo(() => {
    try { return signTexture('山姆会员商店', { sub: "SAM'S CLUB", bg: '#004c8f', w: 512, h: 104 }) } catch { return null }
  }, [])
  const incenterSign = useMemo(() => {
    try { return signTexture('印力中心', { sub: 'INCITY', bg: '#23303c', w: 384, h: 96 }) } catch { return null }
  }, [])
  return (
    <>
      <MergedGlb data={data} position={SAMS_POS} />
      {/* 屋顶停车场：平整可走的屋面层，女儿墙内退 */}
      <mesh rotation-x={-Math.PI / 2} position={[ROOF.cx, ROOF.y + 0.02, ROOF.cz]} receiveShadow>
        <planeGeometry args={[ROOF.w, ROOF.d]} />
        <meshStandardMaterial
          color={parkTex ? '#c4c8cc' : '#3a3e44'} roughness={0.92}
          map={parkTex || null}
        />
      </mesh>
      {/* 南侧登楼坡道：东端落地、西端抵屋面（静态合并 2 mesh） */}
      <group position={[RAMP.cx, RAMP.cy, RAMP.z]} rotation-z={RAMP.slope}>
        <primitive object={ramp} />
      </group>
      {/* 南侧入口大招牌：山姆蓝底白字 */}
      {samsSign && (
        <mesh position={[-996.4, 2.2, -289.9]} rotation-y={Math.PI}>
          <planeGeometry args={[8, 1.6]} />
          <meshStandardMaterial map={samsSign} emissive="#ffffff" emissiveMap={samsSign} emissiveIntensity={0.45} roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* 印力中心小牌：大招牌旁 */}
      {incenterSign && (
        <mesh position={[-989.8, 2.1, -289.9]} rotation-y={Math.PI}>
          <planeGeometry args={[4, 1]} />
          <meshStandardMaterial map={incenterSign} emissive="#ffffff" emissiveMap={incenterSign} emissiveIntensity={0.4} roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  )
}

useGLTF.preload(import.meta.env.BASE_URL+'sz/glb/pingan.glb')
useGLTF.preload(import.meta.env.BASE_URL+'sz/glb/civic.glb')
