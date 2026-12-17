import { XMIN, XMAX, ZMIN, ZMAX } from '../../../maps/streetGrid.js'
import { avenueHeight } from '../../avenue/axis.js'
import { streetCars } from '../../avenue/streetFleet.js'
import { serviceVehicle } from '../../carCondition.js'
import { roadSession } from '../../motoring/roadSession.js'
import { isRestricted, restoreLaw } from '../../order/law.js'

// Mirror Vehicle → SzDrive's simulation order in a single Node worker. Only
// storage, the keyboard listener host and the clock are replaced. Leave the
// street geometry, powertrain, contact callbacks and wallet writes intact.
export const dt = 1 / 60
export const stop = { brake: 1, hold: true }
export const fleet = streetCars('gpt-emira')
const bounds = {
  xmin: (XMIN + 4) * 5, xmax: (XMAX - 4) * 5,
  zmin: (ZMIN + 4) * 5, zmax: (ZMAX - 4) * 5,
}

function replace(name, value) {
  const before = Object.getOwnPropertyDescriptor(globalThis, name)
  Object.defineProperty(globalThis, name, { configurable: true, value })
  return () => {
    if (before) Object.defineProperty(globalThis, name, before)
    else delete globalThis[name]
  }
}

export async function streetRig(t) {
  const memory = new Map()
  const restoreStorage = replace('localStorage', {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
  })
  let cleanup
  t.after(() => {
    try { cleanup?.() } finally { restoreStorage() }
  })
  const events = new EventTarget()
  const restore = replace('addEventListener', events.addEventListener.bind(events))
  let physics
  try { physics = await import('../../../drive/physics.js') } finally { restore() }
  const { drive } = await import('../../../drive/store.js')
  const { hitPlayer } = await import('../../contact.js')
  const { recordOffense } = await import('../../order/authority.js')
  const { set, getState, saveNow } = await import('../../store.js')
  const previous = { ...drive }
  let now = 2000
  t.mock.method(performance, 'now', () => now)
  t.mock.method(Date, 'now', () => 1_800_000_000_000 + Math.round(now))
  const session = roadSession(hit, recordOffense)
  const impacts = []
  cleanup = () => {
    session.switchTo(null)
    Object.assign(drive, previous)
    saveNow()
  }

  function reset() {
    session.switchTo(null)
    impacts.length = 0
    set({ day: 1, minute: 600, hp: 100, money: 1000, spent: 0,
      ledger: [], law: restoreLaw(null), toast: null })
  }
  reset()

  function hit(details) {
    // roadSession reuses its scratch object for static contacts.
    impacts.push({ ...details, at: now })
    return hitPlayer(details)
  }
  function board(v) {
    session.switchTo(v)
    v.driving = true
    Object.assign(drive, { mode: 'drive', vehicle: v, vehicles: [v] })
  }
  function place({ x, z, yaw, model = fleet.find(b => b.id === 'gpt-992-gt3').model }, speed = 0) {
    const v = physics.createVehicleState(model, 'car', x * 5, z * 5, yaw)
    Object.assign(v, { _px: v.x, _pz: v.z, _pyaw: yaw, bound: bounds, speed,
      vx: speed * Math.sin(yaw), vz: speed * Math.cos(yaw), groundY: avenueHeight(x, z) || .061 })
    board(v)
    return v
  }
  function step(input = null, obstacles = []) {
    const v = drive.vehicle
    now += dt * 1000
    v.paused = isRestricted(getState())
    v.driving = !v.paused
    v.controls = input
    if (!v.paused && !(v.hitStopUntil > now)) physics.stepVehicle(v, dt, obstacles)
    if (v.condition < 100) serviceVehicle(v, now, true)
    session.advance(v, dt, getState(), now)
    return session.sample
  }
  function run(frames, input, obstacles) {
    for (let i = 0; i < frames; i++) step(input, obstacles)
  }
  function park(v, milliseconds) {
    session.switchTo(null)
    Object.assign(drive, { vehicle: null, mode: 'walk' })
    v.driving = false
    serviceVehicle(v, now, false)
    now += milliseconds
    serviceVehicle(v, now, false)
  }
  return { step, run, place, board, park, session, impacts, hit, state: getState, reset }
}
