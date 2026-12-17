import {DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry} from 'three'
import {dashboardGeometry, hoodGeometry, wheelGeometry, binnacleGeometry} from './cockpitBody.js'
import {createDials} from './cockpitDials.js'
import {cockpitAngle, stepCockpitAngle} from './cockpitSteer.js'

const foreground = {fog:false, toneMapped:false, side:DoubleSide}
const depth = .11

function build(root, canvas, id, compact) {
  const shell = new Group(), steering = new Group(), cluster = new Group()
  root.add(shell, steering, cluster)
  const trim = new MeshBasicMaterial({...foreground, vertexColors:true})
  function add(parent, name, geometry, material = trim) {
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.userData.artSkip = true
    parent.add(mesh)
    return mesh
  }
  add(shell, 'dash', dashboardGeometry(id,compact))
  const hood = add(shell, 'bonnet', hoodGeometry(id,compact), trim.clone())
  const wheel = add(steering, 'steering', wheelGeometry(id,compact))
  add(cluster, 'centre', binnacleGeometry(id,compact))
  const dials = createDials(canvas)
  if (dials) {
    const material = new MeshBasicMaterial({...foreground, map:dials.map})
    const screen = add(cluster, 'instruments', new PlaneGeometry(.444, .171), material)
    screen.position.z = .008
  }
  let paint
  function update(camera, v, dt, angle) {
    const tangent = Math.tan(camera.fov * Math.PI / 360)
    const width = Math.max(.32, tangent * camera.aspect)
    shell.scale.set(width, tangent, 1)
    // 方向盘独立等比缩放，竖屏挪出两侧触屏区域，横屏不拉成椭圆。
    const portrait = camera.aspect < .76
    const unit = tangent * Math.min(portrait ? .90 : 1, camera.aspect / .54)
    const radius = depth * unit
    const axis = portrait ? -.08 : -.31
    steering.position.set(axis * camera.aspect * tangent * depth, -(portrait ? .938 : .802) * tangent * depth, -depth)
    steering.scale.set(radius, radius, 1)
    // 窄屏左右拇指占据下方，仪表移到方向盘后上方独立嵌进仪表台。
    // 使用同一块显示器，不额外绘制贴在屏幕上的速度 HUD。
    const d = portrait ? .154 : depth
    const dialScale = d * (portrait ? Math.min(.74 * tangent, unit) : unit)
    cluster.position.set(axis * camera.aspect * tangent * (d-.008), portrait ? -.429 * tangent * d : steering.position.y + .055 * radius, -d)
    cluster.scale.set(dialScale, dialScale, 1)
    wheel.rotation.z = angle
    const color = v.model?.color || '#8998a3'
    if (paint !== color) {
      paint = color
      hood.material.color.set(paint)
    }
    dials?.update(v, dt, portrait)
  }
  function dispose() {
    const materials = new Set()
    root.traverse(obj => {
      if (!obj.isMesh) return
      materials.add(obj.material)
      obj.geometry.dispose()
    })
    for (const material of materials) material.dispose()
    dials?.map.dispose()
    root.clear()
  }
  return {id,compact,update,dispose}
}

// 仅在首次切入驾驶席时创建几何与纹理；直接复用场景的深度和渲染通道。
// 正向基准放在驾驶员眼睛上，观察偏角随后单独应用于相机。
export function createCockpit(makeCanvas = () => globalThis.document?.createElement('canvas')) {
  const root = new Group()
  root.name = 'driver-cabin'
  root.visible = false
  let cabin, angle
  function update(camera, v, dt) {
    const id=v.spec?.id, compact=camera.aspect < .76
    // 入座、换车立即对齐前轮。仅横竖屏切换时，沿用重建前的实际回盘位置。
    const target = cockpitAngle(id,v.wheelAngle)
    angle = root.visible && cabin?.id===id ? stepCockpitAngle(angle,target,dt) : target
    if(!cabin||cabin.id!==id||cabin.compact!==compact){
      cabin?.dispose()
      cabin=build(root,makeCanvas(),id,compact)
    }
    root.position.copy(camera.position)
    root.quaternion.copy(camera.quaternion)
    root.visible = true
    cabin.update(camera, v, dt, angle)
  }
  function dispose() {
    root.visible = false
    cabin?.dispose()
    cabin = null
  }
  return {root, update, dispose}
}
