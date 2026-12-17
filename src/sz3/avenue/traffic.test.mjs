// Run with: node --test src/sz3/avenue/traffic.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDGE, END, START, SHELTERS, STOPS, signalAt, laneAt, onAvenue, roadZ } from './axis.js'
import { QUEUE_GAP, STOP_GAP, TYPES, clearObstacles, createFlow, stepFlow, trafficPose, yieldAt } from './trafficFlow.js'
import { fleetShape } from './fleetShapes.js'
import { advanceTraffic, bindTraffic, blockedByTraffic, createContacts, ejectFromTraffic } from './mobileCollision.js'

test('双向车道、行驶方向及车型尺寸一致，轮胎与路面接触', () => {
  const flow = createFlow(STOPS, signalAt)
  assert.equal(flow.lanes.length, 8)
  for (const { cars, dir, lane } of flow.lanes) {
    for (const car of cars) {
      if (car.kind === 'bus') assert.equal(lane, 3)
      const p = trafficPose(car, dir, lane, {})
      assert.ok(onAvenue(p.x, p.z) && Math.sin(p.yaw) * dir > 0.9)
    }
  }
  for (const [name, dims] of Object.entries(TYPES)) {
    for (const detail of [true, false]) {
      const g = fleetShape(name, detail)
      g.computeBoundingBox()
      const { min, max } = g.boundingBox
      assert.ok(Math.abs(min.y) < 0.001)
      // Float32 positions can round the two end points inwards by one ULP.
      assert.ok(max.z - min.z >= dims.length - 2 ** -21 && max.z - min.z < dims.length + 0.45)
      assert.ok(g.index.count / 3 < (detail ? 2600 : 700))
      for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite))
      g.dispose()
    }
  }
})

test('全路段连续运行 126 秒，不追尾、不越线、不穿过关闭的路口', () => {
  const flow = createFlow(STOPS, signalAt)
  const dt = 0.06
  const queues = new Set(), crossings = new Set()
  let wraps = 0
  for (let tick = 1; tick <= 2100; tick++) {
    const t = tick * dt
    stepFlow(flow, t, dt)
    for (const { cars, dir } of flow.lanes) {
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i], lead = cars[i + 1] || cars[0]
        let gap = (lead.x - car.x) * dir
        if (gap < 0) gap += END - START
        if (!(gap - car.half - lead.half >= QUEUE_GAP - 1e-6)) assert.fail('同车道间距不足')
        if (!(car.v >= 0 && car.v <= car.cruise && car.x >= START && car.x <= END)) assert.fail('车辆越界')
        const old = car.x - dir * car.v * dt
        if (old > END || old < START) wraps++
        for (const s of STOPS) {
          const d = (s.x - car.x) * dir - s.half - STOP_GAP - car.half
          if (d < -1e-6 && d + car.v * dt >= -1e-6) {
            assert.equal(signalAt(s, t), 'green', s.name)
            crossings.add(s.name)
          }
          if (Math.abs(d) < 0.001 && car.v < 0.001 && car.brake > 0.9) queues.add(s.name)
        }
      }
    }
  }
  assert.ok(wraps > 0)
  assert.equal(queues.size, STOPS.length)
  assert.equal(crossings.size, STOPS.length)
})

test('公交两向对齐站亭，开门 5–8 秒后关门离站', () => {
  for (const dir of [-1, 1]) {
    const flow = createFlow([], signalAt)
    const row = flow.lanes.find(r => r.dir === dir && r.lane === 3)
    const bus = row.cars.find(c => c.kind === 'bus')
    const next = row.cars.find(c => c.kind !== 'bus')
    const target = SHELTERS[2][0] + dir * 2
    bus.x = target - dir * 11
    next.x = target + dir * 48
    row.cars = [bus, next]
    flow.lanes = [row]
    let opened = 0
    for (let i = 1; i <= 460; i++) {
      stepFlow(flow, i * 0.05, 0.05)
      if (bus.door > 0) {
        assert.ok(Math.abs(bus.x - target) < 0.004 && bus.v < 0.001)
        const p = trafficPose(bus, dir, 3, {})
        const toKerb = EDGE - Math.abs(p.z - roadZ(p.x, dir)) - TYPES.bus.width / 10
        assert.ok(toKerb > 0.05 && toKerb < 0.14)
        opened += 0.05
      }
    }
    assert.ok(opened > 4.89 && opened < 8.1)
    assert.equal(bus.door, 0)
    assert.ok((bus.x - target) * dir > 3)
  }
})

