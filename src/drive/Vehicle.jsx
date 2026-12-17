// 车辆组件：建模/车轮检测/物理步进/视觉回写/声浪接入。
// 契约见 CONTRACT.md：<Vehicle model kind state obstacles onExit />
import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { advanceVehicleFrame } from './physics.js'
import {bindCar,poseCar} from './suspension.js'
import { bodyWear } from './bodyDamage.js'
import { drive } from './store.js'
import { buildMoto } from './motoModel.js'
import { engineSoundFor } from '../audio/engine/sharedCtx.js'

// 模块级临时对象（useFrame/构建辅助复用，零分配铁律）
const tmpV1 = new THREE.Vector3()
const tmpV2 = new THREE.Vector3()
const tmpQ = new THREE.Quaternion()
const tmpBox = new THREE.Box3()
const AXIS_Y = new THREE.Vector3(0, 1, 0)

// ---------- 汽车车轮启发式检测 ----------
// 先查 userData.wheels（城市系列）；否则找圆柱 mesh：半径 0.25-0.45、轴沿 x、
// |x|>0.4、|z|>0.9，按圆心聚类。返回 [{x,y,z,r,objs:[...]}]（车体局部系）。
function detectWheelClusters(root) {
  const uw = root.userData.wheels
  if (Array.isArray(uw) && uw.length >= 3) {
    const out = []
    for (const w of uw) {
      tmpBox.setFromObject(w)
      tmpBox.getCenter(tmpV1)
      tmpBox.getSize(tmpV2)
      const r = Math.max(tmpV2.y, tmpV2.z) / 2
      out.push({ x: tmpV1.x, y: tmpV1.y, z: tmpV1.z, r: r > 0.1 ? r : 0.33, objs: [w] })
    }
    return out
  }

  const cands = []
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.geometry.type !== 'CylinderGeometry') return
    const p = o.geometry.parameters
    if (!p) return
    const radius = Math.max(p.radiusTop, p.radiusBottom)
    if (radius < 0.25 || radius > 0.45) return
    if (Math.abs(p.radiusTop - p.radiusBottom) > 0.05) return
    o.getWorldPosition(tmpV1)
    if (Math.abs(tmpV1.x) < 0.4 || Math.abs(tmpV1.z) < 0.9) return
    if (tmpV1.y < radius * 0.4 || tmpV1.y > radius * 1.8) return
    // 圆柱轴必须沿 x：要么 mesh 旋转了（rotation.z=±PI/2），
    // 要么 rotateZ 烘进几何（mesh 朝正、高度/直径比小——宽扁圆柱，防排气筒误判）
    o.getWorldQuaternion(tmpQ)
    tmpV2.copy(AXIS_Y).applyQuaternion(tmpQ)
    if (Math.abs(tmpV2.x) < 0.75) {
      const h = p.height || 1
      if (!(Math.abs(tmpV2.y) > 0.85 && h / (radius * 2) < 0.6)) return
    }
    cands.push({ mesh: o, x: tmpV1.x, y: tmpV1.y, z: tmpV1.z, r: radius })
  })
  if (!cands.length) return []

  // 按圆心聚类（轮胎/轮毂/刹车盘同圆心）
  const clusters = []
  for (const c of cands) {
    let hit = null
    for (const cl of clusters) {
      const dx = c.x - cl.x, dy = c.y - cl.y, dz = c.z - cl.z
      if (dx * dx + dy * dy + dz * dz < 0.12 * 0.12) { hit = cl; break }
    }
    if (hit) {
      hit.objs.push(c.mesh)
      if (c.r > hit.r) hit.r = c.r
    } else {
      clusters.push({ x: c.x, y: c.y, z: c.z, r: c.r, objs: [c.mesh] })
    }
  }
  // 多于 4 组时取半径最大的 4 组（轮胎最大）
  if (clusters.length > 4) {
    clusters.sort((a, b) => b.r - a.r)
    clusters.length = 4
  }
  // 第二轮：把每个 cluster 圆心附近的所有 mesh（轮毂可能因轴向不符被第一轮漏掉）
  // 都收进 objs，保证整个轮组一起滚动
  for (const cl of clusters) {
    root.traverse((o) => {
      if (!o.isMesh || cl.objs.includes(o)) return
      o.getWorldPosition(tmpV1)
      const dx = tmpV1.x - cl.x, dy = tmpV1.y - cl.y, dz = tmpV1.z - cl.z
      if (dx * dx + dy * dy + dz * dz < 0.09 * 0.09) cl.objs.push(o)
    })
  }
  return clusters
}

