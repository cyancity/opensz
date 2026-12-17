// SI units. Both modes keep the same standstill gap and emergency braking.
const active = Object.freeze({ active: true, response: .12 })
const comfort = Object.freeze({ accel: 2.7, decel: 2.9, response: .29, lateral: 2.7 })
export const modeName = mode => mode === 'comfort' ? 'comfort' : 'active'
export const profileFor = mode => modeName(mode) === 'comfort' ? comfort : active

// Include feedback lag and a long frame in the stopping distance. Keep
// the existing headway for moving traffic even in the quicker mode.
export const BRAKE_DELAY = .4
export function stoppingSpeed(room, decel) {
  const buffer = decel * BRAKE_DELAY
  return room <= .2 ? 0 : Math.sqrt(buffer * buffer + 2 * decel * room) - buffer
}

export function pedals(v, target, room, steer, profile, dt = 0) {
  const error = target - v.speed
  const required = v.speed ** 2 / (2 * Math.max(.01, room))
  const hard = target === 0 || required >= v.spec.stopAccel * .8
  let throttle = 0, brake = 0
  if (hard) brake = 1
  else if (error > 0 || (profile.active && error > -1e-9)) {
    // Taper only near the target. The gearbox, traction and power curve
    // still determine what acceleration the particular vehicle can deliver.
    // At exact equilibrium a released pedal invokes engine braking.
    throttle = Math.min(1, Math.max(Number.EPSILON, error / (Math.max(dt, profile.response) * v.spec.traction)))
    if (!profile.active) throttle = Math.min(throttle, profile.accel / v.spec.traction)
  } else if (error < -.08 || room < 3) {
    // Coast through tiny speed errors instead of tapping the brake.
    brake = Math.min(1, -error / ((profile.active ? .12 : .2) * v.spec.stopAccel))
  }
  return { steer, hold: true, handbrake: false, throttle, brake }
}
