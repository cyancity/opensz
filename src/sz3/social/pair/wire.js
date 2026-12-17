import {XMIN, XMAX, ZMIN, ZMAX, BRIDGE_LIST} from '../../../maps/streetGrid.js'

export const ASK = 1, YES = 2, FRAME = 3, ACK = 4, END = 5
export const NEAR = 1, FAR = 2

// v1 follows pose.carNames, without the fallback for unknown models. Keep the
// wire independent of the garage, physics and any currently selected vehicle.
const cars = Object.freeze([
  null, 'city-hatch', 'city-crossover', 'gpt-evija', 'gpt-m4-f82', 'gpt-992-gt3',
  'gpt-964-rs', 'gpt-emira', 'gpt-aventador-svj', 'gpt-revuelto',
])
const kph = Object.freeze([0, 185, 217, 350, 250, 318, 260, 290, 351, 351])
const positive = n => Number.isSafeInteger(n) && n > 0
const known = n => positive(n) && n < cars.length
export const pairSpeed = car => known(car) ? kph[car] / 18 : 0 // u/s

export function pairCarCode(vehicle) {
  if (vehicle?.kind !== 'car') return 0
  const id = vehicle.model?.id ?? vehicle.id ?? vehicle.spec?.id
  const model = id === 'trial-central' ? 'city-crossover' : id === 'trial-mintian' ? 'city-hatch' : id
  const code = cars.indexOf(model)
  return code > 0 && (!vehicle.spec || vehicle.spec.id === model) ? code : 0
}

const bridges = Object.freeze(BRIDGE_LIST.map(({x, z, yaw, w, len, y}) =>
  Object.freeze({x, z, c:Math.cos(yaw), s:Math.sin(yaw), w, len, y})))

// useFleet reserves 4 u along the map edges. Only river bridges can lift
// a street car a full unit in one frame (see collision/fixtures).
export function pairPosition(x, y, z) {
  if (!Number.isFinite(x) || x < XMIN + 4 || x > XMAX - 4 ||
      !Number.isFinite(z) || z < ZMIN + 4 || z > ZMAX - 4 ||
      !Number.isFinite(y) || y < 0 || y > 1.2) return false
  return y <= .32 || bridges.some(b => Math.abs(y - b.y) <= .12 &&
    Math.abs((x-b.x)*b.s + (z-b.z)*b.c) <= b.len/2 + .001 &&
    Math.abs((x-b.x)*b.c - (z-b.z)*b.s) <= b.w/2 + .001)
}

// Read only own enumerable data properties. Never call incoming getters,
// iterators, coercion hooks or toJSON, including on the local loopback path.
function field(obj, key) {
  const p = Object.getOwnPropertyDescriptor(obj, key)
  return p?.enumerable && Object.hasOwn(p, 'value') ? p.value : undefined
}

function record(obj, size) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false
  const proto = Object.getPrototypeOf(obj)
  return (proto === Object.prototype || proto === null) && Reflect.ownKeys(obj).length === size
}

export function decodePairMessage(message) {
  if (!record(message, 2) || field(message, 'op') !== 'pair') return null
  return decodePair(field(message, 'value'))
}

// Three camera looks down local -Z, without roll. driveFocus aims half a
// horizontal arm beyond the car, .235 u above it. Test this ray, not car yaw:
// the driver may orbit freely even while reversing or against a wall.
function followsCar(dx, dy, dz, x, y, z, w) {
  const arm = Math.hypot(dx, dz)
  // driveFocus pivots at .33 u, up to 1.15 radians. Allow for impact kick,
  // lift above traffic and immediate wall clipping in either follow mode.
  if (arm < .369 || dy < .35 || dy > .38 + Math.tan(1.15) * arm ||
      Math.hypot(arm, dy - .33) > 3.35) return false
  const norm = x*x + y*y + z*z + w*w
  if (Math.abs(norm - 1) > .0001) return false
  const rightY = 2 * (x*y + z*w) / norm
  const upY = 1 - 2 * (x*x + z*z) / norm
  if (Math.abs(rightY) > .005 || upY <= 0) return false
  const fx = -2 * (x*z + w*y) / norm
  const fy = 2 * (w*x - y*z) / norm
  const fz = 2 * (x*x + y*y) / norm - 1
  const dot = -1.5 * (fx*dx + fz*dz) + fy * (.235 - dy)
  return dot >= .99996 * Math.hypot(1.5 * arm, .235 - dy)
}

