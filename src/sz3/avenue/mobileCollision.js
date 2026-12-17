// Traffic bodies use world units (5 m/u). Player vehicle states use metres.
// Keep physical queries independent of render distance, current LOD and FPS.
import { START, END } from './axis.js'
import { TYPES, WALK_GAP, clearObstacles, stepFlow, trafficPose, yieldAt, yieldCrossing, approachCrossing } from './trafficFlow.js'
import { crossingCue, signalSnapshot } from './trafficSignals.js'

export const WALK_RADIUS = 0.078
const pose = {}, touch = {}
let active = null

export function readTrafficSignals() {
  if(!import.meta.env?.DEV || !active?.corridors) return []
  return active.corridors.flatMap(({flow})=>signalSnapshot(flow))
}
// Read-only in the current simulation step. Never retain a lane between scenes.
export function trafficLanes(){return active?.lanes ?? null}

export function bindTraffic(flow) {
  active = flow
  return () => { if (active === flow) active = null }
}

function nearRoad(x, z, road) {
  if (!road) return x > START - 3 && x < END + 3 && z > -229 && z < -45
  return x>road.west-3 && x<road.east+3 && z>road.zMin-2 && z<road.zMax+2
}

// A disc against a rotated vehicle, returning the shallowest outward normal.
// Handle a point inside the footprint as well (spawn, dismount, frame hitch).
function disc(dx, dz, radius, sn, cs, w, h) {
  const x = dx * cs - dz * sn, z = dx * sn + dz * cs
  const ax = Math.abs(x) - w, az = Math.abs(z) - h
  if (ax >= radius || az >= radius) return false
  let nx = 0, nz = 0, depth
  if (ax > 0 || az > 0) {
    const a = Math.max(0, ax), b = Math.max(0, az)
    const d = Math.sqrt(a * a + b * b)
    if (d >= radius) return false
    nx = Math.sign(x) * a / d
    nz = Math.sign(z) * b / d
    depth = radius - d
  } else if (ax > az) {
    nx = x < 0 ? -1 : 1
    depth = radius - ax
  } else {
    nz = z < 0 ? -1 : 1
    depth = radius - az
  }
  touch.nx = nx * cs + nz * sn
  touch.nz = nz * cs - nx * sn
  touch.depth = depth
  return true
}

function query(x, z, r, push, foot) {
  if (!active) return false
  let found = false
  for (let i = 0; i < active.lanes.length; i++) {
    if (!nearRoad(x,z,active.lanes[i].road)) continue
    const { cars, dir, lane } = active.lanes[i]
    for (let j = 0; j < cars.length; j++) {
      const car = cars[j]
      if (Math.abs(x - car.x) > r + car.half + 0.32 || foot > TYPES[car.kind].height * car.scale * 0.2) continue
      const p = trafficPose(car, dir, lane, pose)
      const w = TYPES[car.kind].width * car.scale * 0.1
      if (!disc(x - p.x, z - p.z, r, Math.sin(p.yaw), Math.cos(p.yaw), w, car.half)) continue
      if (!push) return true
      found = true
      x += touch.nx * (touch.depth + 0.002)
      z += touch.nz * (touch.depth + 0.002)
    }
  }
  if (found && push) { push[0] = x; push[1] = z }
  return found
}

export function blockedByTraffic(x, z, r = WALK_RADIUS, foot = 0) {
  return query(x, z, r, null, foot)
}

