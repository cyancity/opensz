import test, { after } from 'node:test'
import assert from 'node:assert/strict'

// 隔离真实存档，在导入城市状态前接管读写，结束时先清除定时保存。
const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true, value: { getItem: () => null, setItem() {} },
})
const { saveNow, set } = await import('../../store.js')
after(() => {
  try { saveNow() } finally {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else delete globalThis.localStorage
  }
})
const { street, sz, motion, rider, getState } = await import('./street.mjs')
const { places, station, touchesBike } = await import('../session.js')
const { pedestrianGround } = await import('../../avenue/walkSafety.js')
const { safeSpot, radius } = await import('../../collision/move.js')
const { bindPedestrians } = await import('../../avatar/crowdMotion.js')
const { gesturePose, startGesture } = await import('../../avatar/gestures.js')

const metres = (a, b) => 5 * Math.hypot(a[0] - b[0], a[1] - b[1])
const progress = d => 5 * ((sz.pos[0] - d.x) * Math.sin(d.yaw) + (sz.pos[1] - d.z) * Math.cos(d.yaw))

function approach(d, check, hz = 30) {
  // 从车头前方 4.25 m 步行回来，避免直接站在交互半径内。
  const start = [d.x + .85 * Math.sin(d.yaw), d.z + .85 * Math.cos(d.yaw)]
  street(start, d.yaw, io => {
    io.tick(2)
    assert.ok(metres(sz.pos, start) < .01, '起点被挪动')
    assert.notEqual(sz.nearVehicleState?.kind, 'bicycle', '起点已在取车范围内')
    io.key('KeyW')
    for (let i = 0; i < hz && progress(d) > 2; i++) io.tick()
    io.key('KeyW', false)
    io.tick(4)
    assert.ok(metres(sz.pos, start) > 1.5, '未走近车位')
    assert.equal(sz.nearVehicleState, d, '识别到错误的车位')
    check(io)
  }, hz)
}

function board(d, io, radial = false) {
  const bike = station(d), revision = rider.revision
  assert.ok(bike && sz.nearVehicleState === bike, '未提示可取当前单车')
  if (radial) {
    io.wheel.open()
    io.wheel.choose('cycle')
  } else io.tap('KeyF')
  io.tick()
  assert.ok(rider.active && rider.dock === d && station(d) === null, '未能取车或生成了重复单车')
  assert.ok(!rider.request && !rider.stopping && rider.revision === revision + 1, '取车请求残留或重复执行')
  assert.ok(metres(sz.pos, [bike.x, bike.z]) < .01 && rider.distance === 0, '取车位置或里程异常')
}

function walk(io, code, frames) {
  const from = [...sz.pos]
  io.key(code)
  io.tick(frames)
  io.key(code, false)
  return metres(from, sz.pos)
}

function canLeave(io) {
  assert.ok(!touchesBike(...sz.pos, radius), '归站时车身与玩家重叠')
  assert.ok(['KeyW', 'KeyA', 'KeyS', 'KeyD'].some(code => walk(io, code, 10) > .5),
    '下车后无法步行离开')
}

function ride(d, io, turn) {
  let distance = 0
  if (turn) io.key(turn)
  io.key('KeyW')
  for (let i = 0; i < io.hz * 4 && progress(d) < 5; i++) {
    if (turn && i === 22) io.key(turn, false)
    const from = [...sz.pos]
    io.tick()
    distance += metres(from, sz.pos)
    assert.ok(rider.active && !motion.air, '途中意外退出或腾空')
  }
  io.key('KeyW', false)
  assert.ok(progress(d) >= 5, '出站受阻，前行米数 ' + progress(d).toFixed(2))
  assert.ok(rider.speed > 2, '出站未正常加速')
  assert.ok(Math.abs(distance - rider.distance) < .05, '里程与实际位移不符')
}