test('乘客在站台边候车时，公交留出侧向距离并正常开门离站', () => {
  const flow = createFlow([], signalAt)
  const row = flow.lanes.find(r => r.dir === 1 && r.lane === 3)
  const bus = row.cars.find(c => c.kind === 'bus')
  const next = row.cars.find(c => c.kind !== 'bus')
  const p = laneAt(SHELTERS[4][0] + 2, 1, 3)
  const player = [p.x, p.z + 0.41]
  bus.x = p.x - 11
  next.x = p.x + 48
  row.cars = [bus, next]
  flow.lanes = [row]
  const contacts = createContacts()
  let opened = false
  for (let i = 1; i <= 450; i++) {
    advanceTraffic(flow, contacts, i * 0.05, 0.05, player, null, [], () => assert.fail('公交擦碰候车人'))
    if (bus.door > 0) {
      opened = true
      const pos = trafficPose(bus, 1, 3, {})
      assert.ok(player[1] - pos.z > TYPES.bus.width * 0.1 + 0.09)
    }
  }
  assert.ok(opened && bus.x > p.x + 2)
})

test('长时运行不会让东行外侧车道的公交全部扎堆', () => {
  const flow = createFlow(STOPS, signalAt)
  const row = flow.lanes.find(r => r.dir === 1 && r.lane === 3)
  flow.lanes = [row]
  for (let i = 1; i <= 14400; i++) stepFlow(flow, i * 0.25, 0.25)
  const { cars } = row
  for (let i = 0; i < cars.length; i++) {
    let d = (cars[i + 1] || cars[0]).x - cars[i].x
    if (d < 0) d += END - START
    assert.ok(d < 120, '运行一小时后不应出现 600 米以上的无车路段')
  }
})

test('玩家在车道内时排队等候，离开后恢复通行，卡帧不穿车', () => {
  const flow = createFlow([], signalAt)
  const row = flow.lanes.find(r => r.dir === -1 && r.lane === 2)
  const p = laneAt(-308, -1, 2)
  flow.lanes = [row]
  const [car, lead] = row.cars
  car.x = p.x + 10
  lead.x = p.x - 60
  row.cars = [car, lead]
  yieldAt(flow, p.x, p.z, 0.2, 0.5, p.yaw)
  for (let i = 1; i <= 50; i++) stepFlow(flow, i * 0.3, 0.3)
  assert.ok(car.x >= p.x + car.half + 0.81 && car.v < 0.01)
  clearObstacles(flow)
  for (let i = 51; i <= 80; i++) stepFlow(flow, i * 0.3, 0.3)
  assert.ok(car.x < p.x - 4)
})

function trafficTrial(dir = 1, distance = 12) {
  const flow = createFlow([], signalAt)
  const row = flow.lanes.find(r => r.dir === dir && r.lane === 2)
  const [car, lead] = row.cars.filter(c => c.kind === 'sedan')
  const p = laneAt(-108, dir, row.lane)
  car.x = p.x - dir * distance
  car.v = car.cruise = 3
  lead.x = p.x + dir * 70
  row.cars = [car, lead]
  flow.lanes = [row]
  const player = [p.x, p.z]
  const contacts = createContacts(), hits = []
  const report = info => hits.push(info)
  function tick(time, dt, v = null, height = 0) {
    advanceTraffic(flow, contacts, time, dt, player, v, v ? [v] : [], report, height)
  }
  return { flow, row, car, p, player, contacts, hits, tick }
}

test('步行不能穿过静止车体，脱困只校正实际穿透，跳过车顶不碰撞', () => {
  const { flow, p, player } = trafficTrial(1, 0)
  const unbind = bindTraffic(flow)
  try {
    assert.equal(blockedByTraffic(...player), true)
    assert.equal(blockedByTraffic(...player, 0.078, 0.45), false)
    assert.equal(ejectFromTraffic(player), true)
    assert.ok(Math.hypot(player[0] - p.x, player[1] - p.z) < 0.3)
    assert.equal(blockedByTraffic(...player), false)
    assert.equal(ejectFromTraffic(player), false)
  } finally { unbind() }
  assert.equal(blockedByTraffic(p.x, p.z), false)
})