// 把车轮对象原地包进 pivot Group（世界位置不变），pivot 用于滚动/转向
function pivotize(parent, cx, cy, cz, objs) {
  const pivot = new THREE.Group()
  pivot.rotation.order = 'YXZ'
  pivot.position.set(cx, cy, cz)
  parent.add(pivot)
  parent.updateMatrixWorld(true)
  for (const o of objs) pivot.attach(o)
  return pivot
}

// 检测不到车轮时补 4 个黑色圆柱轮胎
function buildFallbackWheels(parent) {
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161616, metalness: 0, roughness: 0.9 })
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x777d84, metalness: 0.85, roughness: 0.3 })
  const out = []
  for (const x of [-0.82, 0.82]) {
    for (const z of [-1.35, 1.35]) {
      const pivot = new THREE.Group()
      pivot.rotation.order = 'YXZ'
      pivot.position.set(x, 0.33, z)
      parent.add(pivot)
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14), tireMat)
      tire.rotation.z = Math.PI / 2
      pivot.add(tire)
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.25, 12), rimMat)
      rim.rotation.z = Math.PI / 2
      pivot.add(rim)
      out.push({ pivot, x, y: 0.33, z, r: 0.33 })
    }
  }
  return out
}

function disposeObject(root) {
  const geos = new Set()
  const mats = new Set()
  root.traverse((o) => {
    if (o.geometry) geos.add(o.geometry)
    if (o.material) {
      if (Array.isArray(o.material)) for (const m of o.material) mats.add(m)
      else mats.add(o.material)
    }
  })
  for (const g of geos) g.dispose()
  for (const m of mats) m.dispose()
}

