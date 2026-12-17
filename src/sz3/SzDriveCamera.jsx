// 步行时让权给 Player。汽车与摩托分支独立，汽车不走摩托的速度特效。
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import {p0Sample} from './qualityProbe/samples.js'
import { useFrame } from '@react-three/fiber'
import { blockedByTraffic } from './avenue/mobileCollision.js'
import { followSweep } from './motoring/followObstacles.js'
import { createBoom, frameMoto } from './motoring/followClearance.js'
import { drive, emitDrive } from '../drive/store.js'
import { createDriverView, maskShell, placeDriver, selectDriverView, turnDriver, seatFov, settlePitch, phoneLens } from './motoring/driverView.js'
import { createCockpit } from './motoring/cockpit.js'
import { driverLook } from './motoring/driverLook.js'
import { wasPressed } from '../drive/input.js'
import { motion } from './contact.js'
import {responsiveFov} from './touch/fov.js'
import { BASE_FOV, M2U, createDriveFocus, stepDriveFocus } from './driveFocus.js'

// ---- 模块级临时变量 ----
const _target = new THREE.Vector3()
const _look = new THREE.Vector3()
const _up = new THREE.Vector3()
const _fwd = new THREE.Vector3()
const _euler = new THREE.Euler(0, 0, 0, 'YXZ')
const _smoothPos = new THREE.Vector3()

function publishPulse(value) {
  drive.speedPulse = motion.speedPulse = value
}

function publishView(view) {
  if (drive.carView === view) return
  drive.carView = view
  emitDrive()
}

function setFov(camera, fov) {
  if (phoneLens.active) fov = Math.min(100, fov * phoneLens.zoom)
  if (camera.fov === fov) return
  camera.fov = fov
  camera.updateProjectionMatrix()
}

