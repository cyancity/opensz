// 来了就是深圳人 v3：街道家具层 —— 铺砖人行道、路缘石、行道树、路灯、斑马线/停止线、红绿灯
// 地表和灯杆批量构建。镜头或信号相位变化时更新显示的实例。
// 密度策略：核心游玩区 x∈[-300,200] z∈[-350,150] 全密度；
//   扩展区（相机雾内可达范围 |x+470|<700, |z+140|<380）按 1/5（树）、1/4（灯）稀疏化；区外不放。
//   铺面按街区过滤，石材和盲道共用一张镶拼网格。
import { useLayoutEffect, useMemo, useRef } from 'react'
import { filterByView } from '../perf/streetVisibility.js'
import { useFrame, useThree } from '@react-three/fiber'
import { facadeUniforms } from '../FutianScene.jsx'
import * as THREE from 'three'
import { streetFurniture } from './collision/streetLayout.js'
import { Y } from './streetData.js'
import { SIGNAL } from './avenue/signalLayout.js'
import { streetBars } from './avenue/streetBars.js'
import {streetSignalBatch} from './avenue/streetSignalBatch.js'
import { streetLamp, streetPole } from './avenue/streetLamp.js'

import { pavingAnisotropy, surfaceTexture } from './geo/surfaceTexture.js'
import { distanceUnits, quality, subscribeQuality } from '../perf/settings.js'
import { pavingBlocks } from './geo/sidewalkMesh.js'
import { storefrontShade } from './geo/groundShade.js'

// ---------- 小工具 ----------
const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _sc = new THREE.Vector3()
const mat4 = (px, py, pz, ry, sx, sy, sz) => {
  _e.set(0, ry, 0)
  _q.setFromEuler(_e)
  _p.set(px, py, pz)
  _sc.set(sx, sy, sz)
  return new THREE.Matrix4().compose(_p, _q, _sc)
}

function makeInstanced(geo, mats, matrices, colors) {
  const n = matrices.length
  const im = new THREE.InstancedMesh(geo, null, n)
  for (let i = 0; i < n; i++) im.setMatrixAt(i, matrices[i])
  if (colors) {
    const c = new THREE.Color()
    for (let i = 0; i < n; i++) im.setColorAt(i, c.set(colors[i]))
    if (im.instanceColor) im.instanceColor.needsUpdate = true
  }
  im.instanceMatrix.needsUpdate = true
  im.matrixAutoUpdate = false
  im.frustumCulled = false // 实例全图散布，实例矩阵不进包围球
  im.raycast = () => {} // 静态家具不参与拾取，省 CPU
  im.updateMatrix()
  return filterByView(im)
}

function fillGeoColor(geo, hex) {
  const c = new THREE.Color(hex)
  const n = geo.attributes.position.count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return geo
}

