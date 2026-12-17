// Each corridor has independent queues, in world units (1 u = 5 m).
// A car's successor never changes, even across the map's wrap-around seam.
import { START as WEST, END as EAST, ROAD_Y, SHELTERS, laneAt, STOPS, roadZ, EDGE, LANE } from './axis.js'
import { makeTracks, trackObstacle } from './trafficBypass.js'
import { EXTRA_TYPES, chooseTrafficModel } from './trafficModels.js'
import { crossingCue } from './trafficSignals.js'
import { stopLine } from './signalTiming.js'
export const SHENNAN={
  id:'shennan', west:WEST, east:EAST, zMin:-229, zMax:-45, groundY:ROAD_Y,
  centres:[-1.5,-.5,.5,1.5].map(i=>LANE*i), radii:[.206,.206,.206,.262], edge:EDGE,
  counts:[132,138,144,150], speed:3.26, falloff:.235, laneAt, bus:true,
  crossingAt(x,z,pad=0) {
    for (const s of STOPS) {
      if(Math.abs(Math.abs(s.x-x)-s.half+.57)>.38) continue
      if(z>=roadZ(x,-1)-EDGE-.18-pad && z<=roadZ(x,1)+EDGE+.18+pad)
        return s.x+Math.sign(x-s.x)*(s.half-.57)
    }
    return null
  },
  crossingX:x=>x,
}
export const QUEUE_GAP = 0.34
export const STOP_GAP = 0.3
export const WALK_GAP = 0.72
const PULL_OVER = 0.147
const PLAYER_DECEL = 2.6 // 13 m/s² under full braking
const MERGE_SECONDS = 1.8
const MERGE_LIMIT = 0.55 // 2.75 m, short of a second lane

// Dimensions in metres. Rendering and bumper-to-bumper distances share these.
export const TYPES = {
  sedan: { length: 4.72, width: 1.84, height: 1.46, wheel: 0.338 },
  suv:   { length: 4.48, width: 1.88, height: 1.72, wheel: 0.362 },
  taxi:  { length: 4.66, width: 1.83, height: 1.58, wheel: 0.345 },
  bus:   { length: 10.8, width: 2.48, height: 3.2, wheel: 0.49 },
  ...EXTRA_TYPES,
}
const PAINT = {
  private: [0xf4f5f5, 0xd7e0e1, 0x384653, 0xf6f3eb, 0x1c2733, 0x6d8294, 0xc4cdd7, 0x922438,
    0xebf1f5, 0x305689, 0x263238, 0xb7c8c3, 0xa69b8b, 0xfafafa, 0xe4e7e7, 0x454c57],
  taxi: [0x008aca, 0x177fc1, 0x14ac99, 0x25afa1],
  bus: [0x07867b, 0x087bb3, 0x008a9b],
}