function brakeAndBoard(d, io, radial = false) {
  if (radial) {
    io.wheel.open()
    io.wheel.choose('exit')
  } else io.tap('KeyF')
  for (let i = 0; i < io.hz * 2 && rider.active; i++) {
    const before = rider.speed
    io.tick()
    assert.ok(rider.speed >= 0 && rider.speed < before, '刹车期间未减速或反向移动')
    // 物理制动力上限 5 m/s²。只有末帧低于 0.05 m/s 才会直接下车。
    // 同一帧撞停并成功下车也必须报错，避免仅检查终值时漏掉撞墙。
    const limit = 5 / io.hz + (rider.active ? 0 : .05)
    assert.ok(before - rider.speed <= limit + 1e-8,
      '刹车突停，米每秒 ' + before.toFixed(3) + ' → ' + rider.speed.toFixed(3))
    if (rider.active) assert.ok(rider.stopping, '下车请求未持续制动')
  }
  assert.ok(!rider.active && !rider.stopping && !motion.air && rider.speed === 0, '未能停稳下车')
  assert.ok(pedestrianGround(...sz.pos) && metres(sz.pos, safeSpot(...sz.pos)) < .001, '下车处不可步行')
  assert.ok(!touchesBike(...sz.pos, radius), '下车与单车重叠')
  assert.ok(station(d) && station(d) !== d, '出站后缺少可就地锁车的空间')
  io.tick(2)
  board(d, io)
}

test('共享单车车位在运行时均可用，编号唯一', () => {
  assert.ok(places.length >= 35)
  assert.equal(new Set(places.map(d => d.id)).size, places.length)
  assert.ok(places.every(d => d.kind === 'bicycle' && station(d) === d))
})

