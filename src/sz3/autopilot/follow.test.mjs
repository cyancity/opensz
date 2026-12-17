import test from 'node:test'
import assert from 'node:assert/strict'
import { createVehicleState, advanceVehicleFrame } from '../../drive/physics.js'
import { createFollower } from './follow.js'

// Fixtures in metres. Only the planner's public point format reaches the controller.
function plan(rows) {
  let distance = 0
  const points = rows.map(([x, z, limit = 60, extra], i) => {
    if (i) distance += Math.hypot(x - rows[i - 1][0], z - rows[i - 1][1])
    return Object.freeze({ x: x / 5, z: z / 5, s: distance, limit, ...extra })
  })
  return { points: Object.freeze(points), distance }
}

const cases = [['city-hatch', 15], ['gpt-992-gt3', 30], ['gpt-revuelto', 60],
  ['city-crossover', 90], ['gpt-m4-f82', 10]]

function bench(route, id, hz, sense = {}, x = 0, z = 0, yaw = 0, mode) {
  const v = createVehicleState({ id }, 'car', x, z, yaw)
  v.driving = true
  v.bound = 1000
  const follower = createFollower(route, { mode })
  let time = 0
  function tick() {
    const dt = 1 / hz
    const out = follower.step(v, dt, time, sense)
    const { throttle, brake, steer, hold, handbrake } = out.controls
    assert.ok(throttle >= 0 && throttle <= 1 && brake >= 0 && brake <= 1 && Math.abs(steer) <= 1)
    assert.ok(hold && !handbrake && !(throttle && brake))
    v.controls = out.controls
    advanceVehicleFrame(v, dt, [], state => {
      assert.ok(state.speed >= 0 && state.gear > 0 && !state.collided)
    }, time * 1000, time * 1000)
    time += dt
    return out
  }
  function drive(check, timeout = 55) {
    while (time < timeout) {
      const out = tick()
      assert.notEqual(out.status, 'lost', id + ' at ' + time + 's, ' + v.x + ',' + v.z)
      check?.(out, time)
      if (out.status === 'arrived') {
        const end = route.points.at(-1)
        assert.ok(Math.hypot(v.x - end.x * 5, v.z - end.z * 5) < .5)
        assert.equal(v.speed, 0)
        for (let i = 0; i < hz; i++) assert.equal(tick().status, 'arrived')
        assert.equal(v.speed, 0)
        return
      }
    }
    assert.fail(id + ' timed out at ' + v.x + ',' + v.z)
  }
  return { v, tick, drive }
}

test('跟车证据只对本次净距有效，信号灯优先，操控量不受影响', () => {
  const route = plan([[0,0],[12,0,60,{signal:'stop'}],[120,0]])
  const v = createVehicleState({id:'city-hatch'}, 'car', 0, 0, Math.PI/2)
  v.speed = 12
  const follower = createFollower(route)
  for (const [color,lead,status,expected] of [
    ['green',true,'yield',true],['green',false,'yield',false],
    ['red',true,'red',false],['yellow',true,'red',false],
  ]) {
    const signal = () => color
    const out = follower.step(v,1/60,0,{signal,clearance(...args){
      if (lead) args[4].following = true
      return 21
    }})
    const clean = createFollower(route).step(v,1/60,0,{signal,clearance:()=>21})
    assert.equal(out.status,status)
    assert.equal(out.following,expected)
    assert.deepEqual(out.controls,clean.controls)
    assert.equal(out.targetSpeed,clean.targetSpeed)
  }
})

test('straight, descending speed limit and final hold', () => {
  const route = plan([[0, 0, 60], [0, 125, 25], [0, 165, 25], [0, 215, 50]])
  for (const [id, hz] of cases) {
    const { v, drive } = bench(route, id, hz)
    let max = 0
    drive(() => {
      max = Math.max(max, v.speed * 3.6)
      assert.ok(v.speed * 3.6 <= (v.z < 125 ? 60 : 25))
    })
    assert.ok(max > 59)
  }
})

test('连续右灯不压低开阔直道巡航，80、60、30 分段提前减速', () => {
  const rows = Array.from({ length: 151 }, (_, i) =>
    [0, i * 4, i < 75 ? 80 : i < 115 ? 60 : 30, { turn: 1 }])
  const route = plan(rows)
  for (const [id, hz] of cases) for (const mode of [undefined, 'comfort']) {
    const { v, drive } = bench(route, id, hz, {}, 0, 0, 0, mode)
    let high = 0, city = 0
    drive(out => {
      const kph = v.speed * 3.6
      assert.ok(kph <= (v.z < 300 ? 80 : v.z < 460 ? 60 : 30), id+' '+v.z+' '+kph)
      if ((v.z >= 130 && v.z <= 235) || (v.z >= 310 && v.z <= 410)) {
        assert.equal(out.turn, 1)
        assert.equal(out.controls.brake, 0)
        assert.ok(kph > (v.z < 300 ? 79.5 : 59.5), id+' '+v.z+' '+kph)
        if (v.z < 300) high++
        else city++
      }
    }, 65)
    assert.ok(high > 4 * hz && city > 5 * hz)
  }
})

