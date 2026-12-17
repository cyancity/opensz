// 日夜循环：太阳/月亮跟随玩家投影的平行光、半球光、雾色与夜间霓虹，并驱动 store 的 update(dt)。
// 从 SzScene 拆出，SzScene 只负责总装。
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import CitySky from './avenue/CitySky'
import { facadeUniforms } from '../FutianScene'
import { useSz, getState, update, sz } from './store'
import { distanceUnits, quality } from '../perf/settings.js'
import { ART } from '../art/preset.js'
import { shadowMapResolution, snapDirectionalShadow } from './shadowSnap.js'


// ================= 日夜循环 =================
// 关键帧：分钟 → 平行光颜色/强度、半球光、雾色；夜间平行光即月光（dim 蓝）
const C = (h) => new THREE.Color(h)
// 2026-12-15 亮度修正（实测 08:11 画面近黑）：白天半球光/日光全面上调，
// 地面反射色提亮（阴影不再死黑），夜里也更亮一档（路灯/招牌自发光承担夜景层次）
const BASE_KEYS = [
  { m: 0,    sun: C('#8aaade'), si: 0.3,  hc: C('#33507e'), hg: C('#232c40'), hi: 0.62, fog: C('#0a1224'), neon: 1 },
  { m: 360,  sun: C('#ffd9a8'), si: 1.5,  hc: C('#a3bce8'), hg: C('#5c6880'), hi: 0.95, fog: C('#a8b2cd'), neon: 0.25 },
  { m: 480,  sun: C('#fff2d8'), si: 2.9,  hc: C('#c8ddff'), hg: C('#7a8698'), hi: 1.25, fog: C('#c3d4ea'), neon: 0 },
  { m: 720,  sun: C('#fff6e8'), si: 3.4,  hc: C('#d6e9ff'), hg: C('#7a8698'), hi: 1.3,  fog: C('#cadcf2'), neon: 0 },
  { m: 1020, sun: C('#ffc27a'), si: 2.5,  hc: C('#e8cba8'), hg: C('#6c6a7e'), hi: 1.1,  fog: C('#c9a488'), neon: 0.12 },
  { m: 1140, sun: C('#ff7a3a'), si: 1.0,  hc: C('#8a7aae'), hg: C('#4c4460'), hi: 0.8,  fog: C('#6e5570'), neon: 0.7 },
  { m: 1200, sun: C('#8aaade'), si: 0.3,  hc: C('#33507e'), hg: C('#232c40'), hi: 0.62, fog: C('#0a1224'), neon: 1 },
]
const KEYS=ART?.keys||BASE_KEYS
const cA = new THREE.Color()
const _dir = new THREE.Vector3()
const _shadowCenter = new THREE.Vector3()
const _shadowOffset = new THREE.Vector3()

function lerpKey(minute0, field) {
  // KEYS[6](20:00) 与 KEYS[0](0:00) 同为深夜值，1200 之后钳制即恒夜，无需环绕插值
  const minute = Math.min(minute0, KEYS[KEYS.length - 1].m)
  let i = 0
  while (i < KEYS.length - 2 && minute >= KEYS[i + 1].m) i++
  const a = KEYS[i], b = KEYS[i + 1]
  const t = (minute - a.m) / (b.m - a.m)
  if (field === 'sun' || field === 'hc' || field === 'hg' || field === 'fog') {
    return cA.copy(a[field]).lerp(b[field], t)
  }
  return a[field] + (b[field] - a[field]) * t
}

// 太阳（夜间月亮）：绕一周连续圆轨道，避免日出日落方向跳变
function sunDir(minute, out) {
  const ang = (minute / 1440) * Math.PI * 2 - Math.PI / 2 // 6 点日出，18 点日落
  out.set(Math.cos(ang), Math.sin(ang), 0.28).normalize()
  return out
}

const NEON_SPOTS = [
  [-91, 80, -70, '#4f9dff', 1],     // 平安金融中心上空 蓝
  [-120, 24, -70, '#ff4fd8', .875], // 购物公园上空 品红：抬高并减弱，地面不再出一块刺眼的粉色光斑
  [0, 16, -30, '#3affd2', 1],       // 会展中心上空 青
]