export default function SzDriveCamera() {
  const state = useMemo(() => ({
    focus: createDriveFocus(), moto:createBoom(), vehicle: null, smoothInit: false,
    view: createDriverView(), cockpit: createCockpit(),
    media: typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null,
  }), [])

  useEffect(() => {
    publishPulse(0)
    return () => {
      maskShell(state.view, null)
      driverLook.reset()
      state.cockpit.dispose()
      publishView('near')
      publishPulse(0)
    }
  }, [state])

  useFrame(({ camera, clock }, dt) => {
    const v = drive.mode === 'drive' && drive.vehicle
    // 即使步行也消费按键边沿，避免重新上车误切换。
    const cycle = wasPressed('KeyC'), toggle = wasPressed('KeyV')
    if ((state.view.vehicle && state.view.vehicle !== v) || v?.paused || drive.photoActive) driverLook.reset()
    const view = selectDriverView(state.view, v, cycle, toggle, drive.photoActive)
    publishView(view)
    if (view !== 'seat') state.cockpit.root.visible = false
    if (toggle && v && v.kind === 'moto' && !v.paused) drive.motoFirstPerson = !drive.motoFirstPerson

    if (!v) {
      if (state.vehicle) {
        state.vehicle = state.focus.vehicle = null
        publishPulse(0)
        camera.up.set(0, 1, 0)
        setFov(camera, BASE_FOV)
      }
      return
    }
    const fresh = state.vehicle !== v
    state.vehicle = v
    const reduced = !!state.media?.matches
    if (v.kind === 'car') {
      const look = phoneLens.active ? phoneLens : driverLook.step(dt, reduced)
      if (import.meta.env?.DEV) p0Sample?.camera(v, view)
      if (view === 'seat') {
        publishPulse(0)
        setFov(camera, seatFov(state.focus, v, dt, reduced, camera.aspect))
        placeDriver(camera, v)
        state.cockpit.update(camera, v, dt)
        // 车内饰固定在车上。只有眼睛转动，仪表不会跟着头部挡住侧窗。
        turnDriver(camera, look)
        settlePitch(camera, view, dt)
        return
      }
      const f = stepDriveFocus(state.focus, v, dt, view === 'far', reduced, blockedByTraffic, followSweep, look)
      publishPulse(f.speedPulse)
      camera.up.set(0, 1, 0)
      camera.position.set(f.x, Math.max(0.1, f.y), f.z)
      camera.lookAt(_look.set(f.lookX, f.lookY, f.lookZ))
      settlePitch(camera, drive.photoActive ? 'carPhoto' : view, dt)
      setFov(camera,responsiveFov(f.fov,camera.aspect))
      return
    }

    // 摩托沿用原有第一/第三人称取景及速度效果。
    if (fresh) {
      state.focus.vehicle = null
      state.smoothInit = false
      publishPulse(0)
      setFov(camera, BASE_FOV)
    }
    const d = Math.min(dt, 0.05)
    const t = clock.elapsedTime
    const vx = v.x * M2U
    const vy = (v.y || 0) * M2U + (v.groundY || 0)
    const vz = v.z * M2U
    const sy = Math.sin(v.yaw)
    const cy = Math.cos(v.yaw)
    const speed = Math.abs(v.speed)
    const impact = v.impact || 0
    const k = 1 - Math.exp(-6 * d)
    let shakeMul = 1
    const lean = v.lean || 0
    const pitchSum = v.pitch || 0
    if (drive.motoFirstPerson !== false) {
      // ---- 摩托第一人称（默认）：座舱高度，随 yaw + wheelie/pitch + lean ----
      shakeMul = 1.6
      const ch = (v.cockpitHeight || 1.15) * M2U
      camera.position.set(vx + sy * 0.02, vy + ch, vz + cy * 0.02)
      // 与 DriveCamera 完全相同的欧拉值：x=wheelie+pitch，y=yaw，z=lean
      _euler.set(pitchSum, v.yaw + Math.PI, lean, 'YXZ')
      camera.quaternion.setFromEuler(_euler)
      state.smoothInit = false // 退出第一人称时追尾重新 snap
    } else {
      // ---- 摩托第三人称：追尾 1.0u/0.45u，up 绕前向轴滚 lean*0.5（Rodrigues）----
      _target.set(vx - sy * 1.0, vy + 0.45, vz - cy * 1.0)
      const snap=!state.smoothInit
      if (snap) { _smoothPos.copy(_target); state.smoothInit = true }
      _smoothPos.x += (_target.x - _smoothPos.x) * k
      _smoothPos.y += (_target.y - _smoothPos.y) * k
      _smoothPos.z += (_target.z - _smoothPos.z) * k
      _look.set(vx + sy * 1.2, vy + 0.2, vz + cy * 1.2)
      // u' = u cosθ + (f×u) sinθ + f(f·u)(1-cosθ)；f 水平、u=(0,1,0) 故 f·u=0
      _fwd.set(sy, 0, cy)
      if (lean !== 0) {
        const half = lean * 0.5
        const c = Math.cos(half)
        const s = Math.sin(half)
        _up.set(-_fwd.z * s, c, _fwd.x * s)
      } else {
        _up.set(0, 1, 0)
      }
      camera.up.copy(_up)
      camera.position.copy(_smoothPos)
      frameMoto(state.moto,followSweep,camera.position,_look,vx,vy,vz,d,snap)
      camera.lookAt(_look)
    }

    if (phoneLens.active) turnDriver(camera, phoneLens)
    const quiet = reduced || v.paused
    const targetFov = responsiveFov(BASE_FOV + Math.min(14, speed * 0.35),camera.aspect)
    const next = camera.fov + (targetFov - camera.fov) * Math.min(1, d * 4)
    setFov(camera, quiet ? responsiveFov(BASE_FOV,camera.aspect) : Math.abs(next - targetFov) < 0.02 ? targetFov : next)

    if (!quiet && impact>.05)camera.position.y+=Math.min(1,impact)*.011*shakeMul
    if (camera.position.y < 0.1) camera.position.y = 0.1
    settlePitch(camera, drive.motoFirstPerson !== false ? 'motoSeat' : 'motoFollow', dt)
  })

  return <primitive object={state.cockpit.root} dispose={null} />
}
