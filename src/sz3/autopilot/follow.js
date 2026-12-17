import { LIMP_KMH } from '../carCondition.js'
import { pedals, profileFor, stoppingSpeed } from './speed.js'

// Route x/z are in scene units. All geometry below, including s, is in metres.
const SCALE = 5
const GAP_DECEL = 3.2
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))
const angle = x => Math.atan2(Math.sin(x), Math.cos(x))
const finite = Number.isFinite
// Keep floating-point round trips (m/s → km/h) on the legal side of the sign.
const roadSpeed = kmh => kmh / 3.6 - 1e-10

function prepare(points) {
  if (!Array.isArray(points) || points.length < 2) return null
  const path = []
  for (const point of points) {
    if (!point || !finite(point.x) || !finite(point.z) || !finite(point.s) ||
        !finite(point.limit) || point.limit <= 0) return null
    const p = {
      x: point.x * SCALE, z: point.z * SCALE, s: point.s,
      limit: roadSpeed(point.limit),
      signal: point.signal, turn: point.turn || 0, radius: Infinity,
    }
    const a = path.at(-1)
    if (a) {
      const dx = p.x - a.x, dz = p.z - a.z
      a.length = Math.hypot(dx, dz)
      if (!(p.s > a.s && a.length > 0)) return null
      a.tx = dx / a.length
      a.tz = dz / a.length
      a.yaw = Math.atan2(dx, dz)
    }
    path.push(p)
  }
  for (let i = 0; i < path.length; i++) {
    const p = path[i]
    // turn also marks straight approaches, parking exits and lane changes.
    // Only the geometry determines lateral acceleration.
    if (!i || i === path.length - 1) continue
    const change = angle(p.yaw - path[i - 1].yaw)
    // A sparse right angle is a corner, even with long streets on both sides.
    const span = Math.min(9, (p.length + path[i - 1].length) / 2)
    // Dense samples on a real curve can each turn less than one degree.
    if (Math.abs(change) > Math.min(.015, span / 200)) {
      p.radius = span / Math.abs(change)
      if (!p.turn && Math.abs(change) > .55) p.turn = -Math.sign(change)
    }
  }
  // A manoeuvre may be marked only at entry. Follow the curved samples
  // through the inflection of a lane change or the far side of a U-turn.
  let marker
  for (const p of path) {
    if (p.turn) {
      marker = p
      marker.cancelAt = p.s + 5
    } else if (marker && finite(p.radius) && p.s <= marker.cancelAt + 5) {
      marker.cancelAt = p.s + 5
    }
  }
  return path
}

// Only match the current stretch of road. A later crossing of the same
// junction must not skip an entire block or a stop line.
function locate(path, v, index, s, reach) {
  let best = Infinity, match
  for (let i = index; i < path.length - 1 && path[i].s <= s + reach; i++) {
    const a = path[i], b = path[i + 1]
    const dx = v.x - a.x, dz = v.z - a.z
    const along = clamp(dx * a.tx + dz * a.tz, 0, a.length)
    const error = Math.hypot(dx - along * a.tx, dz - along * a.tz)
    const progress = a.s + along / a.length * (b.s - a.s)
    if (error < best && progress <= s + reach) {
      best = error
      match = { index: i, s: progress, error }
    }
  }
  return match
}

function steering(path, i, s, v, active) {
  // Pure pursuit with a short prediction for steering and yaw response.
  // At the last point continue the tangent so small errors don't cause a U-turn.
  const speed = Math.max(0, v.speed)
  const delay = active ? .35 : .28
  const distance = active ? 3.5 + .11 * speed : 3.3 + .45 * speed
  const aim = s + speed * delay + distance
  while (i < path.length - 2 && path[i + 1].s < aim) i++
  const a = path[i]
  const offset = (aim - a.s) * a.length / (path[i + 1].s - a.s)
  const geometric = speed * Math.tan(v.steer) / v.spec.wheelbase
  const rate = (v.yawRate + geometric) / 2
  const yaw = v.yaw + rate * delay - (active ? .3 * v.driftAngle : 0)
  const travel = v.yaw + rate * delay / 2 - v.driftAngle
  const dx = a.x + a.tx * offset - v.x - speed * delay * Math.sin(travel)
  const dz = a.z + a.tz * offset - v.z - speed * delay * Math.cos(travel)
  const lateral = dx * Math.cos(yaw) - dz * Math.sin(yaw)
  const curvature = 2 * lateral / Math.max(4, dx * dx + dz * dz)
  const max = .55 - .43 * Math.min(1, speed / 30)
  return clamp(Math.atan(v.spec.wheelbase * curvature) / max, -1, 1)
}

/** Create one instance per plan. The caller applies controls before physics.
 * sense.clearance receives the original scene points and metre distances.
 * sense.signal receives the opaque point signal and elapsed scene seconds.
 */