const frameFields = Object.freeze([
  'op', 'id', 'born', 'nonce', 'seq', 'ms', 'car', 'x', 'y', 'z', 'yaw',
  'view', 'dx', 'dy', 'dz', 'qx', 'qy', 'qz', 'qw', 'fov',
])

// Also validate externally supplied decoded records before buffering them.
export function readPairFrame(frame) {
  if (!record(frame, frameFields.length)) return null
  const value = [1]
  for (const key of frameFields) {
    const n = field(frame, key)
    if (key === 'view') value.push(n === 'near' ? NEAR : n === 'far' ? FAR : 0)
    else value.push(n)
  }
  return decodePair(value)
}

// Input is the value array *after* JSON parsing. The outer transport still
// owns raw byte limits, sender identity, direction, ticket expiry and consent.
export function decodePair(value) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return null
  const length = value.length
  if (length !== 4 && length !== 5 && length !== 6 && length !== 21) return null
  if (Reflect.ownKeys(value).length !== length + 1) return null
  const data = []
  for (let i = 0; i < length; i++) {
    const n = field(value, i)
    if (!Number.isFinite(n)) return null
    data.push(n)
  }
  const [version, op, id, born, nonce, seq, ms, car, x, y, z, yaw, mode,
    dx, dy, dz, qx, qy, qz, qw, fov] = data
  if (version !== 1 || !positive(id) || !positive(born)) return null
  if (op === END && length === 4) return Object.freeze({op, id, born})
  if (!positive(nonce)) return null
  if (op === ASK && length === 5 && known(nonce)) return Object.freeze({op, id, born, car:nonce})
  if (op === YES && length === 5) return Object.freeze({op, id, born, nonce})
  if (!positive(seq)) return null
  if (op === ACK && length === 6) return Object.freeze({op, id, born, nonce, seq})
  if (op !== FRAME || length !== 21 || !Number.isSafeInteger(ms) || ms < 0 ||
      !known(car) || !pairPosition(x, y, z) || Math.abs(yaw) > Math.PI ||
      (mode !== NEAR && mode !== FAR) || fov < 40 || fov > 95 ||
      !followsCar(dx, dy, dz, qx, qy, qz, qw)) return null
  return Object.freeze({op, id, born, nonce, seq, ms, car, x, y, z, yaw,
    view:mode === NEAR ? 'near' : 'far', dx, dy, dz, qx, qy, qz, qw, fov})
}

// An existing driver's quick menu may hold this exact local car for one
// sample. The reference is never a packet field and cannot be supplied by a peer.
export const pairSuspended=(vehicle,held)=>!!vehicle.paused&&held!==vehicle

// Call after lookAt and responsiveFov. Unparented world camera; vehicle xyz
// in metres, groundY in u. ms is integer time since driver confirmation.
export function capturePairFrame(camera, vehicle, view, ticket, held) {
  const mode = view === 'near' ? NEAR : view === 'far' ? FAR : 0
  if (!mode || ticket?.scene !== 'street' || !known(ticket.car) ||
      pairCarCode(vehicle) !== ticket.car || pairSuspended(vehicle,held)) return null
  const {x, y, z, groundY, yaw} = vehicle
  const p = camera?.position, q = camera?.quaternion
  if (![x, y, z, groundY, yaw, p?.x, p?.y, p?.z].every(Number.isFinite) || !q) return null
  const cx = x / 5, cy = groundY + y / 5, cz = z / 5
  const {id, born, nonce, seq, ms, car} = ticket
  const value = [1, FRAME, id, born, nonce, seq, ms, car, cx, cy, cz,
    Math.atan2(Math.sin(yaw), Math.cos(yaw)), mode, p.x-cx, p.y-cy, p.z-cz,
    q.x, q.y, q.z, q.w, camera.fov]
  return decodePair(value) ? value : null
}
