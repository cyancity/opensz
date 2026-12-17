import test from 'node:test'
import assert from 'node:assert/strict'
import { walkable } from '../../maps/streetGrid.js'
import { solidAt } from '../collision/world.js'
import { SPAWN_POINT, sampleAlong } from '../streetData.js'
import {
  START, END, EDGE, ROAD_Y, WALK_Y, MEDIAN_Y, STOPS, TURN_LINKS,
  roadZ, avenueHeight, hasArm, signalAt, turnAt, onAvenue
} from './axis.js'
import { createFlow, trafficPose, TYPES } from './trafficFlow.js'
import { FUHUA } from './fuhuaTraffic.js'
import { pedestrianGround, pedestrianPaths, walkPath, walkerRules } from './walkSafety.js'

const safety = walkerRules(walkable,solidAt)
const directions = [-1,1]

// Check the rendered road definitions independently of the crowd's own mask.
function inTraffic(x,z) {
  const y = avenueHeight(x,z)
  return y===ROAD_Y || y===MEDIAN_Y || onAvenue(x,z,.15) || turnAt(x,z,.15)
}

test('深南大道两幅、中央带、路口和匝道禁刷行人，玩家仍能进入车道',()=>{
  for (let x=START;x<END;x+=.5) {
    const north=roadZ(x,-1), south=roadZ(x,1)
    for (const z of [north-EDGE,north,north+EDGE,(north+south)/2,south-EDGE,south,south+EDGE]) {
      assert.equal(pedestrianGround(x,z),0)
    }
  }
  for (const stop of STOPS) for (const d of directions) {
    const z=roadZ(stop.x,d)+d*(EDGE+1.18)
    assert.equal(pedestrianGround(stop.x,z),hasArm(stop,d) ? 0 : WALK_Y)
  }
  for (const link of TURN_LINKS) for (let j=1;j<link.points.length;j++) {
    const [x,z]=link.points[j-1], [u,v]=link.points[j]
    for (let t=0;t<=1;t+=.125) assert.equal(pedestrianGround(x+(u-x)*t,z+(v-z)*t),0)
  }
  for (const d of directions) {
    const x=SPAWN_POINT.x, z=roadZ(x,d)
    assert.ok(walkable(x,z))
    assert.equal(safety.candidate(x,z),false)
    // A ramp nicks the north pavement at this longitude. The actual surface
    // is still stone at the sample centre, but a walker would overhang asphalt.
    assert.equal(pedestrianGround(x,z+d*(EDGE+1.18)),d<0 ? 0 : WALK_Y)
    assert.equal(pedestrianGround(x-1,roadZ(x-1,d)+d*(EDGE+1.18)),WALK_Y)
  }
})

test('深南大道和福华三路实际车流的车身角点均在禁行区域内',()=>{
  const p={}
  for (const flow of [createFlow(STOPS,signalAt),createFlow([],()=> 'green',FUHUA)]) {
    for (const {cars,dir,lane} of flow.lanes) for (const car of cars) {
      trafficPose(car,dir,lane,p)
      const sn=Math.sin(p.yaw), cs=Math.cos(p.yaw)
      const w=TYPES[car.kind].width*car.scale/10
      for (const i of directions) for (const j of directions) {
        const x=p.x+i*car.half*sn+j*w*cs, z=p.z+i*car.half*cs-j*w*sn
        assert.equal(pedestrianGround(x,z),0)
      }
    }
  }
})

test('旧偏移步道确实会穿进路面，筛选候选点并叠加出生抖动后均安全',()=>{
  let rejected=0, near=0, placed=0
  for (const path of pedestrianPaths) for (const p of sampleAlong(path.pts,4)) {
    if (!walkable(p.x,p.z)) continue
    const oldRisk=inTraffic(p.x,p.z)
    if (!safety.candidate(p.x,p.z)) {
      if (oldRisk) rejected++
      continue
    }
    assert.equal(oldRisk,false)
    if (Math.hypot(p.x-SPAWN_POINT.x,p.z-SPAWN_POINT.z)<9) near++
    if (p.x<START-3 || p.x>END+3 || p.z< -235 || p.z> -40) continue
    const s=path.cum[p.seg]+p.t*(path.cum[p.seg+1]-path.cum[p.seg])
    for (const dir of directions) for (const jitter of [-1.905,0,1.905]) {
      const n={s:Math.max(0,Math.min(path.len,s+jitter)),dir,lat:.55*dir}
      if (!safety.place(n,path,true)) continue
      placed++
      assert.equal(inTraffic(n.x,n.z),false)
      assert.ok(walkable(n.x,n.z) && !solidAt(n.x,n.z,.052))
    }
  }
  assert.ok(rejected>0 && near>=4 && placed>1000)
})

test('仅出生允许回到安全中心线，移动遇车道原地调头且保持横向位置',()=>{
  const x=SPAWN_POINT.x, edge=roadZ(x,1)+EDGE
  const free=walkerRules(walkable,()=>false)
  const n={s:1,dir:1,lat:-.55,placed:true,speed:.36}
  const kerb=walkPath([[x-1,edge+.29],[x+1,edge+.29]])
  assert.ok(free.place(n,kerb,true))
  assert.equal(n.lat,0)
  assert.equal(n.y,WALK_Y)
  const crossing=walkPath([[x,edge+1.18],[x,edge-8]])
  n.s=0
  n.lat=.21
  assert.ok(free.place(n,crossing,true))
  let returned=false
  for (let frame=0;frame<120;frame++) {
    const previous=n.s
    free.advance(n,crossing,.1)
    assert.ok(n.placed && n.z>roadZ(n.x,1)+EDGE+.15)
    assert.equal(n.lat,.21)
    if (n.dir<0 && n.s===previous) returned=true
  }
  assert.ok(returned)
})

test('弯折点连续行走，静态障碍出现时不横移脱困或穿模',()=>{
  const x=SPAWN_POINT.x, z=roadZ(x,1)+EDGE+.85
  const bend=walkPath([[x-1,z],[x,z],[x+.6,z+.62]])
  let blocked=false
  const rules=walkerRules(walkable,()=>blocked)
  const n={s:.986,dir:1,speed:.36,lat:.41,placed:true}
  assert.ok(rules.place(n,bend,true))
  const u=n.x,v=n.z
  rules.advance(n,bend,.1)
  assert.ok(n.s>1 && Math.hypot(n.x-u,n.z-v)<.06)
  blocked=true
  rules.advance(n,bend,.1)
  assert.equal(n.placed,false)
})
