// 仅给公开四轮车型。车身仍为原根，保留合批、乘员、车损与排气的局部坐标。
import { Euler, Quaternion } from 'three'

const angles = new Euler(0, 0, 0, 'YXZ')
const inverse = new Quaternion()
const limit = (a, max) => Math.min(max, Math.max(-max, a))
// 车模前轮的画面转角上限，按改装车角度套件取 60°。只截画面，物理转角和方向盘读数不变。
const VISUAL_LOCK = 1.05
// 侧滑时前轮画面往前轴的实际速度方向靠，贴着胎痕，物理转角不变。
const SLIDE_FOLLOW = .85
// 大角度漂移按角度套件再多打一些，车身侧偏 17°～36° 之间渐入，最多多打 KIT_GAIN。
// 套件转向近乎平行，同时收掉阿克曼差角，两轮一起到 55°～60°。
const KIT_GAIN = .8
const ramp = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// 前轮画面转角。车身侧偏 3°～10° 之间渐入，倒车和低速不混。先在前轴中心按
// 速度方向混合，再按转向机的阿克曼分到两轮（往哪边打，哪边的轮转得多），与 advanceWheels 同式。
function wheelSteer(v, w) {
  const angle = w.angle ?? v.wheelAngle
  if (!Number.isFinite(v.vx) || !Number.isFinite(v.vz) || !v.spec) return angle
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), rate = v.yawRate || 0
  const forward = v.vx * s + v.vz * c
  const beta = Math.abs(v.driftAngle || 0)
  const k = SLIDE_FOLLOW * ramp(beta, .05, .17) * ramp(forward, 1.5, 4)
  if (!k) return angle
  const kit = ramp(beta, .3, .62)
  const L = v.spec.wheelbase
  const side = v.vx * c - v.vz * s + rate * L * (v.axle?.rear ?? v.spec.rearShare ?? .5)
  const free = Math.atan2(side, forward) * (1 + KIT_GAIN * kit)
  const axle = v.wheelAngle + (free - v.wheelAngle) * (k + (1 - k) * .4 * kit)
  const tangent = Math.tan(axle)
  return Math.atan(tangent / Math.max(.6, 1 - (w.x || 0) * tangent / L * (1 - .8 * kit)))
}

// 检测、包轴结束后调用一次，尚未应用场景缩放。记录静态轮心，不能用上一帧位置。
export function bindCar(v, segments = 20) {
  v.treadStep = segments > 0 ? 2 * Math.PI / segments : 0
  let halfWidth = 0, axle = 0
  for (const w of v.wheels) {
    w.restY = w.obj.position.y
    halfWidth = Math.max(halfWidth, Math.abs(w.x))
    axle = Math.max(axle, Math.abs(w.z))
  }
  v.archX = halfWidth + .18
  v.archZ = axle + .12
}

// 取代汽车姿态与轮轴写回。传入原始 bounce（米），根的 y 每帧绝对赋值。
export function poseCar(v, bounce, worldScale) {
  const root = v.group
  const roll = limit(v.suspRoll, .062)
  // 合并急刹、侧倾和撞击，限制低侧最大行程，优先保留侧倾。
  const lateral = v.archX * Math.abs(roll)
  const pitch = limit(v.suspPitch, Math.max(0, (.078 - lateral) / v.archZ))
  const travel = lateral + v.archZ * Math.abs(pitch)
  // 公开街车轮拱标称间隙 22 mm。压缩侧预留约 6 mm，避免轮胎穿出翼子板。
  const lift = Math.max(limit(bounce, .023), travel - .016)
  root.userData.bodyOffsetY = lift * worldScale
  root.position.y = v.y * worldScale + (worldScale === 1 ? 0 : v.groundY || 0) + root.userData.bodyOffsetY
  root.rotation.set(-pitch, v.yaw, roll, 'YXZ')
  inverse.setFromEuler(angles.set(-pitch, 0, roll, 'YXZ')).invert()
  for (let i = 0; i < v.wheels.length; ++i) {
    const w = v.wheels[i], pivot = w.obj
    // 抵消根的局部悬挂和升沉，仅继承航向、路面高度与整车真实位移。
    const spin = w.spin ?? (w.front ? v.wheelSpin : v.rearWheelSpin)
    // 20 边街车胎面在两顶点之间会短暂离地。按当前相位修正轮心，独立于转向。
    const step = v.treadStep
    const drop = step ? w.r * (1 - Math.cos(spin - Math.round(spin / step) * step)) : 0
    pivot.position.set(w.x, w.restY - lift - drop, w.z).applyQuaternion(inverse)
    const steer = w.front ? limit(wheelSteer(v, w), VISUAL_LOCK) : 0
    pivot.quaternion.setFromEuler(angles.set(spin, steer, 0, 'YXZ')).premultiply(inverse)
  }
}