export function createFlow(stops, signalAt, road=SHENNAN) {
  let seed = road===SHENNAN ? 518000 : 518038
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // Independent stream. Adjusting the model mix must not reshuffle departure
  // times, stop spacing, buses, cruising speeds or random driver behaviour.
  let modelSeed=seed^0x4d6f6465
  const modelRoll=()=>(modelSeed=(Math.imul(modelSeed,1664525)+1013904223)>>>0)/4294967296
  const lights = stops.map(stop => ({ stop, close: false, closing: false }))
  const span=road.east-road.west
  const lanes = []
  for (const dir of [-1, 1]) {
    for (let lane = 0; lane < road.counts.length; lane++) {
      const cars = []
      const count = road.counts[lane]
      const spacing = span / count
      const phase = rand()
      const busOffset = Math.floor(rand() * 8)
      for (let i = 0; i < count; i++) {
        const bus = road.bus && lane === 3 && (i + busOffset) % 8 === 0
        const baseKind = bus ? 'bus' : rand() < 0.155 ? 'taxi' : rand() < 0.38 ? 'suv' : 'sedan'
        const palette = PAINT[baseKind] || PAINT.private
        const baseScale = bus || baseKind === 'taxi' ? 1 : 0.949 + rand() * 0.096
        const s = ((i + phase + (rand() - 0.5) * 0.58 + count) % count) * spacing
        const cruise = (road.speed - lane * road.falloff) * (0.94 + rand() * 0.12)
        const x = dir > 0 ? road.west + s : road.east - s
        const tint=palette[Math.floor(rand()*palette.length)], plate=Math.floor(rand()*16)
        const model=chooseTrafficModel({baseKind,lane,dir,index:i,road:road.id,roll:modelRoll()})
        const kind=model?.kind ?? baseKind, scale=model?.scale ?? baseScale
        cars.push({
          kind, scale, tint: model?.tint ?? tint,
          plate: model?.plate ?? plate, half: TYPES[kind].length * scale / 10,
          x, road,
          cruise, v: cruise, next: cruise, brake: 0, spin: 0, door: 0,
          served: -1, dwellStart: -1,
          frameX: x, frameShift: 0,
          shift: 0, turn: 0, pull: PULL_OVER, noticed: 0, shock: 0, holdUntil: 0,
          accel: bus ? 0.39 : 0.55 + rand() * 0.19,
          headway: bus ? 1.55 : 1.08 + rand() * 0.28,
        })
      }
      lanes.push({ dir, lane, cars, road, blocks: Array.from({ length: 8 }, () => ({})), used: 0, walks:[] })
    }
  }
  return { road,span,lights, lanes, signalAt, sample: {}, tracks: makeTracks(), time: 0, epoch: 0 }
}

// Only read the player and parked vehicles. Project the oriented footprint onto
// each lane once, outside the per-car loop. Reuse entries as obstructions move.
export function clearObstacles(flow) {
  flow.epoch++
  for (let k = 0; k < flow.lanes.length; k++) {
    flow.lanes[k].used = 0
    flow.lanes[k].walks.length=0
  }
}

// Pull the kerbside door close to the platform. Ease the bus back onto its
// lane over 35 m and orient the vehicle along that curve.
export function trafficPose(car, dir, lane, out, x = car.x, shift = car.shift) {
  const p = (car.road?.laneAt ?? laneAt)(x, dir, lane, out)
  if (shift || car.turn) {
    p.z += dir * shift / Math.abs(Math.sin(p.yaw))
    p.yaw -= car.turn
  }
  if (car.kind !== 'bus') return p
  for (let i = 0; i < SHELTERS.length; i++) {
    const dx = x - (SHELTERS[i][0] + dir * 2)
    const t = Math.abs(dx) / 7
    if (t >= 1) continue
    const pull = Math.max(0, car.pull - Math.abs(shift))
    p.z += dir * pull * (1 - t * t * (3 - 2 * t))
    const slope = Math.cos(p.yaw) / Math.sin(p.yaw) - dir * pull * Math.sign(dx) * 6 * t * (1 - t) / 7
    p.yaw = Math.atan2(dir, dir * slope)
    break
  }
  return p
}

function reserveWalk(flow,walk) {
  for(const row of flow.lanes) {
    const u=flow.road.crossingX(walk,row.dir,row.lane)
    if(!row.walks.includes(u)) row.walks.push(u)
  }
}

// 路缘候灯不阻断绿灯车流。已进入横道的人始终有优先权，包括变灯后仍在清场的人。
export function yieldCrossing(flow,x,z) {
  const road=flow.road
  if(x<road.west || x>road.east || z<road.zMin || z>road.zMax) return false
  const walk=road.crossingAt(x,z)
  if(walk===null || crossingCue(road,walk,x,z,flow.time).side) return false
  reserveWalk(flow,walk)
  return true
}

