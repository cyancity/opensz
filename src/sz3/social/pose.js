import {outfitById} from '../avatar/lookbook.js'
import {cleanPose} from '../hand/publicPose.js'

// v1 indices are stable even if a menu or the vehicle registry is reordered.
// Zero means absent except for pose (idle). Unassigned slots decode to null.
function names(size, entries) {
  return Object.freeze(entries.concat(Array(size - entries.length).fill(null)))
}
export const poseNames = names(9, [
  'idle', 'walk', 'run', 'jump', 'slide', 'crouch', 'sit', 'drive', 'stun',
])
export const gestureNames = names(32, [
  null, 'wave', 'like', 'heart', 'clap', 'selfie', 'dance', 'call', 'stretch', 'crouch', 'sit',
  'receive', 'lift', 'sip', 'shake', 'eat', 'phone', 'photo',
])
export const carNames = names(33, [
  null, 'city-hatch', 'city-crossover', 'gpt-evija', 'gpt-m4-f82', 'gpt-992-gt3',
  'gpt-964-rs', 'gpt-emira', 'gpt-aventador-svj', 'gpt-revuelto',
  'gpt-r1m', 'gpt-r6', 'gpt-s1000rr',
])
export const rightNames = names(13, [null, 'phone', 'tea', 'lemon', 'coffee'])

// These two street-only tags are transport modes, never selectable hand
// gestures. The terrace keeps its existing 18–29 group-photo reservation.
export const cycleTags = Object.freeze({ride: 30, lift: 31})
export function hasCycleTag(s) {
  return s.scene === 'street' && (s.gesture === cycleTags.ride || s.gesture === cycleTags.lift)
}
export const cycling = s => hasCycleTag(s) && s.car === 0 && s.pose <= 2

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback
const limit = (value, min, max) => Math.max(min, Math.min(max, finite(value)))
const index = (value, max) => Number.isInteger(value) && value >= 0 && value <= max ? value : 0
const code = (list, value) => Math.max(0, list.indexOf(value))
function wrap(angle) {
  const a = finite(angle) % (2 * Math.PI)
  if (a > Math.PI) return a - 2 * Math.PI
  if (a < -Math.PI) return a + 2 * Math.PI
  return a || 0
}

// Only this projection crosses the room boundary, including on snap frames.
function frame(p) {
  const scene = p.scene === 'street' || p.scene === 'roof' ? p.scene : 'away'
  const roof = scene === 'roof'
  return {
    scene,
    x: limit(p.x, roof ? -22 : -3000, roof ? 22 : 3000),
    y: limit(p.y, roof ? -1 : -30, roof ? 20 : 300),
    z: limit(p.z, roof ? -16 : -3000, roof ? 16 : 3000),
    yaw: wrap(p.yaw),
    pitch: limit(p.pitch, -1.6, 1.6),
    look: index(p.look, 29),
    height: limit(Math.round(finite(p.height, 180)), 140, 205),
    pose: index(p.pose, 8),
    car: index(p.car, 32),
    gesture: index(p.gesture, 31),
    left: index(p.left, 5),
    right: index(p.right, 12),
  }
}

function appearance(style) {
  const a = style?.appearance ?? style
  const outfit = outfitById(a?.look)
  return {look: outfit?.card ?? 0, height: finite(a?.height, outfit?.height ?? 180)}
}

function footFields(movement, publicHands, seated = false) {
  const h = cleanPose(seated ? {
    gesture:'sit', bags:publicHands?.bags, right:publicHands?.right, action:publicHands?.action,
  } : publicHands)
  return {
    pose: poseNames.indexOf(footPose(movement, h.gesture)),
    // The lower body stays seated in pose 6. Use the independent gesture
    // slot for a sip, a shake or a bite without losing the bench anchor.
    gesture: code(gestureNames, h.gesture==='sit'&&h.action?h.action:h.gesture??h.action),
    left: h.bags,
    right: code(rightNames, h.right),
  }
}

