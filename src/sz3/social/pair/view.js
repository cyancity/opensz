import {pairPosition, pairSpeed, readPairFrame} from './wire.js'

const DELAY = 110, FREEZE = 350, EXPIRE = 2000
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const mix = (a, b, t) => a + (b - a) * t
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const time = n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER

function anchor(p) {
  if (p?.scene !== 'street' || p.gesture === 30 || p.gesture === 31 ||
      !pairPosition(p.x, p.y, p.z)) return null
  return {x:p.x, y:p.y, z:p.z, yaw:p.yaw}
}

function nearOrigin(a, b) {
  return distance(a, b) <= 1.6 && Math.abs(a.y - b.y) <= .32
}

function continuous(a, b, elapsed) {
  const dt = b.ms - a.ms
  if (b.seq <= a.seq || dt < 40 || elapsed < 20) return false
  // A shorter local interval is normal with jitter. Limit how much remote
  // time can buy displacement, even when seq skips many dropped frames.
  const seconds = Math.min(dt, elapsed + 45) / 1000
  if (distance(a, b) > pairSpeed(b.car) * 1.08 * seconds + .18 ||
      Math.abs(wrap(b.yaw - a.yaw)) > 3 * seconds + .12) return false
  // The existing river bridge height is a step from road level to 1 u.
  if (Math.abs(a.y - b.y) > .2 + distance(a, b) && Math.max(a.y, b.y) < .95) return false
  // A wall can collapse the arm in one frame. Check its azimuth independently
  // of length and allow fast orbit drags, auto-return and screen rotation.
  const turn = Math.atan2(b.dx, b.dz) - Math.atan2(a.dx, a.dz)
  return Math.abs(wrap(turn)) <= 18 * seconds + .22 &&
    Math.abs(a.fov - b.fov) <= 24 + 45 * seconds
}

function rotation(a, b, t) {
  const dot = a.qx*b.qx + a.qy*b.qy + a.qz*b.qz + a.qw*b.qw
  const sign = dot < 0 ? -1 : 1
  let u = 1 - t, v = t
  if (Math.abs(dot) < .9995) {
    const angle = Math.acos(Math.abs(dot))
    u = Math.sin(u * angle) / Math.sin(angle)
    v = Math.sin(v * angle) / Math.sin(angle)
  }
  v *= sign
  const x = u*a.qx + v*b.qx, y = u*a.qy + v*b.qy
  const z = u*a.qz + v*b.qz, w = u*a.qw + v*b.qw
  const n = Math.hypot(x, y, z, w)
  return {qx:x/n, qy:y/n, qz:z/n, qw:w/n}
}

// No vehicle, camera, input or store references leave or enter the buffer.
// Add dx/dy/dz to x/y/z for camera position. ACK the last fully shown seq.
function blend(a, b, t, stale) {
  return {
    seq:a.seq, ms:mix(a.ms, b.ms, t), car:a.car, view:a.view, stale,
    x:mix(a.x, b.x, t), y:mix(a.y, b.y, t), z:mix(a.z, b.z, t),
    yaw:wrap(a.yaw + wrap(b.yaw - a.yaw) * t),
    dx:mix(a.dx, b.dx, t), dy:mix(a.dy, b.dy, t), dz:mix(a.dz, b.dz, t),
    ...rotation(a, b, t), fov:mix(a.fov, b.fov, t),
  }
}

// One instance per accepted private ticket. startedAt, push and sample use
// the same local monotonic milliseconds. born is only a ticket identifier.
// The caller supplies fresh public street poses and discards this instance
// on any change of channel, role, visibility or consent. clear is terminal.
export function createPairView({id, born, nonce, car, origin, driver, startedAt} = {}) {
  const start = anchor(origin), invited = anchor(driver)
  let closed = !time(startedAt) || !start || !invited || !nearOrigin(start, invited) ||
    driver.pose !== 7 || driver.car !== car || !pairSpeed(car) ||
    !Number.isFinite(invited.yaw) || Math.abs(invited.yaw) > Math.PI ||
    origin.pose !== 0 || origin.car !== 0
  const frames = [], arrivals = []
  let clock = startedAt, last = startedAt, firstOffset, offset, settled = false

  function clear() {
    closed = true
    frames.length = arrivals.length = 0
  }

  function live(now) {
    if (closed || !time(now) || now < clock) return false
    clock = now
    if (now - last >= EXPIRE) clear()
    return !closed
  }

  function push(decoded, now) {
    if (!live(now)) return false
    const f = readPairFrame(decoded)
    if (!f || f.id !== id || f.born !== born || f.nonce !== nonce || f.car !== car) return false
    const previous = frames.at(-1)
    const transit = now - f.ms
    const early = now - startedAt < EXPIRE
    // A cold renderer may queue only the first camera packet. A subsequently
    // shorter transit cannot predate our acceptance (allow 45 ms of jitter).
    // Correct that initial offset at most once, never catch up by replaying.
    if (early && f.ms > now - startedAt + 45) return false
    const recalibrate = previous && transit < firstOffset - 120
    if (!previous) {
      if (!nearOrigin(start, f) ||
          distance(invited, f) > .32 || Math.abs(invited.y - f.y) > .16 ||
          Math.abs(wrap(invited.yaw - f.yaw)) > .25) return false
    } else {
      if ((recalibrate && (!early || settled || firstOffset - startedAt <= 120)) ||
          transit > offset + 140 ||
          !continuous(previous, f, now - last)) return false
    }
    while (arrivals.length && now - arrivals[0] >= 1000) arrivals.shift()
    if (arrivals.length >= 18) return false
    arrivals.push(now)
    if (recalibrate) {
      settled = true
      frames.length = 0
    }
    if (!previous || recalibrate) firstOffset = offset = transit
    // Minimum transit removes arrival jitter without comparing wall clocks.
    // Never play through a stall at accelerated speed or predict missing poses.
    offset = Math.min(offset, transit)
    if (now - last > FREEZE || (previous && f.ms - previous.ms > FREEZE)) frames.length = 0
    if (frames.length === 5) frames.shift()
    frames.push(f)
    last = now
    return true
  }

  function sample(now) {
    if (!live(now) || !frames.length) return null
    const target = now - offset - DELAY
    let a = frames[0]
    for (let i = 1; i < frames.length; i++) {
      const b = frames[i]
      if (target < b.ms) {
        const t = Math.max(0, (target - a.ms) / (b.ms - a.ms))
        return blend(a, b, t, false)
      }
      a = b
    }
    return blend(a, a, 0, now - last > FREEZE)
  }

  return {push, sample, clear}
}