export default function DayNight() {
  const minute = useSz().minute // 响应式：Sky sunPosition / 灯色灯强随分钟插值（每分钟最多两次重渲染）
  const state = useThree((s) => s) // 稳定对象
  const lightRef = useRef()
  const targetRef = useRef()
  const hemiRef = useRef()
  const neonRefs = useRef([])
  const tickRef = useRef(0)
  const accRef = useRef(0)
  const lastPos = useRef([1e9, 1e9])

  // 一次性挂好 scene.fog / scene.background（逐帧只变色，不换对象，避免材质重编译）
  // + 曝光提亮（实测默认 ACES 曝光下白天偏暗；sz 页面独立加载，不影响其他地图）
  useLayoutEffect(() => {
    const scene = state.scene
    if (!scene.fog) scene.fog = new THREE.Fog('#c3d4ea', 80, 430)
    if (!scene.background) scene.background = new THREE.Color('#c3d4ea')
    if (state.gl.toneMappingExposure < 1.25) state.gl.toneMappingExposure = 1.25
  }, [state])

  // 灯光 target 必须是场景中的 Object3D 才生效
  useLayoutEffect(() => {
    if (lightRef.current && targetRef.current) lightRef.current.target = targetRef.current
  }, [])

  const initialShadowSize = useMemo(() => {
    const size = shadowMapResolution(quality.shadows)
    return [size, size]
  }, [])

  const sky = useMemo(() => {
    const dir = new THREE.Vector3()
    sunDir(minute, dir)
    return {
      sunPosition: [dir.x * 100, dir.y * 100, dir.z * 100],
      horizon: lerpKey(minute,'fog').clone(),
      dir,
      sunColor: lerpKey(minute, 'sun').clone(),
      sunI: lerpKey(minute, 'si'),
      hi: lerpKey(minute, 'hi'),
      neon: lerpKey(minute, 'neon'),
    }
  }, [minute])

  useFrame((_, dt) => {
    // 1) 体力等沿用单帧上限，昼夜按前台实际时长推进，低帧率也不延长一天。
    update(Math.min(dt, 0.1), dt)

    // 2) 光照降频：游戏时间走得慢，灯色/雾/霓虹每 1 秒采样一次；
    //    阴影贴图每 3 帧重绘一次（gl.shadowMap.autoUpdate=false），太阳跟人走时才挪光源
    const l = lightRef.current
    if (!l) return
    const sm = state.gl.shadowMap
    if (sm.autoUpdate) sm.autoUpdate = false
    const targetShadowSize = shadowMapResolution(quality.shadows)
    if (l.shadow.mapSize.x !== targetShadowSize || l.shadow.mapSize.y !== targetShadowSize) {
      l.shadow.mapSize.set(targetShadowSize, targetShadowSize)
      if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null }
      if (l.shadow.mapPass) { l.shadow.mapPass.dispose(); l.shadow.mapPass = null }
      sm.needsUpdate = true
    }
    const tk = (tickRef.current += 1)
    if (sm.enabled && tk % [1000,24,10,4][quality.shadows] === 0) sm.needsUpdate = true
    const eye=getState().panel==='scenic'?state.camera.position:null
    const px = eye?.x??sz.pos[0], pz = eye?.z??sz.pos[1]
    accRef.current += dt
    const moved = Math.hypot(px - lastPos.current[0], pz - lastPos.current[1]) > 4
    if (accRef.current < 1 && !moved && tk > 2) return
    if (moved || tk <= 2) { lastPos.current[0] = px; lastPos.current[1] = pz; sm.needsUpdate = true }
    const doColor = accRef.current >= 1 || tk <= 2
    if (doColor) accRef.current = 0
    const min = getState().minute
    const dir = sunDir(min, _dir)
    const lightY = Math.max(0.16, Math.abs(dir.y)) // 擦地平线时抬高，避免阴影拉满全城
    const nx = dir.x / (Math.hypot(dir.x, dir.z) || 1)
    const nz = dir.z / (Math.hypot(dir.x, dir.z) || 1)
    const hd = 55 * (1 - lightY * 0.55) // 高度越低影子越斜，水平偏移取小
    _shadowCenter.set(px, 0, pz)
    _shadowOffset.set(nx * hd, lightY * 72, nz * hd)
    if (targetRef.current) {
      const sc = l.shadow.camera
      snapDirectionalShadow(
        _shadowCenter,
        _shadowOffset,
        sc.right - sc.left,
        sc.top - sc.bottom,
        l.shadow.mapSize.x,
        l.shadow.mapSize.y,
        targetRef.current.position,
        l.position,
      )
      targetRef.current.updateMatrixWorld()
    } else {
      l.position.set(px + nx * hd, lightY * 72, pz + nz * hd)
    }
    l.updateMatrixWorld()

    if (!doColor) return
    // 渐变色（1 秒一次，分钟驱动）
    l.color.copy(lerpKey(min, 'sun'))
    l.intensity = lerpKey(min, 'si')
    if (hemiRef.current) {
      hemiRef.current.color.copy(lerpKey(min, 'hc'))
      hemiRef.current.groundColor.copy(lerpKey(min, 'hg'))
      hemiRef.current.intensity = lerpKey(min, 'hi')
    }
    const fogC = lerpKey(min, 'fog')
    const scene = state.scene
    if (scene.fog) {
      scene.fog.color.copy(fogC)
      // 夜间雾更近更闷
      const nf = lerpKey(min, 'neon')
      const reach=distanceUnits[quality.distance]
      const fog = ART?.fog
      if (Array.isArray(fog)) {
        scene.fog.near = reach*THREE.MathUtils.lerp(fog[0].near,fog[1].near,nf)
        scene.fog.far = reach*THREE.MathUtils.lerp(fog[0].far,fog[1].far,nf)
      } else {
        scene.fog.near = fog ? reach*fog.near : Math.min(80,reach*.26)*(1-nf*.32)
        scene.fog.far = fog ? reach*fog.far : reach*(1-nf*.43)
      }
    }
    if (scene.background) scene.background.copy(fogC)

    // 霓虹点光源夜间渐亮
    const ni = lerpKey(min, 'neon') * 160
    neonRefs.current.forEach((r, i) => { if (r) r.intensity = ni * NEON_SPOTS[i][4] })
    // 立面亮窗：白天 0、夜晚 1（建筑 shader 读 facadeUniforms.uNight）
    facadeUniforms.uNight.value = lerpKey(min, 'neon')
  })

  return (
    <>
      <CitySky sun={sky.dir} horizon={sky.horizon} night={sky.neon} />
      <hemisphereLight ref={hemiRef} intensity={sky.hi} />
      <ambientLight name="art-ambient"
        intensity={ART ? (Array.isArray(ART.ambient)?ART.ambient[0]:ART.ambient) : 1.02 - sky.neon*.56}
        color={(Array.isArray(ART?.ambientColor)?ART.ambientColor[0]:ART?.ambientColor)||'#f6f6ff'}/>
      <directionalLight
        ref={lightRef}
        castShadow
        color={sky.sunColor}
        intensity={sky.sunI}
        shadow-mapSize={initialShadowSize}
        shadow-radius={2}
        shadow-bias={-0.0004}
        shadow-normalBias={0.035}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={1}
        shadow-camera-far={240}
      />
      {/* 投影目标点（跟随玩家） */}
      <object3D ref={targetRef} />
      {/* 夜间市中心霓虹氛围：3 盏彩色点光，白天强度 0 */}
      {NEON_SPOTS.map(([x, y, z, col], i) => (
        <pointLight
          key={i}
          ref={(el) => { neonRefs.current[i] = el }}
          position={[x, y, z]}
          color={col}
          intensity={0}
          distance={95}
          decay={2}
        />
      ))}
    </>
  )
}