test('并线准备段亮灯仍按 60 巡航，同一盏灯下入弯按曲率减速', () => {
  const rows = Array.from({length: 51}, (_, i) => [0, i*4])
  for (let i = 1; i <= 16; i++) {
    const a = Math.PI*i/32
    rows.push([12*Math.cos(a)-12, 200+12*Math.sin(a)])
  }
  rows.push([-120,212])
  const marked = plan(rows.map(([x,z]) => [x,z,60,{turn:1}]))
  const plain = createFollower(plan(rows))
  const {v,tick} = bench(marked,'city-hatch',30)
  let straight = false, bend = false
  for (let i = 0; i < 900; i++) {
    const reference = plain.step(v,1/30,i/30,{})
    const out = tick()
    assert.equal(out.turn,1)
    assert.equal(out.targetSpeed,reference.targetSpeed)
    if (out.s > 100 && out.s < 140) {
      assert.ok(v.speed*3.6 > 59 && v.speed*3.6 <= 60)
      straight = true
    }
    if (out.s > 204) {
      assert.ok(out.targetSpeed > 9.8 && out.targetSpeed < 10.3 && v.speed < 10.5)
      bend = true
      break
    }
  }
  assert.ok(straight && bend)
})

test('默认积极起步更快，车型动力仍限制加速', () => {
  const route = plan([[0,0,60],[0,300,60]])
  function timeToCruise(id, mode) {
    const { v, tick } = bench(route, id, 30, {}, 0, 0, 0, mode)
    for (let i = 1; i <= 300; i++) {
      assert.equal(tick().controls.brake, 0)
      if (v.speed*3.6 > 59.5) return i/30
    }
    assert.fail('未达到巡航速度')
  }
  const fast = timeToCruise('gpt-992-gt3')
  const hatch = timeToCruise('city-hatch')
  const smooth = timeToCruise('gpt-992-gt3', 'comfort')
  assert.ok(fast > 1.7 && fast < 2.1 && hatch > fast && hatch < 6 && smooth > 6)
})

test('实时标牌、路线、故障和车型上限取低值，无标牌沿用路线', () => {
  const route = plan([[0,0,80],[0,400,80]])
  const v = createVehicleState({id:'city-hatch'}, 'car', 0, 0, 0)
  for (const [limitKmh,condition,top,expected] of [
    [0,100,45,80], [90,100,45,80], [60,100,45,60], [80,25,45,40], [80,100,15,54],
  ]) {
    const state = { ...v, limitKmh, condition, spec: { ...v.spec, top } }
    const out = createFollower(route).step(state, 1/30, 0, {})
    assert.ok(out.targetSpeed*3.6 > expected-.2 && out.targetSpeed*3.6 <= expected)
  }
})

test('细采样缓弯依曲率降速，未打灯也不以 80 进弯', () => {
  const rows = [[0,0,80],[0,150,80]]
  for (let i = 1; i <= 150; i++) {
    const a = i / 100
    rows.push([40 * Math.cos(a) - 40, 150 + 40 * Math.sin(a), 80])
  }
  const { v, drive } = bench(plan(rows), 'gpt-992-gt3', 60)
  let samples = 0
  drive(out => {
    if (out.s < 150 || out.s > 185) return
    assert.ok(v.speed > 19 && v.speed < 21)
    assert.ok(Math.abs(Math.hypot(v.x + 40, v.z - 150) - 40) < 1)
    samples++
  })
  assert.ok(samples > 60)
})

test('密集右转标记覆盖出弯直道，弯内受控，出弯及时恢复巡航', () => {
  const rows = [[0, 0], [0, 120]]
  for (let i = 1; i <= 16; i++) {
    const a = Math.PI * i / 32
    rows.push([8 * Math.cos(a) - 8, 120 + 8 * Math.sin(a)])
  }
  for (let i = 1; i <= 48; i++) rows.push([-8 - 4 * i, 128])
  const route = plan(rows.map(([x,z]) => [x,z,60,{ turn: 1 }]))
  for (const [id, hz] of cases) {
    const { v, drive } = bench(route, id, hz)
    let recovered = false
    drive(out => {
      if (v.z >= 120 && v.x > -8) {
        assert.ok(v.speed < Math.sqrt(.85 * v.spec.stopAccel * 8) + .2)
        assert.ok(Math.abs(Math.hypot(v.x + 8, v.z - 120) - 8) < 1)
      }
      if (v.x < -12 && v.x > -120) {
        assert.equal(out.turn, 1)
        assert.equal(out.controls.brake, 0)
        if (v.x > -58 && v.speed * 3.6 > 59) recovered = true
      }
    })
    assert.ok(recovered, id)
  }
})