test('突然横穿触发有方向的撞击和急刹，持续接触不会反复扣血', () => {
  for (const dir of [-1, 1]) {
    const { tick, hits, car, p, player } = trafficTrial(dir, 0.9)
    player[1] += dir * 0.37
    tick(0.05, 0.05)
    player[1] = p.z
    tick(0.15, 0.1)
    assert.equal(hits.length, 1)
    assert.ok(hits[0].vx * dir > 12 && hits[0].speed > 12 && !hits[0].driving)
    assert.ok(car.shock > 0 && car.brake === 1 && car.v === 0)
    for (let i = 4; i <= 80; i++) tick(i * 0.05, 0.05)
    assert.equal(hits.length, 1)
  }
})

test('远处行人会被让行，长时间不动可低速绕过，车辆不闪现', () => {
  const { tick, hits, car, p, row } = trafficTrial()
  let last = trafficPose(car, row.dir, row.lane, {})
  for (let i = 1; i <= 360; i++) {
    tick(i * 0.05, 0.05)
    const pos = trafficPose(car, row.dir, row.lane, {})
    assert.ok(Math.hypot(last.x - pos.x, last.z - pos.z) < 0.17)
    if (i === 120) assert.ok(car.x < p.x - 0.5 && car.v < 0.01)
    last = pos
  }
  assert.ok(car.x > p.x + 4)
  assert.equal(hits.length, 0)
})

test('玩家主动追尾时驾驶车辆减速、产生悬挂冲击并通知生命系统', () => {
  for (const dir of [-1, 1]) {
    const { tick, hits, car, p } = trafficTrial(dir, 0)
    car.v = 0
    car.holdUntil = 100
    const v = { x: (p.x - 2 * dir) * 5, z: p.z * 5, kind: 'car', vx: 28 * dir, vz: 0,
      speed: 28, yaw: p.yaw, impact: 0 }
    for (let i = 1; i <= 16; i++) {
      v.x += v.vx * 0.05; v.z += v.vz * 0.05
      tick(i * 0.05, 0.05, v)
    }
    assert.equal(hits.length, 1)
    assert.ok(hits[0].driving && hits[0].speed > 25)
    assert.ok(v.collided && v.impact > 0.5 && Math.abs(v.suspPitch) > 0.01)
    assert.ok(Math.abs(v.speed) < 4 && (p.x - v.x * 0.2) * dir > car.half)
  }
})

// Independent separating-axis check. Test the full footprints (including
// overhanging bus noses), not just lane centres or the simulation's own gaps.
function footprint(p, w, h) {
  return { ...p, w, h, sn: Math.sin(p.yaw), cs: Math.cos(p.yaw) }
}
function separated(a, b) {
  const x = a.x - b.x, z = a.z - b.z
  const c = Math.abs(a.sn * b.sn + a.cs * b.cs), s = Math.abs(a.sn * b.cs - a.cs * b.sn)
  return Math.abs(x * a.sn + z * a.cs) >= a.h + b.h * c + b.w * s ||
    Math.abs(x * b.sn + z * b.cs) >= b.h + a.h * c + a.w * s ||
    Math.abs(x * a.cs - z * a.sn) >= a.w + b.h * s + b.w * c ||
    Math.abs(x * b.cs - z * b.sn) >= b.w + a.h * s + a.w * c
}

test('横停车占用两条车道时，双向弯道均可交替绕过，车体不重叠', () => {
  for (const dir of [-1, 1]) {
    const flow = createFlow([], signalAt)
    const p = laneAt(-710, dir, 2.5)
    p.yaw += Math.PI / 2
    const parked = footprint(p, 0.205, 0.5)
    flow.lanes = flow.lanes.filter(row => row.dir === dir)
    // Park before the first wave of traffic arrives.
    for (const row of flow.lanes) row.cars = row.cars.filter(c => Math.abs(c.x - p.x) > 9)
    const passed = [0, 0, 0, 0]
    for (let i = 1; i <= 1100; i++) {
      const bodies = [parked]
      clearObstacles(flow)
      yieldAt(flow, p.x, p.z, parked.w, parked.h, p.yaw, 1)
      stepFlow(flow, i * 0.06, 0.06)
      for (const { cars, lane } of flow.lanes) for (const car of cars) {
        if (Math.abs(car.x - p.x) > 10) continue
        if ((car.x - p.x) * dir > 2 && (car.frameX - p.x) * dir <= 2) passed[lane]++
        const q = trafficPose(car, dir, lane, {})
        const body = footprint(q, TYPES[car.kind].width * car.scale * 0.1, car.half)
        for (const other of bodies) assert.ok(separated(body, other))
        bodies.push(body)
      }
    }
    assert.ok(passed.every(n => n >= 2), '每条车道都应保持通行')
  }
})
