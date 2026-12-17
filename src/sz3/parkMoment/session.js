// Count a real stop before the F key. The door code zeroes the vehicle's
// speed on exit, so a post-exit speed check alone would accept a moving car.
const stopped = v => !v.paused && Math.abs(v.speed) < .08 &&
  Math.hypot(v.vx, v.vz) < .08 && Math.abs(v.yawRate) < .06
const same = (p, v) => p?.car === v && Math.hypot(p.x - v.x, p.z - v.z) < .06 &&
  Math.abs(p.yaw - v.yaw) < .025

export function parkedMinute(safeExit = () => true) {
  let stop = null, visit = null
  function reset() { stop = visit = null }
  function sample(drive, player, now, reading = false) {
    const v = drive.vehicle
    if (drive.bicycle || drive.photoActive || player.requestCar || player.calledVehicle) {
      reset()
      return null
    }
    if (drive.mode === 'drive' && v?.kind === 'car') {
      visit = null
      if (!stopped(v)) stop = null
      else if (!same(stop, v)) stop = { car: v, x: v.x, z: v.z, yaw: v.yaw, at: now }
      return null
    }
    if (drive.mode !== 'walk' || v) reset()
    if (stop) {
      if (now - stop.at >= 320 && same(stop, stop.car) && safeExit(player.pos, stop.car)) {
        visit = { ...stop, until: now + 60000 }
      }
      stop = null
    }
    if (!visit) return null
    const { car } = visit
    const near = player.nearVehicleState
    if ((!reading && now >= visit.until) || !drive.vehicles.includes(car) ||
        !same(visit, car) || car.driving || !stopped(car) ||
        (near && near !== car) || !(Math.hypot(player.pos[0] * 5 - car.x, player.pos[1] * 5 - car.z) <= 3)) {
      reset()
      return null
    }
    // The exit event precedes the first on-foot nearest-car query.
    return visit.car
  }
  return { sample, reset }
}

// Idle players have no timer. Poll only while driving or monitoring an
// actual stop, and recheck synchronously before any button does work.
export function watchPark({ drive, player, onDrive, safeExit, valid, reading, change,
  clock = () => performance.now(), timers = globalThis }) {
  const tracker = parkedMinute(safeExit)
  let timer = null, visible = null, disposed = false
  function sync() {
    if (disposed) return null
    const car = tracker.sample(drive, player, clock(), reading())
    const next = car && valid(car) ? car : null
    if (next !== visible) {
      visible = next
      change(next)
    }
    if (car || drive.mode === 'drive') {
      timer ??= timers.setInterval(sync, 100)
    } else if (timer !== null) {
      timers.clearInterval(timer)
      timer = null
    }
    return next
  }
  function clear() {
    tracker.reset()
    if (timer !== null) timers.clearInterval(timer)
    timer = null
    if (visible) change(null)
    visible = null
  }
  const off = onDrive(sync)
  sync()
  return { sync, clear, dispose() {
    disposed = true
    off()
    visible = null
    clear()
  } }
}