test('队尾小幅晃动不反复松刹起步，净距打开立即跟进', () => {
  let gap = 2
  const { tick, v } = bench(plan([[0,0],[0,150]]), 'city-hatch', 15, { clearance: () => gap })
  for (gap of [2, 2.4, 2.05, 2.55, 2.15]) {
    const out = tick()
    assert.equal(out.status, 'yield')
    assert.equal(out.controls.brake, 1)
    assert.equal(v.speed, 0)
  }
  gap = 5
  assert.ok(tick().controls.throttle > 0)
})

test('两种模式从 80 巡航遇红灯或障碍停车，危险解除后恢复', () => {
  for (const mode of ['active', 'comfort']) for (const red of [true, false]) {
    const route = plan([[0,0,80],[0,260,80,red ? {signal:'line'} : {}],[0,500,80]])
    let clear = false, stopped = 0, peak = 0
    const { v, drive } = bench(route, 'gpt-evija', 10, {
      signal: () => clear ? 'green' : 'red',
      clearance(state, points, s, reach) {
        const gap = 260 - s - state.spec.length / 2
        return !red && !clear && gap < reach ? gap : Infinity
      },
    }, 0, 0, 0, mode)
    drive(out => {
      if (clear) return
      peak = Math.max(peak, v.speed * 3.6)
      const margin = 260 - v.z - v.spec.length / 2
      assert.ok(margin > (red ? 0 : 1))
      if (!v.speed) {
        assert.equal(out.status, red ? 'red' : 'yield')
        assert.ok(margin < (red ? 2 : 3))
        if (++stopped === 15) clear = true
      }
    })
    assert.ok(clear && peak > 79.5 && peak <= 80)
  }
})

test('both turn directions, early indicator, corner speed and tracking', () => {
  const rows = [[0, 0], [0, 70, 50, { turn: -1 }]]
  for (let i = 1; i <= 8; i++) {
    const a = Math.PI * i / 16
    rows.push([9 - 9 * Math.cos(a), 70 + 9 * Math.sin(a), 50])
  }
  rows.push([80, 79, 50, { turn: 1 }], [80, 150, 50])
  const route = plan(rows)
  for (const [id, hz] of cases) {
    const { v, drive } = bench(route, id, hz)
    let left = false, right = false, cancelled = false, error = 0
    drive(out => {
      if (out.turn === -1 && v.z < 64) left = true
      if (out.turn === 1 && v.x > 40 && v.x < 74) right = true
      if (v.z > 95 && !out.turn) cancelled = true
      if (v.z >= 70 && v.x < 9) {
        assert.ok(v.speed < Math.sqrt(.85 * v.spec.stopAccel * 9) + .2)
        error = Math.max(error, Math.abs(Math.hypot(v.x - 9, v.z - 70) - 9))
      }
      if (v.x > 70) error = Math.max(error, Math.min(Math.abs(80 - v.x), Math.abs(79 - v.z)))
    })
    assert.ok(left && right && cancelled)
    assert.ok(error < 2, id + ' error ' + error)
  }
})

test('yellow and red, long standstill with nose behind line, green release', () => {
  const signal = { id: 1 }
  const route = plan([[0, 0], [0, 90, 60, { signal }], [0, 175]])
  for (const [id, hz] of cases) {
    let stopped = 0
    const { v, drive } = bench(route, id, hz, {
      signal(key, seconds) {
        assert.equal(key, signal)
        return seconds < 7 ? 'yellow' : seconds < 18 ? 'red' : 'green'
      },
    })
    drive((out, time) => {
      if (time >= 18) return
      const margin = 90 - v.z - v.spec.length / 2
      assert.ok(margin > 0)
      if (v.speed === 0 && out.status === 'red') {
        assert.ok(margin < 2)
        stopped++
      }
    })
    assert.ok(stopped > 5 * hz)
  }
})

test('stationary car then sudden pedestrian, net gap and restart', () => {
  const route = plan([[0, 0], [0, 245]])
  for (const [id, hz] of cases) {
    let obstacle = 93, waiting = 0, passed = 0
    const { v, drive } = bench(route, id, hz, {
      clearance(state, points, s, lookAheadM) {
        assert.equal(points, route.points)
        assert.equal(state, v)
        assert.ok(Math.abs(s - v.z) < .001)
        const gap = obstacle - v.z - v.spec.length / 2
        return gap <= lookAheadM ? gap : Infinity
      },
    })
    drive(out => {
      if (passed === 1 && v.z > 158 && obstacle === Infinity) obstacle = v.z + 23
      assert.ok(v.z + v.spec.length / 2 < obstacle)
      if (out.status === 'yield' && !v.speed && ++waiting > 5 * hz) {
        waiting = 0
        passed++
        obstacle = Infinity
      }
    })
    assert.equal(passed, 2)
  }
})