for (const d of places) {
  const check = (name, fn, hz) => test(d.id + ' ' + name, () => approach(d, fn, hz))
  function straight(io) {
    board(d, io)
    ride(d, io)
    brakeAndBoard(d, io)
  }
  check('直行 5 m 后平稳刹停并重取', straight)
  if (/^bike-(investment|expo-d)-/.test(d.id)) {
    for (const fps of [15, 60]) check(fps + ' Hz 直行刹停', straight, fps)
  }

  const turn = d.id === 'bike-civic-bus-1' ? 'KeyD' : d.id === 'bike-investment-2' ? 'KeyA' : null
  if (turn) check('站亭旁起步打把再回正', io => {
    board(d, io)
    ride(d, io, turn)
    brakeAndBoard(d, io)
  })

  check('中键取车、暂停、抬轮及下车', io => {
    const { key, tick, wheel, tap } = io
    board(d, io, true)
    key('KeyW')
    for (let i = 0; i < io.hz * 2 && rider.speed < 2.4; i++) tick()
    const speed = rider.speed, from = [...sz.pos]
    wheel.open()
    tap('KeyF')
    tick(12)
    assert.ok(metres(sz.pos, from) === 0 && rider.speed === speed && !rider.stopping, '轮盘期间物理未暂停')
    wheel.choose('lift')
    tick(4)
    assert.ok(rider.lift > 0 && !rider.stopping, '抬轮未生效或 F 穿透')
    const prior = getState().toast
    tap('KeyE')
    tick()
    assert.ok(getState().toast !== prior && getState().toast?.text.includes('停车'), '骑行交互未提示先停车')
    assert.ok(!io.interactions() && !getState().panel && rider.active, '骑行交互穿透')
    brakeAndBoard(d, io, true)
  })

  check('原地下车可立即重取', io => {
    board(d, io)
    io.tap('KeyF')
    io.tick(3)
    assert.ok(!rider.active && !motion.air && !touchesBike(...sz.pos, radius), '原地停放异常')
    board(d, io)
  })

  for (const key of ['KeyA', 'KeyD']) {
    check(key + ' 转弯、手刹、倒推和下车', io => {
      board(d, io)
      io.key(key)
      io.key('KeyW')
      for (let i = 0; i < io.hz * 2 && rider.distance < 3.4; i++) io.tick()
      io.key(key, false)
      io.key('KeyW', false)
      io.key('Space')
      io.tick(io.hz)
      io.key('Space', false)
      assert.ok(rider.active && !motion.air && rider.speed === 0, '转弯制动失效')
      assert.ok(rider.distance > .5, '转弯无法起步')
      const reversed = walk(io, 'KeyS', io.hz)
      io.tap('KeyF')
      io.tick(io.hz)
      assert.ok(!rider.active && !rider.stopping, '转角无法下车')
      assert.ok(!touchesBike(...sz.pos, radius), '转角停放重叠')
      if (reversed < .25) canLeave(io)
      assert.ok(metres(sz.pos, safeSpot(...sz.pos)) < .001, '转角下车落点受阻')
    })
  }

  check('礼让行人、取消动作、地图不透传按键', io => {
    const { tap, tick, wheel } = io
    const release = bindPedestrians({ active: 1, walkers: [{ placed: true, x: d.x, z: d.z }] })
    try {
      tap('KeyF')
      tick()
      assert.ok(!rider.active && !rider.request, '行人占位仍上车')
    } finally { release() }

    set({ panel: 'map' })
    tap('KeyF')
    tick()
    set({ panel: null })
    tick()
    assert.ok(!rider.active && !rider.request, '地图内的 F 留到关闭后执行')

    // 动作面板只模拟选择回调，确认轮盘触发的事件与上车取消动作的顺序。
    let opened = false
    window.addEventListener('sz-gestures', () => { opened = true }, { once: true })
    wheel.open()
    wheel.choose('gesture')
    assert.ok(opened && startGesture('wave'), '动作面板未打开或无法挥手')
    board(d, io)
    assert.ok(!gesturePose.id, '上车没有打断动作')
    wheel.open()
    wheel.choose('map')
    assert.equal(getState().panel, 'map', '轮盘未打开地图')
    tap('KeyF')
    tick(2)
    set({ panel: null })
    tick()
    assert.ok(rider.active && !rider.stopping, '骑行时地图内 F 穿透')
    assert.ok(walk(io, 'KeyW', io.hz) > .5, '关闭地图后骑行卡死')
  })

  check('开始工作自动归还，不困住玩家', io => {
    board(d, io)
    set({ job: {} })
    io.tick()
    assert.ok(!rider.active && !rider.request && !rider.stopping && station(d) === d, '工作未中断骑行')
    set({ job: null })
    io.tick(2)
    canLeave(io)
  })
}

test('单车翘头完整交互：静止按 C 提示先骑起来，W+C 稳定 60°，加力不超 75°，空格立刻落', () => {
  const d = places.find(p => p.id === 'bike-expo-d-2') || places[0]
  approach(d, io => {
    board(d, io)
    io.tap('KeyC')
    io.tick()
    assert.equal(rider.lift, 0, '静止按 C 不应抬轮')
    assert.equal(getState().toast?.text, '先骑起来再按住 C 翘头')

    io.key('KeyW')
    io.tick(io.hz)
    assert.ok(rider.speed >= 4 / 3.6, '应已达到翘头速度门槛')
    io.key('KeyC')
    io.tick(io.hz * 2)
    const deg = rider.lift * 180 / Math.PI
    assert.ok(deg >= 56 && deg <= 60.5, `W+C 应稳定在约 60°，实测 ${deg.toFixed(1)}°`)

    io.key('ShiftLeft')
    io.tick(Math.round(io.hz * 0.7))
    const highDeg = rider.lift * 180 / Math.PI
    assert.ok(highDeg > 60 && highDeg <= 75.01, `加力应超 60° 且不超 75°，实测 ${highDeg.toFixed(1)}°`)
    io.key('ShiftLeft', false)
    io.key('KeyW', false)

    io.key('Space')
    io.tick(Math.ceil(io.hz * 0.2))
    assert.equal(rider.lift, 0, '按空格应立刻落下前轮')
    io.key('Space', false)
    io.key('KeyC', false)
  }, 60)
})