// Only autopilot waits at a zebra. Vehicles already beyond their yield line
// need time to clear the first lane, especially when navigation starts here.
// A manual crossing always goes through normal swept collision and braking.
export function waitForCrossing([x,z],target) {
  const dz=target[1]-z
  if(!active || Math.abs(dz)<=Math.abs(target[0]-x)) return false
  const toward=Math.sign(dz)
  let checked=null,crossing=null
  for (const {road,cars,lane,dir} of active.lanes) {
    if(!road) continue
    if(checked!==road) {
      checked=road
      crossing=nearRoad(x,z,road)?road.crossingAt(x,z,1.15):null
      if(crossing===null) continue
      const flow=(active.routes??active.corridors)?.find(c=>c.flow.road===road)?.flow ?? active
      const cue=crossingCue(road,crossing,x,z,flow.time)
      const edge=toward>0?cue.north:cue.south
      if(cue.side && (cue.side===toward || (target[1]-edge)*toward<=0)) crossing=null
      else if(cue.side && flow.lights?.length && !cue.green) return true
    }
    if(crossing===null) continue
    const u=road.crossingX(crossing,dir,lane)
    const distance=(road.laneAt(u,dir,lane,pose).z-z)*toward
    if(distance<.37 || distance>Math.min(Math.abs(dz)+.15,2.45)) continue
    for(const car of cars) {
      const ahead=(u-car.x)*dir
      if(ahead<car.half+WALK_GAP-1e-6 && ahead> -car.half-.28) return true
    }
  }
  return false
}

// Player owns its position. Correct only actual overlap, never move a walking
// player to an arbitrary waypoint or a traffic vehicle to another lane.
export function ejectFromTraffic(position, r = WALK_RADIUS, foot = 0) {
  return query(position[0], position[1], r, position, foot)
}

export function createContacts() {
  return { ready: false, vehicle: null, x: 0, z: 0, nextHit: 0, best: {}, old: {} }
}

function rebound(v, hit, speed) {
  const { nx, nz } = hit
  const along = nx * v.vx + nz * v.vz
  const kick = Math.min(2.8, speed * 0.13)
  const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
  const fore = nx * fx + nz * fz, side = nx * fz - nz * fx
  const force = Math.min(1, speed / 13)
  v.vx = (v.vx - along * nx) * 0.51 + nx * kick
  v.vz = (v.vz - along * nz) * 0.51 + nz * kick
  v.speed = v.vx * fx + v.vz * fz
  v.collided = true
  v.impact = Math.max(v.impact || 0, force)
  if (v.kind === 'moto') {
    v.lean = side * force * 0.38
    v.wheelie = 0
    v.stoppie = force
  } else {
    v.suspPitch = -fore * force * 0.061
    v.suspRoll = -side * force * 0.073
  }
}