test('no state mutation, blocked vehicle times out, lost stays braked', () => {
  const route = plan([[0, 0], [0, 100]])
  const v = Object.freeze(createVehicleState({ id: 'city-hatch' }, 'car', 0, 0, 0))
  const f = createFollower(route)
  for (let i = 0; i < 150; i++) f.step(v, 1 / 30, i / 30, {})
  assert.equal(f.step(v, .05, 5, {}).status, 'lost')
  for (const state of [{ ...v, x: 8 }, { ...v, yaw: Math.PI }, { ...v, speed: -3 }]) {
    const bad = createFollower(route)
    assert.equal(bad.step(state, .05, 0, {}).status, 'lost')
    assert.equal(bad.step(v, .05, 1, {}).controls.brake, 1)
  }
  assert.equal(createFollower(null).step(v, .05, 0, {}).status, 'lost')
})

test('lane change and compact U-turn with yaw wrapping through pi', () => {
  // Approach along +X, merge left and take a 6 m radius left turn.
  const rows = [[0, 0], [50, 0, 60, { turn: -1 }]]
  for (let i = 1; i <= 12; i++) {
    rows.push([50 + i * 4, -3.6 * (1 - Math.cos(Math.PI * i / 12))])
  }
  rows.push([130, -7.2, 40, { turn: -1 }])
  for (let i = 1; i <= 16; i++) {
    const a = i * Math.PI / 16
    rows.push([130 + 6 * Math.sin(a), -13.2 + 6 * Math.cos(a), 40])
  }
  rows.push([0, -19.2, 60])
  const route = plan(rows)
  for (const [id, hz] of cases) {
    const { v, drive } = bench(route, id, hz, {}, 0, .8, Math.PI / 2)
    let error = 0, blink = true
    drive(out => {
      if (v.x > 130) {
        error = Math.max(error, Math.abs(Math.hypot(v.x - 130, v.z + 13.2) - 6))
        if (out.turn !== -1) blink = false
      }
      if (v.x > 50 && v.x < 98 && v.z > -12) {
        const lane = -3.6 * (1 - Math.cos(Math.PI * (v.x - 50) / 48))
        error = Math.max(error, Math.abs(v.z - lane))
        if (out.turn !== -1) blink = false
      }
    })
    assert.ok(error < 1, id + ' error ' + error)
    assert.ok(blink, 'indicator should cover manoeuvre')
  }
})

test('off-route at speed brakes to rest without changing position directly', () => {
  const route = plan([[0, 0], [0, 200]])
  const { v, tick } = bench(route, 'city-hatch', 30, {}, -6)
  v.speed = v.vz = 14
  for (let i = 0; i < 120; i++) assert.equal(tick().status, 'lost')
  assert.equal(v.speed, 0)
  assert.equal(v.x, -6)
  assert.ok(v.z > 9 && v.z < 11)
})

test('dense points, moving queue and two independent signal phases', () => {
  const rows = Array.from({ length: 261 }, (_, z) => [0, z, z < 190 ? 60 : 30])
  rows[45][3] = { signal: 'first' }
  rows[145][3] = { signal: 'second' }
  for (const [id, hz] of cases) {
    let now = 0, queued = false, red = false, released = false
    const rear = () => Math.min(100, 22 + 7 * now)
    const { v, drive } = bench(plan(rows), id, hz, {
      clearance(state) {
        return now < 18 ? rear() - state.z - state.spec.length / 2 : Infinity
      },
      signal(key, seconds) {
        assert.equal(seconds, now)
        if (key === 'first') return seconds < 12 ? 'green' : 'red'
        assert.equal(key, 'second')
        return seconds < 20 ? 'green' : seconds < 23 ? 'yellow' : seconds < 33 ? 'red' : 'green'
      },
    })
    drive((out, time) => {
      now = time
      if (time < 18) {
        assert.ok(rear() - v.z - v.spec.length / 2 > 1)
        if (v.speed === 0 && out.status === 'yield') queued = true
      } else if (time < 33) {
        assert.ok(v.z + v.spec.length / 2 < 145)
        if (!v.speed && out.status === 'red') red = true
      } else if (v.z > 145) released = true
      if (v.z >= 190) assert.ok(v.speed * 3.6 <= 30)
    }, 65)
    assert.ok(queued && red && released)
  }
})
