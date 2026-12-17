import {advanceHandling} from '../../../drive/drift.js'
import {U_PER_METER as U} from '../../geo/scale.js'

// Centres of the future rear contact patches. The driver holds the current
// steering angle. We do not predict future input, impacts or other traffic.
export const STEP_M = .1
export const STEPS = 32

export function guideOpacity(drive) {
  const v = drive?.vehicle
  if (!v || drive.mode !== 'drive' || drive.photoActive || drive.carView === 'seat' ||
      v.kind !== 'car' || !v.driving || v.paused || v.autoDriving || !(v.condition > 0) ||
      Math.abs(v.y ?? 0) > .12 || !(v.speed <= 0) || (v.gear !== -1 && v.speed >= -.1)) return 0
  const amount = Math.max(0, Math.min(1, (5 + v.speed) / 1.4))
  return amount * amount * (3 - 2 * amount)
}

function track(side) {
  return {side, lx:0, lz:0, startX:0, startZ:0,
    x:new Float64Array(STEPS + 1), z:new Float64Array(STEPS + 1)}
}

export function createPrediction() {
  return {
    left:track(1), right:track(-1), overhang:0,
    ghost:{kind:'car', driving:true, condition:100, handbrake:false, rearLock:0, handTime:0,
      drifting:false, driftAngle:0},
  }
}

// Vehicle.jsx supplies measured wheel pivots in local metres. Positive X is
// the driver's left, +Z the nose. Models can load after the driver gets in.
function axle(t, v, s, c) {
  const spec = v.spec
  t.lx = t.side * spec.width * .41
  t.lz = (spec.rearShare - 1) * spec.wheelbase
  const wheels = v.rearWheelWorld
  for (let i = 0; i < (wheels?.length ?? 0); i++) {
    const {lx,lz} = wheels[i]
    if (lx*t.side > .2 && Math.abs(lx) < spec.width*.6 && lz < 0 && lz > -spec.length/2) {
      t.lx = lx
      t.lz = lz
      break
    }
  }
  t.startX = (v.x + t.lx*c + t.lz*s) * U
  t.startZ = (v.z - t.lx*s + t.lz*c) * U
}

function sample(t, i, ghost, s, c) {
  t.x[i] = (ghost.x + t.lx*c + t.lz*s) * U
  t.z[i] = (ghost.z - t.lx*s + t.lz*c) * U
}

export function predictRear(path, v) {
  const {ghost:g,left,right} = path
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw)
  axle(left, v, s, c)
  axle(right, v, s, c)
  // Begin after the travel needed for the axle to reach the bumper plane
  // on a straight reverse. Half-metre ticks then measure body travel.
  path.overhang = Math.max(.1, (v.spec.length + left.lz + right.lz) * .5)
  g.spec = v.spec
  g.x = v.x
  g.z = v.z
  g.yaw = v.yaw
  g.steer = v.wheelAngle
  g.rearLoad = v.spec.rearShare
  g.kerb = !!v.kerb
  // In R at rest, show a crawl with the wheel held at the current angle.
  // Preserve the actual velocity heading and yaw response when moving.
  // A held reverse pedal accelerates the car. Continue the measured pull
  // from the last powertrain step. A released pedal leaves a geometric
  // guide at crawl/current speed, not an estimate of braking distance.
  const pull = v.brake && !v.handbrake && !v.throttle && !v.hold && v.lastAccel < -.1
    ? -v.lastAccel : 0
  g.speed = pull ? v.speed : Math.min(-.5, v.speed)
  g.vx = v.speed < -.02 ? v.vx : s*g.speed
  g.vz = v.speed < -.02 ? v.vz : c*g.speed
  g.yawRate = v.speed < -.02 ? v.yawRate : 0
  for (let i = 0; i <= STEPS; i++) {
    const distance = i ? STEP_M : path.overhang
    const endSpeed = Math.sqrt(g.speed*g.speed + 2*pull*distance)
    const seconds = 2*distance / (endSpeed - g.speed)
    const n = Math.ceil(seconds / .02)
    const dt = seconds/n
    // Same centre-of-body steering integrator as stepVehicle. Zero steering
    // response holds the measured front angle, even during counter-steering.
    for (let j = 0; j < n; j++) {
      const prior = g.speed
      g.speed -= pull*dt
      advanceHandling(g, dt, 0, prior, 0, 0)
    }
    g.kerb = false
    const sin = Math.sin(g.yaw), cos = Math.cos(g.yaw)
    sample(left, i, g, sin, cos)
    sample(right, i, g, sin, cos)
  }
  return path
}