// Sweep the two bodies through the elapsed step. The five sample centres
// include both bumper caps. Keep the independent bus / traffic geometry.
// Motion is measured from the previous resolved point, excluding teleports.
export function resolveTraffic(flow, state, time, dt, position, vehicle, hitPlayer, foot = 0) {
  const x = vehicle ? vehicle.x * 0.2 : position[0]
  const z = vehicle ? vehicle.z * 0.2 : position[1]
  const continuous = state.ready && state.vehicle === vehicle && Math.abs(x - state.x) < 1.8 && Math.abs(z - state.z) < 1.8
  const dx = continuous ? x - state.x : 0, dz = continuous ? z - state.z : 0
  state.ready = true; state.vehicle = vehicle; state.x = x; state.z = z
  if (!nearRoad(x, z, flow.road)) return
  const bike = vehicle?.kind === 'moto'
  const r = !vehicle ? WALK_RADIUS : bike ? .095 : vehicle.spec?.width>0 ? vehicle.spec.width*.1 : .199
  const span = !vehicle ? 0 : bike ? .134 : vehicle.spec?.length>0 ? Math.max(0,vehicle.spec.length*.1-r) : .266
  const sx = vehicle ? Math.sin(vehicle.yaw) * span * .5 : 0
  const sz = vehicle ? Math.cos(vehicle.yaw) * span * .5 : 0
  const count = vehicle ? 2 : 0
  const actorDist = Math.sqrt(dx * dx + dz * dz)
  const best = state.best
  best.t = Infinity
  for (let i = 0; i < flow.lanes.length; i++) {
    const { cars, dir, lane } = flow.lanes[i]
    for (let j = 0; j < cars.length; j++) {
      const c = cars[j]
      if (Math.abs(x - c.x) > actorDist + c.half + 2 || (!vehicle && foot > TYPES[c.kind].height * c.scale * 0.2)) continue
      const p = trafficPose(c, dir, lane, pose)
      if (Math.abs(z - p.z) > actorDist + c.half + 1.65) continue
      const oldX = Math.abs(c.x - c.frameX) < 2 ? c.frameX : c.x
      const prev = trafficPose(c, dir, lane, state.old, oldX, c.frameShift)
      const carDX = p.x - prev.x, carDZ = p.z - prev.z
      const w = TYPES[c.kind].width * c.scale * 0.1
      const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw)
      const steps = Math.max(1, Math.ceil((actorDist + Math.abs(carDX) * 1.1 + Math.abs(carDZ)) / 0.087))
      for (let k = 0; k <= steps && k / steps <= best.t; k++) {
        const t = k / steps
        const rx = x - p.x - (dx - carDX) * (1 - t)
        const rz = z - p.z - (dz - carDZ) * (1 - t)
        for (let n = -count; n <= count; n++) {
          if (!disc(rx + sx * n, rz + sz * n, r, sn, cs, w, c.half)) continue
          if (t === best.t && touch.depth <= best.depth) continue
          best.t = t; best.depth = touch.depth
          best.car = c; best.nx = touch.nx; best.nz = touch.nz
          best.sn = sn; best.cs = cs; best.carDX = carDX
        }
      }
    }
  }
  if (best.t === Infinity) return
  const c = best.car
  const vx = best.sn * c.v * 5, vz = best.cs * c.v * 5
  const avx = vehicle ? vehicle.vx : dx * 5 / Math.max(dt, 1 / 240)
  const avz = vehicle ? vehicle.vz : dz * 5 / Math.max(dt, 1 / 240)
  const closing = (vx - avx) * best.nx + (vz - avz) * best.nz
  const speed = Math.hypot(vx - avx, vz - avz)
  const approaching = best.sn * best.nx + best.cs * best.nz
  if (approaching > 0) c.x -= best.carDX * (1 - best.t)
  const force = Math.min(1, Math.max(0, closing) / 13)
  const injury = closing > 0.44 && speed > 1.35 && (vehicle || c.v > 0.3)
  c.v = c.next = 0
  c.brake = 1
  c.shock = Math.max(c.shock || 0, force)
  c.holdUntil = Math.max(c.holdUntil || 0, time + (injury ? 1.72 : 0.38))
  if (vehicle) {
    const push = best.depth + 0.003
    state.x = x - dx * (1 - best.t) + best.nx * push
    state.z = z - dz * (1 - best.t) + best.nz * push
    vehicle.x = state.x * 5
    vehicle.z = state.z * 5
    if (closing > 0) rebound(vehicle, best, closing)
  }
  if (injury && time >= state.nextHit) {
    state.nextHit = time + 1.85
    hitPlayer({vx,vz,speed,closing:Math.max(0,closing),driving:!!vehicle,
      kind:'traffic',x,z,nx:best.nx,nz:best.nz,driverClosing:-(avx*best.nx+avz*best.nz)})
  }
  // Continuous contact cannot retrigger damage by simply holding throttle.
  state.nextHit = Math.max(state.nextHit, time + 0.48)
}

export function advanceTraffic(flow, contacts, time, dt, position, vehicle, vehicles, hitPlayer, foot = 0, route = null, people = []) {
  clearObstacles(flow)
  for(const p of people) yieldCrossing(flow,p.x,p.z)
  if (!vehicle && position) yieldAt(flow, position[0], position[1], WALK_RADIUS, WALK_RADIUS, 0, 0, true)
  if (!vehicle && position && route) approachCrossing(flow,position,route,time)
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i], bike = v.kind === 'moto'
    yieldAt(flow, v.x * 0.2, v.z * 0.2, bike ? 0.095 : 0.205, bike ? 0.232 : 0.5,
      v.yaw, i + 1, v === vehicle, v.vx, v.vz)
  }
  flow.prepareTraffic?.(flow,time,position,vehicle)
  stepFlow(flow, time, dt)
  if (position || vehicle) resolveTraffic(flow, contacts, time, dt, position, vehicle, hitPlayer, foot)
  else contacts.ready=false
}
