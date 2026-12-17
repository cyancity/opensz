import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'
import { onPhoto, photo } from '../../photoMode.js'
import { Batch, plotMaterials } from './mesh.js'
import { SLOTS, CENTRE_X, PAD_SIZE, readSlot } from './plotData.js'
import { makePlatform, highlight, PAD_Y } from './platform.js'
import { makeModule, PARKING_Y } from './modules.js'
import { setPlotCamera as framePlot } from './plotCamera.js'

const inPhotoMode = () => photo.active

export function setPlotCamera(camera, size, orbit, options) {
  framePlot(camera, size, orbit, options, photo.active)
}

function Geometry({ object, ...props }) {
  // 共享的材质只由 Plot 释放。切换单个格子的样式时仅重建该格的几何体。
  useEffect(() => () => object.children.forEach(m => m.geometry.dispose()), [object])
  return <primitive object={object} {...props} dispose={null} />
}

function ParkedCar({ source, materials }) {
  const car = useMemo(() => {
    const copy = source.clone(true)
    const box = new T.Box3().setFromObject(copy)
    const size = box.getSize(new T.Vector3())
    const center = box.getCenter(new T.Vector3())
    copy.position.x -= center.x
    copy.position.z -= center.z
    copy.position.y += PARKING_Y + .004 - box.min.y
    const b = new Batch(materials)
    b.shadow(0, PARKING_Y + .003, 0, size.x * 1.89, size.z * 1.32)
    for (const s of [-1, 1]) {
      const z = s * size.z * .304
      if (size.x < 1) b.shadow(0, PARKING_Y + .004, z, .45, .73)
      else for (const t of [-1, 1]) b.shadow(t * size.x * .414, PARKING_Y + .004, z, .66, .82)
    }
    return { copy, shadow: b.end() }
  }, [source, materials])
  return <>
    <Geometry object={car.shadow} />
    {/* 与展厅共用 GLB 的顶点、材质和贴图，避免把原车从转台移走。 */}
    <primitive object={car.copy} dispose={null} />
  </>
}

function Slot({ materials, location, entry, carObject }) {
  const { type, style, rotation = 0 } = readSlot(entry) || {}
  const part = useMemo(() => makeModule(materials, type, style, location.id), [materials, type, style, location])
  const group = useRef()
  const turn = rotation * Math.PI / 2
  const initialAngle = useRef(turn)
  useFrame((_, dt) => {
    const node = group.current
    if (!node || node.rotation.y === turn) return
    const delta = turn - node.rotation.y
    const arc = Math.atan2(Math.sin(delta), Math.cos(delta))
    node.rotation.y = Math.abs(arc) < .002 ? turn : node.rotation.y + arc * (1 - Math.exp(-18 * dt))
  })
  return (
    <group ref={group} position={[location.x, PAD_Y, location.z]} rotation-y={initialAngle.current}>
      <Geometry object={part} />
      {type === 'parking' && carObject && <ParkedCar source={carObject} materials={materials} />}
    </group>
  )
}

const elevation = { home: 3.56, villa: 6.58, studio: 3.82, parking: 2.54, garden: 2.82 }

// 展厅外层 div 会捕获指针并负责拖动镜头。只对按下、抬起在同位置的手势执行一次拾取。
// 使用平台及建筑的简单包围盒，不让高精度展车、玻璃、灯效进入鼠标射线检测。
function Picker({ layout, selected, onSelect, materials }) {
  const { camera, gl } = useThree()
  const takingPhoto = useSyncExternalStore(onPhoto, inPhotoMode)
  // 驾驶席用的厘米级近裁面会让远处的窗格与灯带闪烁。只在编辑器内提高深度精度。
  useLayoutEffect(() => {
    const near = camera.near
    camera.near = Math.max(.36, near)
    camera.updateProjectionMatrix()
    return () => { camera.near = near; camera.updateProjectionMatrix() }
  }, [camera])
  const props = useRef({})
  props.current = { layout, onSelect }
  const [hover, setHover] = useState(null)
  const outline = useMemo(() => highlight(materials, 0xffc675), [materials])
  const hoverOutline = useMemo(() => highlight(materials, 0x9de2dc), [materials])
  const pick = SLOTS.find(s => s.id === selected)
  const over = SLOTS.find(s => s.id === hover && selected !== hover)
  useEffect(() => {
    if (takingPhoto) { setHover(null); return }
    const canvas = gl.domElement
    const mouse = new T.Vector2(), ray = new T.Raycaster()
    const box = new T.Box3(), point = new T.Vector3()
    const cursor = canvas.style.cursor
    let start = null, hovered = null
    function hit(e) {
      const rect = canvas.getBoundingClientRect()
      mouse.set(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height)
      ray.setFromCamera(mouse, camera)
      let dist = Infinity, id = null
      for (const s of SLOTS) {
        const height = elevation[props.current.layout?.[s.id]?.type] || 0
        for (let i = 0; i < (height ? 2 : 1); i++) {
          const r = i ? 3.07 : PAD_SIZE / 2
          box.min.set(s.x - r, 0, s.z - r)
          box.max.set(s.x + r, PAD_Y + (i ? height : 0), s.z + r)
          if (ray.ray.intersectBox(box, point)) {
            const d = point.distanceToSquared(camera.position)
            if (d < dist) { dist = d; id = s.id }
          }
        }
      }
      return id
    }
    function indicate(id) {
      if (id === hovered) return
      hovered = id
      setHover(id)
      canvas.style.cursor = id ? 'pointer' : cursor
    }
    function down(e) {
      if (e.button === 0 && e.isPrimary) start = { x: e.clientX, y: e.clientY, pointer: e.pointerId }
    }
    function move(e) {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) start = null
      if (!e.buttons && e.target === canvas && e.pointerType === 'mouse') indicate(hit(e))
    }
    function cancel() { start = null; indicate(null) }
    function up(e) {
      if (start && start.pointer === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 5) {
        const id = hit(e)
        if (id) props.current.onSelect?.(id)
      }
      cancel()
    }
    function leave() { indicate(null) }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointerleave', leave)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    return () => {
      canvas.style.cursor = cursor
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointerleave', leave)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
    }
  }, [gl, camera, takingPhoto])
  return <>
    <Geometry object={outline} visible={!takingPhoto && !!pick} position={[pick?.x || 0, PAD_Y, pick?.z || 0]} />
    <Geometry object={hoverOutline} visible={!takingPhoto && !!over} position={[over?.x || 0, PAD_Y, over?.z || 0]} />
  </>
}

export default function Plot({ layout, selected, onSelect, carObject, active }) {
  const kit = useMemo(plotMaterials, [])
  const base = useMemo(() => makePlatform(kit.materials), [kit])
  useEffect(() => () => kit.dispose(), [kit])
  return <>
    <Geometry object={base} position={[CENTRE_X, 0, 0]} />
    {SLOTS.map(s => <Slot key={s.id} location={s} entry={layout?.[s.id]} materials={kit.materials} carObject={carObject} />)}
    {active && <Picker layout={layout} selected={selected} onSelect={onSelect} materials={kit.materials} />}
  </>
}