// 手工合并（部分几何非索引化，统一 toNonIndexed 拼接）
function mergeParts(parts) {
  const list = parts.map((g) => (g.index ? g.toNonIndexed() : g))
  let total = 0
  for (const g of list) total += g.attributes.position.count
  const pos = new Float32Array(total * 3)
  const nrm = new Float32Array(total * 3)
  const col = new Float32Array(total * 3)
  let off = 0
  for (const g of list) {
    const n = g.attributes.position.count
    pos.set(g.attributes.position.array, off * 3)
    if (g.attributes.normal) nrm.set(g.attributes.normal.array, off * 3)
    if (g.attributes.color) col.set(g.attributes.color.array, off * 3)
    off += n
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return out
}


// ---------- 树几何 ----------
function trunkGeo() {
  const g = new THREE.CylinderGeometry(0.045, 0.07, 0.78, 5, 1, true)
  g.translate(0, 0.39, 0)
  return g
}


// ---------- 红绿灯几何（杆 + 机动车灯箱 + 行人灯箱 + 暗色透镜背板合并） ----------
function signalGeo() {
  const parts = []
  const {radius,height,width,depth,boxH,motor,walk,walkW,walkH,walkD}=SIGNAL
  const pole = streetPole(radius*.75, radius, height, 8)
  parts.push(fillGeoColor(pole, '#33383e'))
  // 机动车灯箱（横排，前脸朝 +z）：红在左（-x）
  const box = new THREE.BoxGeometry(width, boxH, depth)
  box.translate(0, motor, 0)
  parts.push(fillGeoColor(box, '#1b1e22'))
  // 行人灯箱（杆中部）
  const pbox = new THREE.BoxGeometry(walkW,walkH,walkD)
  pbox.translate(0, walk, 0)
  parts.push(fillGeoColor(pbox, '#1b1e22'))
  // 暗色透镜背板（不亮的灯位）：机动车 3 个位置 + 行人 2 个位置
  for (const lx of [-.103, 0, .103]) {
    const lens = new THREE.CircleGeometry(.036, 12)
    lens.translate(lx, motor, depth/2+.002)
    parts.push(fillGeoColor(lens, '#131518'))
  }
  for (const ly of [walk+.04, walk-.04]) {
    const lens = new THREE.CircleGeometry(.03, 12)
    lens.translate(0, ly, walkD/2+.002)
    parts.push(fillGeoColor(lens, '#131518'))
  }
  return mergeParts(parts)
}

// ---------- 主组件 ----------
export function Street() {
  const gl = useThree((s) => s.gl)
  const data = useMemo(() => {
    // === 1) 铺砖 + 路缘石（全图合并 mesh） ===
    const blocks = pavingBlocks()
    const pavingMat = new THREE.MeshStandardMaterial({
      map: surfaceTexture('stone'), roughness: 0.9,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    })
    const guideMat = pavingMat.clone()
    guideMat.map = surfaceTexture('tactile')
    const curbMat = new THREE.MeshStandardMaterial({
      map:surfaceTexture('stone'),color:'#f4f4f2',roughness:.92,side:THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    })

    // === 2) 行道树树干。StreetDepth 统一管理街道和深南大道的树冠。 ===
    const { lamps, trees } = streetFurniture()
    const trunkMats = trees.map(t=>mat4(t.x,Y.paving,t.z,t.ry,t.s,t.s,t.s))
    const trunkIM = makeInstanced(trunkGeo(), null, trunkMats)
    trunkIM.castShadow = true; trunkIM.receiveShadow = true
    trunkIM.material = new THREE.MeshStandardMaterial({ color: '#4c3b28', roughness: 0.92 })

    // === 3) 路灯（结构 1 + 发光片 1） ===
    const lampMats = []
    for (const l of lamps) lampMats.push(mat4(l.x, Y.paving, l.z, l.ry, 1, 1, 1))
    const { pole, arm, head, glow } = streetLamp()
    const lampIM = makeInstanced(mergeParts([
      fillGeoColor(pole, '#3d434a'), fillGeoColor(arm, '#3d434a'), fillGeoColor(head, '#2c3138'),
    ]), null, lampMats)
    lampIM.receiveShadow = true
    lampIM.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.35 })
    const glowIM = makeInstanced(glow, null, lampMats)
    glowIM.material = new THREE.MeshBasicMaterial({
      color: '#ffd9a0', toneMapped: false, transparent: true, opacity: 0.14,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })

    // === 4) 斑马线 + 停止线（一个 InstancedMesh，单位盒缩放） ===
    const zebraMats = []
    streetBars((x,y,z,yaw,w,h,d)=>zebraMats.push(mat4(x,y,z,yaw,w,h,d)))
    const zebraIM = makeInstanced(new THREE.BoxGeometry(1, 1, 1), null, zebraMats)
    zebraIM.material = new THREE.MeshBasicMaterial({
      color:'#dcded4',toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-3,
    })

    // === 5) 红绿灯（结构 instanced + 发光透镜 instanced） ===
    const signals=streetSignalBatch(signalGeo(),Y.paving)

    return { blocks, pavingMat:[pavingMat,guideMat], curbMat, trunkIM, lampIM, glowIM, zebraIM, ...signals,
      shade:storefrontShade() }
  }, [])

  // 斜视角地砖各向异性过滤随画质档同步，避免移动时砖缝摩尔纹
  useLayoutEffect(() => {
    const sync = () => {
      const aniso = pavingAnisotropy(gl, quality.effects)
      for (const map of [...data.pavingMat.map((m) => m.map), data.curbMat.map]) {
        if (!map || map.anisotropy === aniso) continue
        map.anisotropy = aniso
        map.needsUpdate = true
      }
    }
    sync()
    return subscribeQuality(sync)
  }, [gl, data])

  // 夜里路灯亮起来：发光片不透明度随夜色增强（0.14 白天微光 → 0.95 深夜），
  // 灯罩头部路灯 IM 材质自发光同步（只读 facadeUniforms.uNight，无 setState、无分配）
  useFrame(({clock,camera}) => {
    data.updateStreetSignals(clock.elapsedTime,camera)
    const reach=distanceUnits[quality.distance]+15
    for(const b of data.blocks)if(b.group)b.group.visible=b.bounds.distanceToPoint(camera.position)<reach
    const n = facadeUniforms.uNight.value
    const gm = data.glowIM.material
    const target = 0.14 + n * 0.81
    if (Math.abs(gm.opacity - target) > 0.01) gm.opacity = target
    const lm = data.lampIM.material
    const ei = n * 0.9
    if (Math.abs((lm.emissiveIntensity || 0) - ei) > 0.02) {
      if (!lm.emissive) lm.emissive = new THREE.Color('#3a2f1a')
      lm.emissiveIntensity = ei
    }
  })

  return (
    <>
      {data.blocks.map(b=><group key={b.id} ref={g=>{b.group=g}}>
        <mesh geometry={b.paving} material={data.pavingMat} receiveShadow matrixAutoUpdate={false} />
        <mesh geometry={b.edge} material={data.curbMat} receiveShadow matrixAutoUpdate={false} />
      </group>)}
      <mesh geometry={data.shade} matrixAutoUpdate={false}>
        <meshBasicMaterial vertexColors transparent depthWrite={false} toneMapped={false}
          polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-4} />
      </mesh>
      {/* 行道树树干 */}
      <primitive object={data.trunkIM} />
      {/* 路灯：结构 + 发光灯片 */}
      <primitive object={data.lampIM} />
      <primitive object={data.glowIM} />
      {/* 斑马线 + 停止线 */}
      <primitive object={data.zebraIM} />
      {/* 红绿灯：结构 + 发光透镜 */}
      <primitive object={data.signalIM} />
      <primitive object={data.lensIM} />
    </>
  )
}

export default Street