export function createFollower(route, { mode } = {}) {
  let profile = profileFor(mode)
  const points = route?.points
  const path = prepare(points)
  const feedback = { following: false }
  const end = path?.at(-1).s ?? 0
  let index = 0, s = path?.[0].s ?? 0, first = true
  let stalled = 0, checkpoint = s, terminal = path ? null : 'lost'
  let turn = 0, cancelAt = -Infinity
  let holdingGap = false
  let takeover = 0, entrySpeed = 0

  function stop(status) {
    terminal = status
    return {
      status, s, remaining: Math.max(0, end - s), turn: 0, targetSpeed: 0,
      controls: { steer: 0, throttle: 0, brake: 1, handbrake: false, hold: true },
    }
  }

  function step(v, dt, seconds, sense) {
    if (terminal) return stop(terminal)
    if (!finite(dt) || dt < 0 || !finite(seconds) || !finite(v.speed) ||
        !finite(v.yaw) || v.speed < -.1 || v.condition === 0) return stop('lost')
    const elapsed = Math.min(dt, .15)
    const speed = Math.max(0, v.speed)
    const match = locate(path, v, index, s, first ? 12 : 4 + speed * elapsed)
    if (!match || match.error > 4 || match.s < s - 1.5) return stop('lost')
    if (first && speed > 1.5) {
      entrySpeed = speed
      takeover = 1
    }
    first = false
    index = match.index
    s = match.s
    const remaining = end - s
    const heading = Math.abs(angle(v.yaw - path[index].yaw))
    if (heading > 1.45 || (remaining < .3 && match.error > 1.5)) return stop('lost')
    if (remaining <= .25 && Math.abs(v.speed) < .02) return stop('arrived')

    const nose = v.spec.length / 2
    // Tyre grip is modelled by stopAccel, with a 13 m/s² yaw cap in drift.js.
    const decel = profile.active ? .8 * v.spec.stopAccel : Math.min(profile.decel, v.spec.stopAccel * .6)
    const lateral = profile.active ? .85 * Math.min(13, v.spec.stopAccel) : profile.lateral
    const gapDecel = Math.min(GAP_DECEL, decel)
    const lookAheadM = Math.max(35, speed * speed / (2 * gapDecel) + speed * .7 + 12)
    feedback.following = false
    const gap = sense?.clearance ? sense.clearance(v, points, s, lookAheadM, feedback) : Infinity
    if (gap !== Infinity && !finite(gap)) return stop('lost')
    let room = remaining, reason = 'driving'
    if (gap - 2 < room) {
      room = gap - 2
      reason = 'yield'
    }

    const liveLimit = v.limitKmh > 0 ? roadSpeed(v.limitKmh) : Infinity
    const sign = Math.min(path[index].limit, liveLimit)
    let cruise = Math.min(profile.active ? sign : sign * .999, v.spec.top ?? Infinity)
    // Bleed off excess entry speed progressively. Bends, stops and traffic
    // below still override this allowance, including on the first frame.
    if (entrySpeed > cruise) {
      entrySpeed = Math.min(entrySpeed - elapsed * 2.5, speed)
      cruise = Math.max(cruise, entrySpeed)
    } else entrySpeed = 0
    if (v.condition <= 30) cruise = Math.min(cruise, LIMP_KMH / 3.6)
    if (match.error > 1.5 || heading > .45) cruise = Math.min(cruise, 4)
    if (s > cancelAt) turn = 0
    const blink = clamp(speed * 2.5, 12, 35)
    for (let j = index; j < path.length; j++) {
      const p = path[j], d = p.s - s
      if (d > lookAheadM) break
      if (d >= -2) {
        // Leave a small settling margin before a lower sign. Once across,
        // the new segment owns its exact limit.
        const limit = p.limit < path[index].limit ? p.limit * (profile.active ? .994 : .994 * .999) : Infinity
        // On tight U-turns leave steering travel to correct tracking errors.
        const rack = profile.active && p.radius < 10
          ? Math.max(2.8, (.55 - Math.atan(v.spec.wheelbase / p.radius) / .96) * 30 / .43)
          : Infinity
        const capSq = Math.min(limit * limit, rack * rack, Math.max(2.8 ** 2, lateral * p.radius))
        if (capSq < cruise * cruise) {
          const approach = Math.max(0, d - 2 - .35 * speed)
          cruise = Math.min(cruise, Math.sqrt(capSq + 2 * decel * approach))
        }
      }
      if (p.turn && d >= -4 && d <= blink && (!turn || p.turn === turn)) {
        turn = p.turn
        cancelAt = p.cancelAt
      }
      if (p.signal == null || d < 0 || d - nose - 1 >= room) continue
      const light = sense?.signal?.(p.signal, seconds)
      if (light === 'green' || light === null) continue
      if (light !== 'red' && light !== 'yellow') return stop('lost')
      room = d - nose - 1
      reason = 'red'
    }

    // Hysteresis only for a stopped queue. Green lights, a clear path and
    // the end of a bend can release the throttle immediately.
    holdingGap = reason === 'yield' && speed < .1 && room <= (holdingGap ? .75 : .2)
    // A closer red light must never relax a slower queue's speed cap.
    const gapCap = stoppingSpeed(gap - 2, gapDecel)
    const targetSpeed = holdingGap ? 0 : Math.min(cruise, gapCap, stoppingSpeed(room, decel))
    const status = targetSpeed < cruise ? reason : 'driving'
    if (s > checkpoint + .4 || targetSpeed === 0) {
      checkpoint = s
      stalled = 0
    } else if ((stalled += elapsed) >= 4) return stop('lost')
    let steer = steering(path, index, s, v, profile.active)
    if (takeover > 0) {
      takeover = Math.max(0, takeover - elapsed * 2)
      const current = clamp(v.steer / (.55 - .43 * Math.min(1, speed / 30)), -1, 1)
      steer = clamp(steer, current - (1 - takeover), current + (1 - takeover))
    }
    const controls = pedals(v, targetSpeed, room, steer, profile, elapsed)
    return { controls, remaining, turn, status, s, targetSpeed, following: status === 'yield' && feedback.following }
  }
  return { step, setMode(next) { profile = profileFor(next) } }
}
