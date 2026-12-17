import { Frustum, Matrix4, PerspectiveCamera, Sphere, Vector3 } from 'three'
import { frameView, inspectionViews } from '../perf/fixedViews.js'

// 场景坐标 1u = 5m。半径包住主楼、屋面、两处门牌和南侧坡道。
export const SAMS_POS = [-996.4, 0, -307.9]
const RADIUS = 32
const [X,,Z] = SAMS_POS
const MOUNT_AHEAD = 48, FETCH_AHEAD = 96

export function samsInspection(params) {
  const key = params.get('lookshot')
  if (params.get('perf') !== '1' || key === 'roof' || key === 'showroom') return null
  return Object.hasOwn(inspectionViews,key) ? inspectionViews[key] : null
}

function band(x, z, far) {
  const r = far + RADIUS
  const d2 = (x-X)**2 + (z-Z)**2
  if (d2 <= (r+MOUNT_AHEAD)**2) return 2
  return d2 <= (r+FETCH_AHEAD)**2 ? 1 : 0
}

// 六个平面各自给球体留缓冲，在远裁面与侧面交线附近会重复放大。
// 透视镜头最远的水平投影一定在远裁面的四角之一，先剔除界外目标。
function horizontalReach(eye) {
  if (!eye.isPerspectiveCamera || eye.parent || eye.scale.x!==1 || eye.scale.y!==1 || eye.scale.z!==1)
    return Infinity
  const p = eye.projectionMatrix.elements, e = eye.matrixWorld.elements
  let max = 0
  for (let u=-1;u<=1;u+=2) for (let v=-1;v<=1;v+=2) {
    const x = (u+p[8])/p[0], y = (v+p[9])/p[5]
    const dx = x*e[0]+y*e[4]-e[8], dz = x*e[2]+y*e[6]-e[10]
    max = Math.max(max, dx*dx+dz*dz)
  }
  return eye.far*Math.sqrt(max)
}

// 0 暂缓，1 先取 GLB，2 挂载精模。在同一场景内只升级，不因转头或缩放反复卸载。
// 初始化时相机还可能在默认位置，存档、过场目的地和固定机位都能独立触发。
export function createSamsRange(fixed = null) {
  const clip = new Matrix4(), frustum = new Frustum()
  const bounds = new Sphere(new Vector3(X, 2, Z), RADIUS)
  const inspection = fixed ? new PerspectiveCamera(fixed.fov,1,.045,480) : null
  if (inspection) frameView(inspection,fixed)
  let stage = 0
  return function advance(far, pos, camera, destination) {
    if (stage === 2) return stage
    if (fixed) {
      stage = Math.max(stage, band(fixed.pos[0],fixed.pos[2],far))
    } else {
      stage = Math.max(stage, band(pos[0],pos[1],far))
      if (destination) stage = Math.max(stage, band(destination[0],destination[1],far))
    }
    if (stage === 2 || !camera) return stage

    // CityRenderer 在优先级 1 才覆写固定镜头，不能拿玩家面朝方向代替。
    const eye = inspection || camera
    if (inspection && (eye.aspect !== camera.aspect || eye.far !== far)) {
      eye.aspect = camera.aspect
      eye.far = far
      eye.updateProjectionMatrix()
    }
    eye.updateWorldMatrix(true,false)
    const e = eye.matrixWorld.elements
    stage = Math.max(stage, band(e[12],e[14],Math.max(far,eye.far)))
    if (stage === 2) return stage

    // 远裁面限制的是前向深度。横屏广角、观景镜头和空中俯拍的画角
    // 可能比径向距离更远，沿实际投影矩阵多留两层缓冲。
    const potential = band(e[12],e[14],horizontalReach(eye))
    if (potential <= stage) return stage
    clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip,eye.coordinateSystem,eye.reversedDepth)
    bounds.radius = RADIUS + MOUNT_AHEAD
    if (potential === 2 && frustum.intersectsSphere(bounds)) stage = 2
    else if (!stage) {
      bounds.radius = RADIUS + FETCH_AHEAD
      if (frustum.intersectsSphere(bounds)) stage = 1
    }
    return stage
  }
}
