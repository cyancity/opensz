import { STOPS, avenueHeight, laneAt, phaseAt, signalAt } from '../avenue/axis.js'
import { blockedByTraffic } from '../avenue/mobileCollision.js'
import { getPedestrians } from '../avatar/crowdMotion.js'
import { driveSweep, solidAt } from '../collision/world.js'
import { inSceneBounds } from '../geo/scale.js'
import { laneAtPoint } from '../roadRules/network.js'
import { observeRoadClock } from './roadClock.js'

// The judge crosses with the vehicle centre, not its front bumper. A 10 cm
// centre gap permits a real stationary start and crossing within one game
// minute (0.5 s). This is a sensor fixture, not a legal parking position.
const centreGapM = .10
const redWindow = 5

function available(stop, seconds, margin) {
  return signalAt(stop, seconds) === 'red' && signalAt(stop, seconds + margin) === 'red'
}

function clear(p, drive, rear, people) {
  const { x, z, yaw, lane, dir } = p
  if (blockedByTraffic(x, z, .25)) return false
  const probe = {}
  // Keep room for vehicles approaching the tail to brake. Follow the lane
  // on the bends, and inspect the actual tangent for the short forward run.
  for (let m = 1.5; m <= rear; m += 1.5) {
    laneAt(x - dir * m / 5, dir, lane, probe)
    if (blockedByTraffic(probe.x, probe.z, .24)) return false
  }
  const dx = Math.sin(yaw), dz = Math.cos(yaw)
  for (let m = 1.5; m <= 12; m += 1.5)
    if (blockedByTraffic(x + dx * m / 5, z + dz * m / 5, .24)) return false
  if (drive.vehicles.some(v => v !== drive.vehicle && Math.hypot(x * 5 - v.x, z * 5 - v.z) < 10) ||
      people.some(a => Math.hypot(x - a.x, z - a.z) < 2)) return false
  if (solidAt(x, z, .26)) return false
  for (const plants of [false, true])
    if (driveSweep(x - dx * .3, z - dz * .3, x + dx * 2, z + dz * 2, .21, null, plants) < 1) return false
  return true
}

export function selectRedLight(seconds, drive) {
  if (!Number.isFinite(seconds) || seconds < 0) return null
  const people = getPedestrians()
  // Search newer red phases first, before the queues fill. Never redirect,
  // stop or despawn any actors to create an opening.
  const lights = STOPS.filter(stop => available(stop, seconds, redWindow + 1))
    .sort((a, b) => phaseAt(a, seconds) - phaseAt(b, seconds))
  for (const stop of lights) for (const lane of [1, 2, 0, 3]) for (const dir of [1, -1]) {
    const line = stop.x - dir * stop.half
    const pose = laneAt(line - dir * centreGapM / 5, dir, lane)
    if (!inSceneBounds(pose.x, pose.z, -4)) continue
    const axis = laneAtPoint(pose.x, pose.z)
    if (axis.main !== 'avenue' || axis.dir !== dir) continue
    const candidate = { ...pose, lane, dir, stop, line }
    // This is already a closed stop with at least 3 s of amber behind it.
    // Inspect 9 m behind, then recheck after the next game clock tick.
    if (clear(candidate, drive, 9, people)) return candidate
  }
  return null
}

export async function placeRedLight({ drive, getState, set, pause, check, qa, current, board }) {
  const clock = observeRoadClock()
  const deadline = performance.now() + 30000
  let latest = null, sampledAt = performance.now(), placed = null, before, v
  try {
    while (performance.now() < deadline) {
      await pause(placed || latest === null ? 20 : 125)
      check()
      let seconds = clock.read()
      if (seconds === latest) {
        if (performance.now() - sampledAt > 3000) throw new Error('等待街景信号时钟超时')
        continue
      }
      latest = seconds
      sampledAt = performance.now()
      const sample = qa.read()
      if (!sample.ready) {
        before = getState().minute
        continue
      }
      // Do not leave the trial car stationary in rush-hour traffic while
      // every lane is queued. Boarding consumes frames, so rescan afterwards.
      if (!v) {
        if (!selectRedLight(seconds, drive)) continue
        v = await board()
        check()
        seconds = clock.read()
        latest = seconds
        sampledAt = performance.now()
      }
      if (current() !== v || v.kind !== 'car' || !(Math.hypot(v.speed, v.vx, v.vz) < .02))
        throw new Error('红灯布景期间试驾车已变更或未停稳')
      if (!placed) {
        placed = selectRedLight(seconds, drive)
        if (!placed) continue
        const x = placed.x * 5, z = placed.z * 5, yaw = placed.yaw
        // Set both poses together. No sweep or recorded trip between scenes.
        Object.assign(v, { x, z, yaw, _px: x, _pz: z, _pyaw: yaw, velYaw: yaw,
          groundY: avenueHeight(placed.x, placed.z) })
        before = getState().minute
        continue
      }
      if (sample.penetration || Math.hypot(v.x - placed.x * 5, v.z - placed.z * 5) > .01)
        throw new Error('红灯试驾车发生位移或碰撞')
      if (getState().minute === before) continue
      const { stop, lane, dir, line } = placed
      if (!available(stop, seconds, redWindow) || !clear(placed, drive, 4.5, getPedestrians())) {
        placed = null
        continue
      }
      set({ day: 6, minute: 600 })
      return { road: '深南大道', stop: stop.name, lane, dir, seconds, remaining: 42 - phaseAt(stop, seconds),
        lineX: line * 5, centreGapM }
    }
    throw new Error('等待深南大道红灯与可用车道超时')
  } finally {
    clock.dispose()
  }
}