function carCode(v) {
  // Duplicate test cars inherit the public spec even when their model ID differs.
  return code(carNames, v.spec?.id) || code(carNames, v.model?.id) ||
    code(carNames, v.id) || code(carNames, v.kind === 'moto' ? 'gpt-r1m' : 'city-hatch')
}

function footPose(sz, gesture) {
  if (sz.motion?.stun > 0 || sz.motion?.respawn > 0) return 'stun'
  if (sz.motion?.air) return 'jump'
  if (sz.slide > 0) return 'slide'
  if (gesture === 'sit' || gesture === 'crouch') return gesture
  return sz.running ? 'run' : sz.moving ? 'walk' : 'idle'
}

export function streetPose(sz, vehicle, publicHands) {
  const [x, z] = sz.pos ?? []
  if (vehicle) {
    // Physics is in metres, but groundY and the walker's pos already use street units.
    return frame({
      scene: 'street',
      x: Number.isFinite(vehicle.x) ? vehicle.x / 5 : x,
      y: finite(vehicle.groundY, .061) + finite(vehicle.y) / 5,
      z: Number.isFinite(vehicle.z) ? vehicle.z / 5 : z,
      yaw: finite(vehicle.yaw, sz.yaw),
      ...appearance(sz), pose: poseNames.indexOf('drive'), car: carCode(vehicle),
    })
  }
  if (sz.ride) return frame({scene:'away', x, z, yaw:sz.yaw, ...appearance(sz)})
  const bike = sz.cycle
  if (bike && typeof bike === 'object') {
    // Both hands grip the bars. Reuse the vacant left slot for one of
    // three dock colours, without forwarding hands, dock IDs or motion data.
    return frame({
      scene: 'street', x, y: finite(sz.y, finite(sz.surface, .075)), z,
      yaw: sz.yaw, pitch: sz.pitch, ...appearance(sz),
      pose: sz.running ? 2 : sz.moving ? 1 : 0,
      gesture: finite(bike.lift) > 0 ? cycleTags.lift : cycleTags.ride,
      left: index(bike.color, 2),
    })
  }
  return frame({
    scene: 'street',
    x, y: finite(sz.y, finite(sz.surface, .075) + finite(sz.motion?.height)), z,
    yaw: sz.yaw, pitch: sz.pitch,
    ...appearance(sz), ...footFields(sz, publicHands),
  })
}

export function roofPose(player, style, publicHands) {
  const {x, y, z, yaw, pitch, keys, seat} = player
  const moving = !style?.panel && typeof keys?.has === 'function' && (
    keys.has('KeyW') !== keys.has('KeyS') || keys.has('KeyA') !== keys.has('KeyD')
  )
  // seat holds the return point. The current seated coordinates stay on player.
  return frame({
    scene: 'roof', x, y, z,
    // Terrace camera faces (sin(yaw), -cos(yaw)). Avatar forward is +Z.
    yaw: Math.PI - finite(yaw), pitch,
    ...appearance(style), ...footFields({moving}, publicHands, seat),
  })
}

export function blendPose(from, to, alpha) {
  const next = frame(to)
  if (!from || from.scene !== next.scene || next.scene === 'away' || from.car !== next.car) return next
  const prev = frame(from)
  if (cycling(prev) !== cycling(next)) return next
  const dx = next.x - prev.x, dy = next.y - prev.y, dz = next.z - prev.z
  // Snap beyond 10 m on the road or 4 m on the terrace, including vertical jumps.
  if (Math.hypot(dx, dy, dz) > (next.scene === 'roof' ? 4 : 2)) return next
  const t = limit(alpha, 0, 1)
  if (t === 1) return next
  next.x = prev.x + dx * t
  next.y = prev.y + dy * t
  next.z = prev.z + dz * t
  next.yaw = wrap(prev.yaw + wrap(next.yaw - prev.yaw) * t)
  next.pitch = prev.pitch + (next.pitch - prev.pitch) * t
  return next
}