export default function Vehicle({ model, kind, state, obstacles, onStep, onExit, worldScale = 1 }) {
  // 建模 + 校正 + 车轮检测（构建期一次性，允许分配）
  const group = useMemo(() => {
    const outer = new THREE.Group()
    outer.rotation.order = 'YXZ'
    // 车轮聚类、轴心和座舱测量统一以米进行，最后才缩放场景根节点。

    if (kind === 'moto') {
      const moto = buildMoto(THREE)
      outer.add(moto)
      const ud = moto.userData
      outer.updateMatrixWorld(true)
      state.cockpitHeight = ud.cockpit.y
      state.cockpit = ud.cockpit
      state.wheels = [
        { obj: ud.frontWheel, x: 0, z: 0.7, r: ud.wheelRadius, front: true },
        { obj: ud.rearWheel, x: 0, z: -0.7, r: ud.wheelRadius, front: false },
      ]
      state.rearWheelWorld = [{ lx: 0, lz: -0.7 }]
      state.motoParts = ud
    } else {
      const inner = model.build(THREE)
      outer.add(inner)
      if (inner.userData.wheels?.length === 4) outer.userData.wheels = inner.userData.wheels
      // box 校正：贴地 + 长度归一化到 4.4m（参考 CarFleet 逻辑，内联实现）
      inner.updateMatrixWorld(true)
      tmpBox.setFromObject(inner)
      const len = tmpBox.max.z - tmpBox.min.z
      if (len < 3 || len > 6) {
        const s = 4.4 / len
        inner.scale.setScalar(s)
        inner.updateMatrixWorld(true)
      }
      tmpBox.setFromObject(inner)
      if (Math.abs(tmpBox.min.y) > 0.02) inner.position.y -= tmpBox.min.y
      outer.updateMatrixWorld(true)

      // 车轮检测 + pivot 包裹
      let clusters = detectWheelClusters(outer)
      let wheels
      if (clusters.length === 4) {
        wheels = clusters.map((cl) => ({
          pivot: pivotize(outer, cl.x, cl.y, cl.z, cl.objs),
          x: cl.x, z: cl.z, r: cl.r,
        }))
      } else {
        wheels = buildFallbackWheels(outer)
      }
      state.wheels = wheels.map((w) => ({
        obj: w.pivot, x: w.x, z: w.z, r: w.r, front: w.z > 0,
      }))
      bindCar(state)
      state.rearWheelWorld = state.wheels.filter((w) => !w.front).map((w) => ({ lx: w.x, lz: w.z }))
    }

    outer.scale.setScalar(worldScale)
    state.group = outer
    return outer
  }, [model, kind, state, worldScale])

  // 卸载 dispose 全部几何与材质
  useEffect(() => () => {state._snd?.stop();state._sndOn=false;disposeObject(group)}, [group,state])

  const partsRef = useRef(null)
  partsRef.current = state.motoParts || null

  useFrame((fstate, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    state.driving = drive.vehicle === state && !state.paused
    // Heavy hits stop integration briefly. Rendering and the camera keep running.
    advanceVehicleFrame(state,rawDt,obstacles,onStep,fstate.clock.elapsedTime*1000)
    bodyWear(group,state)

    // ---- 写回位置与姿态 ----
    const t = fstate.clock.elapsedTime
    let bounce = 0
    if (state.driving) {
      bounce = Math.sin(t * 31) * state.impact * 0.014
      if(state.limp)bounce+=Math.sin(t*54)*Math.sin(t*11)*.009
    }
    if (worldScale === 1) {
      group.position.set(state.x, state.y + bounce, state.z)
    } else {
      // sz 场景边界换算：物理保持米制，视觉写入 u 空间（1u = 5m）
      group.position.set(state.x * worldScale, state.y * worldScale + (state.groundY || 0) + bounce*worldScale, state.z * worldScale)
    }

    if (kind === 'moto') {
      // 车头 +z 对齐 +z 时 yaw=0：rotation.y = yaw。
      // pitch 抬头为正 → rotation.x 取负；lean 左正右负 → rotation.z 取负（右压弯视觉）
      group.rotation.x = -state.pitch
      group.rotation.y = state.yaw
      group.rotation.z = -state.lean
      const parts = partsRef.current
      if (parts) {
        parts.steerGroup.rotation.y = state.wheelAngle
        parts.frontWheel.rotation.x = state.wheels[0]?.spin ?? state.wheelSpin
        parts.rearWheel.rotation.x = state.wheels[1]?.spin ?? state.rearWheelSpin
      }
    } else {
      poseCar(state,bounce,worldScale)
    }

    // ---- 声浪：只在当前驾驶车辆上点火，下车熄火；全程 try/catch，音频失败不炸帧循环 ----
    try {
      if (state.driving && state.condition>0) {
        if (!state._snd) {
          state._snd = engineSoundFor('sz-' + state.id, state.spec.sound)
        }
        if(!state._sndOn)state._snd?.start()
        const snd = state._snd
        if (snd) {
          const audio=state._audio || (state._audio={})
          audio.rpm=state.engineRpm
          audio.throttle=state.throttle
          audio.speed=Math.abs(state.speed)*3.6
          audio.gear=state.gear
          audio.launchReady=state.launchReady
          audio.launchPhase=state.launchPhase
          audio.launchHold=state.launchHold
          audio.launchDrive=state.launchDrive
          audio.shiftLeft=state.shiftLeft
          audio.coldStart=state.coldStart
          audio.limp=state.limp
          audio.dt=dt
          snd.update(audio)
          snd.setPosition(state.x, state.y + 1, state.z) // 米制 panner 空间
        }
        state._sndOn = !!snd
      } else if (state._sndOn) {
        state._sndOn = false
        state._snd?.stop()
      }
    } catch { /* 静默 */ }
  })

  return <primitive object={group} />
}
