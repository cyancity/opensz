import test from 'node:test'
import assert from 'node:assert/strict'
import { RingGeometry } from 'three'
import { solidAt } from '../collision/world.js'
import { PLAZA_BRIDGES, plazaBridgeSupport } from '../geo/centralPlazaLayout.js'
import { EXPO_APPROACH, EXPO_FLIGHTS } from '../geo/expoLayout.js'
import { streetFloorAt } from '../geo/streetFloor.js'
import { LOCS, LOC_MAP } from '../locations.js'
import { cards } from '../social/choice/cards.js'
import { taskStep } from './contracts.js'
import { locationLayouts, locationRingsVisible, waypointLayout } from './waypointLayout.js'

const places = locationLayouts(LOCS)
const at = ({pos: [x,z], id}) => waypointLayout(x, z, id, places)
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-5, `${a} vs ${b}`)
const open = () => false

function checkRing(ring, [x,y,z], floorAt = streetFloorAt, blocked = solidAt) {
  const geo = new RingGeometry(...ring.args).applyMatrix4(ring.matrix)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = x+p.getX(i), v = z+p.getZ(i)
    assert.ok(!blocked(u, v, .001))
    assert.ok(Math.abs(y+p.getY(i)-floorAt(u,v)-.008) < .0041)
  }
  geo.dispose()
}

test('福田迎宾第一步避开绿篱，内外沿各 64 点有净空，后续任务按新位置取高', () => {
  const step = index => taskStep({task:{id:'welcome',index}})
  const first = step(0), next = step(1)
  const start = at(first)
  assert.deepEqual(start.ring.args, [.49,.55,64])
  for (const dest of [first, next]) {
    const [x,z] = dest.pos, {ring,y} = at(dest)
    close(y, streetFloorAt(x,z)+.008)
    checkRing(ring, [x,y,z])
  }
})

test('地点合批保留小圈，花店和兼职按地点 ID、任务和碰面最终坐标去重', () => {
  for (const p of places) {
    assert.deepEqual(p.ring.args, [.166,.198,32])
    checkRing(p.ring, [0,0,0])
  }
  const expo = taskStep({task:{id:'expo',index:1}})
  for (const dest of [LOC_MAP.shop_wongtee, LOC_MAP.job_expo, expo, ...cards.slice(2)]) {
    const [x,z] = dest.pos, {ring,soloRing,y} = at(dest)
    assert.equal(ring, null)
    close(y, streetFloorAt(x,z)+.008)
    checkRing(soloRing, [x,y,z])
  }
  assert.ok(locationRingsVisible({camMode:'third'}))
  assert.ok(locationRingsVisible({camMode:'first'}))
  assert.ok(!locationRingsVisible({camMode:'overlook'}))
  assert.ok(!locationRingsVisible({portrait:true}))
})

test('同一标记从平地移到会展北阶平台，再移回无 ID 的碰面点，不吸附旧 ID 或原始坐标', () => {
  const dest = {id:'job_expo', pos:[0,-34], raw:[0,-34]}
  const flat = at(dest)
  assert.equal(flat.ring, null)
  assert.equal(flat.soloRing.args[1], .87)
  dest.pos[1] = -16
  const high = at(dest)
  close(high.y, 5.34/5+.008)
  assert.equal(high.ring.args[1], .87)
  checkRing(high.ring, [0,high.y,-16])
  assert.deepEqual(dest, {id:'job_expo', pos:[0,-16], raw:[0,-34]})
  assert.equal(at({pos:dest.raw}).ring, null)
})

test('倾斜地面保持投影圆，贴近小圈时缩小，贴墙或小圈缺失时按实际净空处理', () => {
  const slope = (x,z) => .12*x-.19*z-.5
  const nearby = locationLayouts([{id:'shop',pos:[0,0]}], slope, open)
  checkRing(nearby[0].ring, [0,0,0], slope, open)
  const {y,ring,soloRing} = waypointLayout(.84, 0, null, nearby, slope, open)
  assert.equal(ring.args[1], .55)
  assert.equal(soloRing.args[1], .87)
  checkRing(ring, [.84,y,0], slope, open)
  const wall = (x,z,r) => x+r >= .15
  const hidden = waypointLayout(0, 0, null, nearby, slope, wall)
  assert.equal(hidden.soloRing, null)
  close(hidden.y, -.492)
  const missing = locationLayouts([{id:'shop',pos:[0,0]}], slope, wall)
  assert.ok(waypointLayout(0, 0, 'shop', missing, slope, open).ring)
})

test('跨会展多级踏步和高低地面交界时只保留当前踏面上方的菱形', () => {
  for (const {start,end} of EXPO_FLIGHTS) {
    const [x,,z] = EXPO_APPROACH.at((start+end)/2,0,0)
    const {y,ring,soloRing} = at({pos:[x/5,z/5]})
    close(y, streetFloorAt(x/5,z/5)+.008)
    assert.equal(ring, null)
    assert.equal(soloRing, null)
  }
  const ledge = x => x > .05 ? 1 : 0
  assert.equal(waypointLayout(0,0,null,[],ledge,open).soloRing, null)
})

test('连廊下保留街面层，过河路桥取可走桥面', () => {
  const b = PLAZA_BRIDGES[0]
  const [px,,pz] = b.at(b.length/2,0,0)
  const x = px/5, z = pz/5, under = at({pos:[x,z]})
  assert.ok(plazaBridgeSupport(x,z,.071,3) > under.y+1)
  close(under.y, streetFloorAt(x,z)+.008)
  checkRing(under.ring, [x,under.y,z])
  const deck = at({pos:[-217.5,-167.9]})
  close(deck.y, streetFloorAt(-217.5,-167.9)+.008)
  checkRing(deck.ring, [-217.5,deck.y,-167.9])
})
