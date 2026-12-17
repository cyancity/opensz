// 城市切片加载失败时，按同一份 OSM 路网在本地构建路带和车道线。
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import osm from './futian-osm.json'
import {asphaltPath,asphaltEnds} from '../sz3/geo/fuhuaSurface.js'
import {mergeAsphalt} from '../sz3/geo/asphaltUnion.js'
import {streetPaint} from '../sz3/geo/streetPaint.js'
import {laneDashGeometry} from '../sz3/geo/laneDash.js'
import { U_PER_METER as S } from '../sz3/geo/scale.js'
import { mainShennan } from '../sz3/avenue/axis.js'
import { inBounds, isMajor } from './futianGeometry.js'
import { Y, FLAT_MAT_OPTS, tilingTex } from './futianSurface.js'

// ---------- 路带几何：按弧长/宽度生成 uv（贴图平铺），支持横向偏移（人行道） ----------
function ribbonUV(p, w, y, { uvScale = 0.18, offset = 0, ends } = {}) {
  // p 单位坐标折线，w 单位宽；offset 为沿法向偏移量（路中心 → 带中心）
  const pos = []
  const idx = []
  const uv = []
  const dirs = []
  for (let i = 0; i < p.length - 1; i++) {
    const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1]
    const l = Math.hypot(dx, dz) || 1
    dirs.push([dx / l, dz / l])
  }
  const half = w / 2
  let arc = 0
  for (let i = 0; i < p.length; i++) {
    let d
    if (i === 0) d = ends?.first??dirs[0]
    else if (i === p.length - 1) d = ends?.last??dirs[dirs.length - 1]
    else {
      const ax = dirs[i - 1][0] + dirs[i][0], az = dirs[i - 1][1] + dirs[i][1]
      const l = Math.hypot(ax, az) || 1
      d = [ax / l, az / l]
    }
    if (i > 0) arc += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])
    const nx = -d[1], nz = d[0]
    const cx = p[i][0] + nx * offset, cz = p[i][1] + nz * offset
    pos.push(cx + nx * half, y, cz + nz * half, cx - nx * half, y, cz - nz * half)
    const v = arc * uvScale
    uv.push(0, v, 1, v)
    if (i > 0) {
      const a = (i - 1) * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) // 正面朝上，避免俯看被背面剔除
    }
  }
  return { pos, idx, uv }
}

function buildRoadGeos() {
  const acc = () => ({ pos: [], idx: [], uv: [], base: 0 })
  const major = acc(), minor = acc(), yellow = acc()
  const dashSpots = []
  const push = (dst, r) => {
    for (const v of r.pos) dst.pos.push(v)
    for (const t of r.idx) dst.idx.push(t + dst.base)
    for (const u of r.uv) dst.uv.push(u)
    dst.base += r.pos.length / 3
  }
  for (const r of osm.roads) {
    if ((mainShennan(r)||r.tunnel||r.layer<0)) continue
    if (!inBounds(r.p, 30) || r.p.length < 2) continue
    const pts = r.p.map(([x, z]) => [x * S, z * S])
    const w = Math.max(1.2, r.w * S)
    const maj = isMajor(r)
    const surface = asphaltPath(r.n,w,pts)
    if(surface)push(maj ? major : minor, ribbonUV(surface,w,maj?Y.major:Y.minor,{ends:asphaltEnds(r.n,w,surface)}))
    if (maj) {
      const {lines,dashes}=streetPaint(r,pts,w)
      for(const strip of lines)push(yellow,ribbonUV(strip,.048,Y.paint,{uvScale:.001}))
      dashSpots.push(...dashes)
    }
  }
  const paint=streetPaint()
  for(const strip of paint.lines)push(yellow,ribbonUV(strip,.048,Y.paint,{uvScale:.001}))
  dashSpots.push(...paint.dashes)
  const mk = (a) => {
    if (!a.pos.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2))
    g.setIndex(a.idx)
    if(a===major||a===minor)return mergeAsphalt(g)
    g.computeVertexNormals()
    return g
  }
  return { major: mk(major), minor: mk(minor), yellow: mk(yellow), dashSpots }
}

export function FutianRoads() {
  const { major, minor, yellow, dashSpots } = useMemo(() => buildRoadGeos(), [])
  const asphalt = useMemo(() => tilingTex('asphaltTexture'), [])
  return (
    <>
      {minor && (
        <mesh geometry={minor} receiveShadow matrixAutoUpdate={false} matrixWorldAutoUpdate={false}>
          <meshStandardMaterial
            color={asphalt ? '#ffffff' : '#464e58'} roughness={0.92}
            map={asphalt || null} {...FLAT_MAT_OPTS}
          />
        </mesh>
      )}
      {major && (
        <mesh geometry={major} receiveShadow matrixAutoUpdate={false} matrixWorldAutoUpdate={false}>
          <meshStandardMaterial
            color={asphalt ? '#ffffff' : '#444e59'} roughness={0.9}
            map={asphalt || null} {...FLAT_MAT_OPTS}
          />
        </mesh>
      )}
      {yellow && (
        <mesh geometry={yellow} matrixAutoUpdate={false} matrixWorldAutoUpdate={false}>
          <meshBasicMaterial color="#c8a838" toneMapped={false} {...FLAT_MAT_OPTS} polygonOffsetUnits={-2} />
        </mesh>
      )}
      <LaneDashes spots={dashSpots} />
      {/* 街景模式：斑马线由 src/sz3/Street.jsx 按所有路口统一绘制，跳过这里的 6 个硬编码 */}
    </>
  )
}

function LaneDashes({ spots }) {
  const ref = useRef()
  const geo = useMemo(laneDashGeometry, [])
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    spots.forEach((s, i) => {
      o.position.set(s.x, Y.dash, s.z)
      o.rotation.set(0, s.yaw, 0)
      o.scale.setScalar(1)
      o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [spots])
  if (!spots.length) return null
  return (
    <instancedMesh ref={ref} args={[geo, undefined, spots.length]} frustumCulled={false}>
      <meshBasicMaterial color="#cfd4c8" toneMapped={false} {...FLAT_MAT_OPTS} polygonOffsetUnits={-2} />
    </instancedMesh>
  )
}