export function yieldAt(flow, x, z, halfWidth, halfLength, yaw, id = -1, dynamic = false, vx = 0, vz = 0) {
  const road=flow.road
  if (x < road.west || x > road.east || z < road.zMin || z > road.zMax) return
  const walking=id===0 && dynamic && yieldCrossing(flow,x,z)
  // A driver waiting in traffic is still a leader, even after the parked
  // obstacle timeout. Only unattended vehicles and walkers can be bypassed.
  const driven = dynamic && id > 0
  const track = id < 0 || walking || driven ? null : trackObstacle(flow, id, x, z, halfWidth, halfLength, yaw)
  for (let i = 0; i < flow.lanes.length; i++) {
    const row = flow.lanes[i]
    const p = road.laneAt(x, row.dir, row.lane, flow.sample)
    const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw)
    const across = (x - p.x) * cs - (z - p.z) * sn
    const side = Math.abs(Math.sin(p.yaw - yaw)), aligned = Math.abs(Math.cos(p.yaw - yaw))
    let margin = 0.285
    if (road.bus && row.lane === 3 && across < 0) {
      for (let j = 0; j < SHELTERS.length; j++) {
        if (Math.abs(x - SHELTERS[j][0] - row.dir * 2) < 7) margin += PULL_OVER
      }
    }
    const index = (row.dir > 0 ? 4 : 0) + row.lane
    const offset = track?.offsets[index] || 0
    const pair = track?.peer[index] ?? -1
    const width = halfWidth * aligned + halfLength * side
    // Only look into the adjacent lane when the driver is actually moving
    // toward it. Parallel traffic should see no extra vehicle width.
    const lateral = driven ? (vx * cs - vz * sn) * 0.2 : 0
    const merge = across * lateral < 0 ? Math.min(MERGE_LIMIT, Math.abs(lateral) * MERGE_SECONDS) : 0
    if (!offset && pair < 0 && Math.abs(across) > width + margin + merge) continue
    const along = (x - p.x) * sn + (z - p.z) * cs
    const block = row.blocks[row.used] ?? (row.blocks[row.used] = {})
    block.x = p.x + along * sn
    block.radius = halfLength * aligned + halfWidth * side + 0.32
    block.across = across
    block.width = width
    block.kerb = margin > 0.285
    block.shift = offset
    block.owner = pair < 0 ? null : track.owner[row.dir > 0 ? 1 : 0]
    block.trackX = x
    block.dynamic = dynamic
    block.driven = driven
    block.merge = merge
    block.speed = Math.max(0, (vx * sn + vz * cs) * 0.2)
    row.used++
  }
}

// 带路时可见行人已朝横道走近，司机提前收油。只预告下一段已确认的横道，
// 不绕过正常的车体碰撞，也不会在任意横穿时强制停车。
export function approachCrossing(flow,position,route,time=flow.time) {
  const [x,z]=position, road=flow.road
  if(!route || x<road.west-3 || x>road.east+3 || z<road.zMin-3 || z>road.zMax+3) return
  const p=route.path[route.index]
  if(!p) return
  // The next point can be on the *far* footpath on a wide crossing. Keep
  // the reservation across that waypoint change before the first lane.
  let crossing=road.crossingAt(x,z,1.15)
  if(crossing===null && (x-p[0])**2+(z-p[1])**2<=3.8**2)
    crossing=road.crossingAt(p[0],p[1],1.15)
  if(crossing===null) return
  const cue=crossingCue(road,crossing,x,z,time)
  const edge=cue.side<0?cue.north:cue.south
  if(cue.side && (!cue.green || (p[1]-edge)*cue.side>=0)) return
  reserveWalk(flow,crossing)
}

// Centre the bus on the same shelter as the pavement. Keep the queue behind
// until the doors have closed. "served" prevents reopening before departure.
function busBarrier(car, dir, t) {
  for (let j = 0; j < SHELTERS.length; j++) {
    const d = (SHELTERS[j][0] + dir * 2 - car.x) * dir
    if (d < -0.001 || d > 12 || j === car.served) continue
    if (d > 0.003 || car.v > 0.05) return d
    if (car.dwellStart < 0) car.dwellStart = t
    const elapsed = t - car.dwellStart, remain = 5 + car.plate % 4 - elapsed
    if (remain > 0) {
      car.door = Math.min(1, elapsed * 2, remain * 2)
      return 0
    }
    car.served = j
    car.dwellStart = -1
    car.door = 0
  }
  return Infinity
}

