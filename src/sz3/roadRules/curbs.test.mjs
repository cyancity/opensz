import test from 'node:test'
import assert from 'node:assert/strict'
import {
  STOPS, SHELTERS, EDGE, CURB_RETURN, hasArm, roadZ, laneAt, TURN_LINKS, slopeAt,
} from '../avenue/axis.js'
import { avenueBeds } from '../collision/avenueLayout.js'
import { trialBays, ownedBay } from '../avenue/parkingBays.js'
import { PAVED_WALKS } from '../streetData.js'
import {
  arms, armPoint, mainPoint, HALF, depth, dropLanes, crossings, laneOffset,
} from '../geo/CoreStreets/layout.js'
import { makeRoadJudge } from './sensor.js'

const scene=p=>p.map(v=>v/5)
const move=([prevX,prevZ],[x,z],judge=makeRoadJudge(),kind)=>judge.step({
  kind,prevX,prevZ,x,z,yaw:Math.atan2(x-prevX,z-prevZ),speed:8,dt:.05,
  minute:600,day:6,now:2000,drift:false,nearPeople:false,
})
function clear(a,b) {
  const r=move(a,b)
  assert.equal(r.barrier,null,JSON.stringify([a,b,r]))
  assert.deepEqual(r.events,[],JSON.stringify([a,b,r]))
}
// 同一条边仍限制路线查询，机动车进入步道只报事件。
function sidewalk(a,b) {
  for(const kind of ['car','moto']){
    const r=move(a,b,makeRoadJudge(),kind)
    assert.equal(r.barrier,null,kind)
    assert.deepEqual(r.events,['sidewalk'],kind)
  }
  return blocked(a,b)
}
function blocked(a,b) {
  const {barrier:h,events}=move(a,b)
  assert.deepEqual(events,['sidewalk'],JSON.stringify([a,b]))
  assert.ok(h)
  assert.ok(Math.abs(Math.hypot(h.nx,h.nz)-1)<1e-8)
  assert.ok((a[0]-b[0])*h.nx+(a[1]-b[1])*h.nz>0)
  assert.ok((h.x-b[0])*h.nx+(h.z-b[1])*h.nz>0)
  clear([h.x,h.z],a)
  return h
}

test('深南七个路口只放行真实出口，丁字口另一侧仍是步道',()=>{
  for (const s of STOPS) for (const d of [-1,1]) {
    const x=s.x,z=roadZ(x,d)
    const check=hasArm(s,d)?clear:sidewalk
    check([x,z],[x,z+d*(EDGE+1)])
  }
  const s=STOPS.find(s=>s.name==='益田路')
  for (const side of [-1,1]) for (const d of [-1,1]) {
    const x=s.x+side*(s.half-CURB_RETURN), z=roadZ(x,d)+d*(EDGE+.7)
    const h=sidewalk([x-side*.35,z],[x+side*.35,z])
    assert.equal(h.nx,-side)
  }
})

test('两幅全部公交站从车道及停车带进入均拦截，已在站内能退出',()=>{
  for (const [sx] of SHELTERS) for (const d of [-1,1]) {
    const x=sx+d*2,z=roadZ(x,d),center=[x,z+d*3.08]
    const h=blocked([x,z],center)
    assert.ok(d*(h.z-z)<EDGE)
    assert.ok(h.nz*d<-.9)
    // 一帧先跨低边，再进候车区，不能因已报步道越线而漏掉站台。
    for(const kind of ['car','moto']){
      const r=move([x,z],center,makeRoadJudge(),kind)
      assert.ok(r.barrier && d*(r.barrier.z-z)>EDGE && d*r.barrier.nz<-.9,kind)
      assert.deepEqual(r.events,['sidewalk'])
    }
    clear(center,[x,z])
    const s=slopeAt(x,d)
    const sideHit=blocked([x-2.3,center[1]-2.3*s],center)
    assert.ok(sideHit.nx<-.9)
    clear([x,z+d*(EDGE+.72)],[x,z])
  }
})

