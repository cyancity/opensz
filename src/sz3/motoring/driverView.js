import dimensions from '../../cars/studio/dimensions.json' with {type:'json'}
import {M2U,stepSeatBoost} from '../driveFocus.js'
import {responsiveFov} from '../touch/fov.js'
export { settlePitch } from '../movement/cameraPitch.js'
export { phoneLens } from '../hand/state.js'

export const SEAT_FOV = 61

// 先定垂直视角，再按实际投影求驾驶员俯角。最窄竖屏预留 9°，
// 仅压缩 8° 以上的冲刺余量，保持原来的 91° 投影上限和静态无障碍模式。
export function seatFov(focus,v,dt,reduced,aspect,mobile){
  const boost=stepSeatBoost(focus,v,dt,reduced)
  const idle=responsiveFov(SEAT_FOV,aspect,mobile)
  if(reduced)return idle
  const base=Math.min(82,idle)
  const tail=Math.min(1,(91-base-8)/3.5)
  return base+Math.min(8,boost)+Math.max(0,boost-8)*tail
}

// C 循环三档，V 记住上次的跟车距离。拍照借用车外镜头，保留原选择。
export function createDriverView() {
  return {vehicle:null, selected:'near', follow:'near', shell:null, wasVisible:true}
}

export function selectDriverView(view, vehicle, cycle, toggle, photo) {
  const car = vehicle?.kind === 'car' ? vehicle : null
  if (view.vehicle !== car) {
    view.vehicle = car
    view.selected = view.follow = 'near'
  }
  if (car && !car.paused && !photo) {
    if (toggle) view.selected = view.selected === 'seat' ? view.follow : 'seat'
    else if (cycle) {
      view.selected = view.selected === 'near' ? 'far' : view.selected === 'far' ? 'seat' : 'near'
    }
    if (view.selected !== 'seat') view.follow = view.selected
  }
  const active = photo && view.selected === 'seat' ? 'near' : view.selected
  maskShell(view, active === 'seat' ? car.group : null)
  return active
}

// 仅读写本车外层 Group，不改车身材质、兄弟节点、场景相机 layers 或碰撞体。
// 换模、下车、拍照、卸载时恢复原可见值，不能将已隐藏的车强行显示。
export function maskShell(view, group) {
  if (view.shell === group) return
  if (view.shell) view.shell.visible = view.wasVisible
  view.shell = group
  if (group) {
    view.wasVisible = group.visible
    group.visible = false
  }
}

// 车库尺寸是毫米，车身原点居中，+Z 为车头。座椅 H 点无实测数据，
// 用轴距内前排、约 1/4 车宽和眼睛至车顶净空估算九款车型的左驾视点。
// 车身抖动、换挡、悬挂与转向角均不驱动视线，地平线固定在屏高 43%。
export function placeDriver(camera, v) {
  const [, width, height, axle, rearZ] = dimensions[v.spec?.id] || dimensions['city-hatch']
  const left = width * .000225
  const forward = (rearZ + .55 * axle) * .001
  const eye = (height - Math.max(190, height * .17)) * .001
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw)
  camera.position.set(
    (v.x + c * left + s * forward) * M2U,
    (v.y || 0) * M2U + (v.groundY || 0) + eye * M2U,
    (v.z - s * left + c * forward) * M2U,
  )
  const pitch = -Math.atan(.14 * Math.tan(camera.fov * Math.PI / 360))
  camera.up.set(0, 1, 0)
  camera.rotation.set(pitch, v.yaw + Math.PI, 0, 'YXZ')
}

// 在内饰完成定位之后，仅转动视线，不动座位或车身。
export function turnDriver(camera, look) {
  if (look.yaw || look.pitch) {
    camera.rotation.set(camera.rotation.x + look.pitch, camera.rotation.y + look.yaw, 0, 'YXZ')
  }
}