// A bus approaching the previous service slows down to restore its headway.
// Without this, repeated red lights bunch the buses together on long sessions.
function busCruise(cars, i, dir, span) {
  const bus = cars[i]
  for (let n = 1; n < cars.length; n++) {
    const next = cars[(i + n) % cars.length]
    if (next.kind !== 'bus') continue
    let headway = (next.x - bus.x) * dir
    if (headway < 0) headway += span
    return Math.min(bus.cruise, 1.82 + 0.0071 * headway)
  }
  return bus.cruise
}

function advanceLane(row, flow, t, dt, first) {
  const { lights, signalAt } = flow
  const { cars, dir, blocks, used } = row
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i], lead = cars[i + 1] || cars[0]
    if (first) { car.frameX = car.x; car.frameShift = car.shift }
    let gap = (lead.x - car.x) * dir
    if (gap < 0) gap += flow.span
    gap = Math.max(0, gap - car.half - lead.half - QUEUE_GAP)
    // Maintain a time headway, while leaving room for a braking leader.
    const bus = car.kind === 'bus'
    const decel = bus ? 0.64 : 0.83
    const emergency = bus ? 1.19 : 1.57
    const dv = decel * dt
    let target = Math.min(bus ? busCruise(cars, i, dir, flow.span) : car.cruise, gap / car.headway,
      Math.sqrt(dv * dv + lead.v * lead.v * decel / 0.83 + 2 * decel * gap) - dv)
    let barrier = bus ? busBarrier(car, dir, t) : Infinity
    for(let j=0;j<row.walks.length;j++) {
      const distance=(row.walks[j]-car.x)*dir-car.half-WALK_GAP
      // At rest the bumper can be a fraction of a millimetre past the nominal
      // line due to rounding. Keep the crossing reserved until the walker leaves.
      if(distance>=-1e-6 && distance<14) barrier=Math.min(barrier,Math.max(0,distance))
    }
    for (let j = 0; j < lights.length; j++) {
      const { close, closing, stop } = lights[j]
      if (!close && !closing) continue
      // 以实线判定是否已入路口。预留停车距离内仍须停车，不能因卡帧越线。
      const remaining=(stopLine(stop,dir)-car.x)*dir-car.half
      if(remaining < -1e-7 || remaining>12+STOP_GAP) continue
      const d=Math.max(0,remaining-STOP_GAP)
      if(d>=barrier) continue
      if(close || remaining>car.v*3 || signalAt(stop,t+remaining/Math.max(.01,car.v))!=='green') barrier=d
    }
    // A visible vehicle is a queue leader. Keep the separate perception
    // delay for pedestrians stepping into the path of moving traffic.
    let brake = decel
    let dynamicGap = Infinity, ahead = 0, steer = 0, passing = false, kerbFree = true
    for (let j = 0; j < used; j++) {
      const b = blocks[j]
      const d = (b.x - car.x) * dir
      if (d > 14 || d < -10) continue
      // A waiting passenger or parked vehicle can occupy the pull-in without
      // blocking the running lane. Approach the stop straight in this case.
      const pull = bus && b.kerb ? Math.max(0, car.pull - Math.abs(car.shift)) : 0
      if (b.kerb) kerbFree = false
      const clear = Math.abs(b.across + car.shift + pull) - b.width - TYPES[car.kind].width * car.scale * 0.1
      if (b.owner && b.owner !== car && (b.trackX - car.x) * dir > -1.85) {
        barrier = Math.min(barrier, (b.trackX - car.x) * dir - car.half - 8.7)
        continue
      }
      if ((b.shift || b.owner) && Math.abs(d) < 10) {
        const k = Math.min(1, (10 - Math.abs(d)) / 7)
        steer = b.shift * k * k * (3 - 2 * k)
        passing = true
        target = Math.min(target, 1.22)
        if (clear > 0.038) continue
      }
      if (d < 0) continue
      const dist = d - b.radius - car.half
      if (b.driven) {
        if (clear >= 0.054 + b.merge) continue
        // Plan for a full stop by the leader, including its shorter stopping
        // distance. A late cut-in can still exceed the available tyre grip.
        // End the exponential headway approach within 2 cm of the intended
        // gap. The same limited braking step still brings the car to rest.
        const room = dist < 0.004 ? 0 : dist
        const stopping = room + b.speed * b.speed / (2 * PLAYER_DECEL)
        target = Math.min(target, room / car.headway, Math.sqrt(dv * dv + 2 * decel * stopping) - dv)
        const required = car.v * car.v / (2 * Math.max(0.001, stopping))
        brake = Math.max(brake, Math.min(emergency, required))
        continue
      }
      if (!b.dynamic) {
        if (clear < 0.054) barrier = Math.min(barrier, dist)
        continue
      }
      if (dist > 3 + car.v * 1.1 + car.v * car.v / (2 * decel)) continue
      if (!passing && car.noticed > 0.29 && Math.abs(b.across) > 0.06 && !bus) {
        steer = Math.sign(b.across) * 0.083
      }
      if (clear < 0.054 && dist < dynamicGap) {
        dynamicGap = dist
        ahead = b.speed
      }
    }
    if (bus) car.pull = Math.min(PULL_OVER, Math.max(0, car.pull + (kerbFree ? 0.14 : -0.14) * dt))
    if (steer || car.shift || car.turn) {
      const limit = (0.14 + Math.min(1.1, car.v) * 0.16) * dt
      const delta = Math.max(-limit, Math.min(limit, steer - car.shift))
      car.shift += delta
      car.turn += (Math.sign(delta) * Math.min(bus ? 0.036 : 0.085, Math.abs(delta) / dt) - car.turn) * dt * 7
      if (Math.abs(car.turn) < 0.0001) car.turn = 0
    }
    if (dynamicGap < Infinity) {
      car.noticed += dt
      if (car.v < 0.16 || car.noticed >= 0.39 + (car.plate % 5) * 0.075) {
        const room = Math.max(0, dynamicGap)
        if (car.v * car.v - ahead * ahead > 2.1 * decel * room) brake = emergency
        const drop = brake * dt
        target = Math.min(target, Math.sqrt(drop * drop + ahead * ahead + 2 * brake * room) - drop)
      }
    } else car.noticed = 0
    if (barrier < Infinity) {
      barrier = Math.max(0, barrier)
      target = Math.min(target, Math.sqrt(dv * dv + 2 * decel * barrier) - dv)
      gap = Math.min(gap, barrier)
    }
    // Only cap at other traffic and fixed stops. The moving actor can still
    // be reached during a late brake, and is handled by swept collision.
    const speed = Math.max(car.v - brake * dt, Math.min(target, car.v + car.accel * dt))
    car.next = car.holdUntil > t ? 0 : Math.min(speed, gap / dt)
    if (car.shock > 0) car.shock = Math.max(0, car.shock - dt * 2.1)
  }
  // Commit together so no car sees its predecessor from a different time step.
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i]
    const braking = car.next < 0.05 || car.next < car.v - 0.21 * dt
    car.brake = braking ? 1 : Math.max(0, car.brake - dt * 4)
    car.v = car.next
    car.spin = (car.spin + car.v * dt * 5 / (TYPES[car.kind].wheel * car.scale)) % (2 * Math.PI)
    car.x += car.v * dt * dir
    if (car.x > flow.road.east) car.x -= flow.span
    if (car.x < flow.road.west) car.x += flow.span
  }
}

export function stepFlow(flow, time, elapsed) {
  flow.time = time
  const span = Math.min(elapsed, 0.32)
  if (!(span > 0)) return
  const n = Math.ceil(span / 0.065)
  const dt = span / n
  for (let k = 0; k < n; k++) {
    const t = time - (n - 1 - k) * dt
    for (let j = 0; j < flow.lights.length; j++) {
      const l = flow.lights[j]
      // 绿灯开启落在子步中间时，不把整个子步都算成已放行。
      l.close = flow.signalAt(l.stop, t) !== 'green' || flow.signalAt(l.stop, t-dt) !== 'green'
      l.closing = !l.close && flow.signalAt(l.stop, t + 3) !== 'green'
    }
    for (let j = 0; j < flow.lanes.length; j++) advanceLane(flow.lanes[j], flow, t, dt, k === 0)
  }
}