test('无车型探路长帧仍取首个接触点，持续顶住只报一次，脱离后可重报',()=>{
  const judge=makeRoadJudge(), x=-97,z=roadZ(x,1)
  const a=[x,z],b=[x,z+4.5]
  let r=move(a,b,judge)
  assert.deepEqual(r.events,['sidewalk'])
  assert.ok(r.barrier.z<z+EDGE)
  for (let i=0;i<25;i++) {
    const {x:u,z:v}=r.barrier
    r=move([u,v],[u,v+.21],judge)
    assert.ok(r.barrier)
    assert.deepEqual(r.events,[])
  }
  const {x:u,z:v}=r.barrier
  for(let i=0;i<20;i++) move([u,v],[u,v],judge)
  assert.deepEqual(move([u,v],[u,v+.21],judge).events,[])
  for(let i=0;i<15;i++) move(a,a,judge)
  assert.deepEqual(move(a,b,judge).events,['sidewalk'])
})

test('匝道、掉头通道与中央带可通过，矮花境后方仍有步道',()=>{
  for (const {points} of TURN_LINKS) {
    for (let i=1;i<points.length;i++) clear(points[i-1],points[i])
  }
  for (const d of [-1,1]) {
    const bed=avenueBeds(d).find(b=>b.hedge && b.x> -150)
    const {x,z,outer,inner}=bed
    clear([x,z],[x,inner])
    clear([x,z],[x,outer])
    sidewalk([x,outer],[x,z+d*(EDGE+1.2)])
    for (const u of [-612,-150,-85,0,46,135]) {
      const a=laneAt(u,d,3),b=laneAt(u+d,d,3)
      clear([u,a.z],[b.x,b.z])
    }
  }
})

test('福华三路东西段、支路侧缘、平坡横道、落客入口按实景区分',()=>{
  for (const d of [-1,1]) {
    for (const m of [-420,-200,0,100]) {
      const a=scene(mainPoint(m,d*laneOffset(2))),b=scene(mainPoint(m,d*(HALF+1.5)))
      sidewalk(a,b)
      clear(b,a)
    }
    for (const j of arms(d)) {
      const p=(t,v=0)=>scene(armPoint(j,d,t,v))
      clear(p(-2),p(4))
      const t=depth(j,d)*.7
      for (const side of [-1,1]) {
        const a=p(t),b=p(t,side*(j.half+1))
        sidewalk(a,b)
        clear(b,a)
      }
    }
  }
  const x=crossings[0].atOffset(-HALF)
  const r=move(scene(mainPoint(x,-13)),scene(mainPoint(x,-15)))
  assert.equal(r.barrier,null)
  assert.deepEqual(r.events,['sidewalk'])
  for (const {path} of dropLanes) for (let i=1;i<path.length;i++) {
    clear(scene(path[i-1]),scene(path[i]))
  }
})

test('真实预置车位可向前、向后开出，中心四路及福华三路侧停可并回',()=>{
  for (const {x,z,yaw} of [...trialBays,ownedBay]) {
    for (const d of [-1,1]) clear([x,z],[x+Math.sin(yaw)*d,z+Math.cos(yaw)*d])
    if (z<=-60 && x> -30) clear([x,z],[arms(-1)[1].xAt(z*5)/5,z])
    if (z> -50) clear([x,z],scene(mainPoint(x*5,-laneOffset(2))))
  }
})

test('彩田路使用已铺设人行带真实内缘，进入与返回方向不同',()=>{
  const sw=PAVED_WALKS.find(w=>w.road==='彩田路' && w.side===1 &&
    Math.abs(w.pts[0][0]-163)<.1 && Math.abs(w.pts[0][1]+34.84)<.1)
  const [[x,z],[u,v]]=sw.pts
  const b=[(x+u)/2,(z+v)/2],r=2/Math.hypot(u-x,v-z)
  const a=[b[0]+(v-z)*r,b[1]-(u-x)*r]
  sidewalk(a,b)
  clear(b,a)
})
