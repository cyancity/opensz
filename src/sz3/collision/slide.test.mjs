import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { drive } from '../../drive/store.js'
import { motion, resetMotion } from '../contact.js'
import { laneAt, roadZ } from '../avenue/axis.js'
import { bindTraffic } from '../avenue/mobileCollision.js'
import { routeBetween, nextPoint } from '../life/navigation.js'
import { LOC_MAP } from '../locations.js'
import { TRANSIT } from '../life/contracts.js'
import { avenueLamps } from './avenueLayout.js'
import { advanceWalker, radius } from './move.js'
import { registerBox, solidAt, supportAt } from './world.js'

const x = -91.55, z = roadZ(x,1)
const vehicles = drive.vehicles
afterEach(() => {
  drive.vehicles = vehicles
  resetMotion()
})

function walk(pos, dx, dz, frames, dt = 1/60) {
  for (let i = 0; i < frames; i++) {
    advanceWalker(pos,dx,dz,dt)
    assert.equal(solidAt(...pos,radius,motion.height), false)
  }
}

test('连续碰撞保留沿斜墙的切向位移，和墙的朝向无关', () => {
  for (const yaw of [.25,.7,.99,1.5,2.7]) {
    const remove = registerBox({x,z,w:2.7,d:.12,height:.8,yaw})
    try {
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const pos = [x+s*.32-c*.6, z+c*.32+s*.6]
      walk(pos, c*.02-s*.02, -s*.02-c*.02, 60)
      const normal = (pos[0]-x)*s + (pos[1]-z)*c
      const along = (pos[0]-x)*c - (pos[1]-z)*s
      assert.ok(Math.abs(normal-radius-.06) < .00021)
      assert.ok(Math.abs(along-.6) < 1e-7)
    } finally { remove() }
  }
})

test('同时抵达两面墙时停在内角，击退不能挤入角落', () => {
  const a = registerBox({x:x+.32,z,w:.04,d:2})
  const b = registerBox({x,z:z+.32,w:2,d:.04})
  try {
    const pos = [x,z]
    walk(pos,.035,.035,20)
    assert.ok(Math.abs(pos[0]-x+radius-.30) < .0003)
    assert.ok(Math.abs(pos[1]-z+radius-.30) < .0003)
    const before = [...pos]
    Object.assign(motion,{vx:2,vz:1.6,stun:.6})
    walk(pos,0,0,20)
    assert.ok(Math.hypot(pos[0]-before[0],pos[1]-before[1]) < .0003)
    // 离墙时仍叠加衰减中的击退速度。
    walk(pos,-.02,-.02,13)
    assert.ok(pos[0] < x+.04 && pos[1] < z+.04)
  } finally { a(); b() }
})

test('深南大道实景灯柱正撞停下，轻擦左右两侧能顺势绕过，低帧率不穿柱', () => {
  const lamp = avenueLamps(1).find(p => Math.abs(p.x-94.4) < .01)
  const headOn = [lamp.x,lamp.z+.42]
  walk(headOn,0,-.015,70)
  assert.ok(Math.abs(headOn[1]-lamp.z-radius-.033) < .0003)
  for (const fps of [10,30,60,120,240]) for (const d of [-1,1]) {
    const pos = [lamp.x+.004*d, lamp.z+.42]
    walk(pos,0,-1/fps,fps,1/fps)
    assert.ok((pos[0]-lamp.x)*d >= radius+.033)
    assert.ok(pos[1] < lamp.z-.3)
  }
})

test('实景中央花境阻挡步行，跳跃能落在花坛上并走下另一侧', () => {
  const pos = [x,z-1.4]
  walk(pos,0,-.017,60)
  assert.ok(pos[1] > z-1.65)
  motion.queued = true
  walk(pos,0,-.017,31)
  walk(pos,0,0,70)
  assert.equal(motion.air,false)
  assert.equal(motion.height,.205)
  assert.equal(supportAt(...pos,radius),.205)
  walk(pos,0,-.015,80)
  assert.equal(motion.height,0)
  assert.ok(pos[1] < z-2.3)
})

test('自动滑步不会绕过停放的车或实时车流碰撞', () => {
  drive.vehicles = [{ x:x*5, z:z*5, yaw:0, kind:'car' }]
  const pos = [x,z+.8]
  walk(pos,0,-.03,24)
  assert.ok(pos[1] > z+.485)
  drive.vehicles = []
  const car = { x, half:.472, kind:'sedan', scale:1 }
  const drop = bindTraffic({lanes:[{dir:1,lane:2,cars:[car]}]})
  try {
    const p = laneAt(x,1,2)
    const next = [p.x, p.z+.55]
    walk(next,0,-.03,24)
    assert.ok(next[1] > p.z+.184)
  } finally { drop() }
})

test('带路从会展中心和岗厦跑至印力中心，不在旧地形格边缘卡住', t => {
  let frames = 0
  const t0 = performance.now()
  for (const id of ['expo','home']) {
    const pos = [...TRANSIT.find(v => v.id === id).pos]
    const target = LOC_MAP.cafe
    const route = {target,path:routeBetween(pos,target.pos),index:0}
    let point, budget = 25000
    while ((point = nextPoint(route,pos)) && --budget > 0) {
      const dx = point[0]-pos[0], dz = point[1]-pos[1]
      const scale = Math.min(1, (2.2/30)/Math.hypot(dx,dz))
      advanceWalker(pos,dx*scale,dz*scale,1/30)
      frames++
    }
    assert.ok(Math.hypot(pos[0]-target.pos[0], pos[1]-target.pos[1]) < .78)
  }
  t.diagnostic(frames+' 帧步行模拟耗时 '+(performance.now()-t0).toFixed(1)+' ms')
})
