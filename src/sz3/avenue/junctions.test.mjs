import { test } from 'node:test'
import assert from 'node:assert/strict'
import osm from '../../sz/futian-osm.json' with { type: 'json' }
import { walkable } from '../../maps/streetGrid.js'
import { solidAt, sweepAt } from '../collision/world.js'
import { avenueBeds, avenueLamps, avenueTrees, gantryAt } from '../collision/avenueLayout.js'
import {
  AXES, EDGE, STOPS, TURN_LINKS, ROAD_Y, WALK_Y, MEDIAN_Y, SHELTERS, roadZ, slopeAt,
  turnAt, hasArm, carveTurns, junctionAt, avenueHeight, medianBarrier,
} from './axis.js'
import { crosswalkBars } from './crosswalks.js'

// 在本地道路折线上独立求各同名横路与大道双线的交点，去掉共用的 OSM 端点。
function crossings(stop) {
  const xs = []
  for (const road of osm.roads) {
    if (road.n!==stop.name) continue
    for (let i=1;i<road.p.length;i++) {
      const [x,z]=road.p[i-1].map(v=>v/5), [u,v]=road.p[i].map(v=>v/5)
      if(Math.max(x,u)<stop.x-stop.half || Math.min(x,u)>stop.x+stop.half) continue
      for(const axis of AXES) for(let j=1;j<axis.length;j++){
        const [a,b]=axis[j-1], [c,e]=axis[j]
        const det=(v-z)*(c-a)-(u-x)*(e-b)
        if(Math.abs(det)<1e-7) continue
        const t=((b-z)*(c-a)+(x-a)*(e-b))/det
        const ix=x+t*(u-x)
        if(t < -1e-6 || t>1+1e-6 || ix<a-1e-6 || ix>c+1e-6) continue
        if(!xs.some(k=>Math.abs(k-ix)<.02)) xs.push(ix)
      }
    }
  }
  return xs
}

test('七个路口紧贴本地道路交点，北侧丁字路口保留南侧步道',()=>{
  assert.equal(STOPS.length,7)
  assert.ok(SHELTERS.some(([x,n])=>x===-99 && n==='福田站'))
  for(const s of STOPS) {
    const xs=crossings(s)
    assert.ok(xs.length>=1,s.name)
    assert.ok(Math.abs(xs.reduce((a,b)=>a+b,0)/xs.length-s.x)<.03,s.name)
    assert.ok(xs.every(x=>Math.abs(x-s.x)<s.half-1),s.name)
    for(const d of [-1,1]){
      const arm=d<0 || !['香梅路','农林路'].includes(s.name)
      assert.equal(hasArm(s,d),arm)
      assert.equal(avenueHeight(s.x,roadZ(s.x,d)+d*2.51),arm?ROAD_Y:WALK_Y)
    }
  }
  assert.ok(Math.abs(slopeAt(-611.78,-1)+.2)<.025)
  assert.equal(avenueHeight(0,-201),MEDIAN_Y)
})

test('斑马线随纵坡转向，横道中央和匝道上的行走高度都与沥青面一致',()=>{
  const bars=crosswalkBars()
  assert.equal(new Set(bars.filter(p=>p.kind==='main').map(p=>p.x)).size,14)
  for(const p of bars) {
    assert.equal(avenueHeight(p.x,p.z),ROAD_Y)
    assert.equal(solidAt(p.x,p.z,.1),false)
    assert.ok(walkable(p.x,p.z))
    if(p.kind==='main') continue
    assert.ok(Math.abs((p.z-roadZ(p.x,p.d))*p.d-2.51)<1e-6)
    assert.ok(Math.abs(Math.tan(p.yaw)+slopeAt(p.x,p.d))<1e-6)
    if(p.kind==='arm') assert.ok(hasArm(junctionAt(p.x),p.d))
    else assert.ok(turnAt(p.x,p.z))
  }
})

test('真实匝道、中央掉头路全段可通车，路肩树木、灯柱与花境都避开接入口',()=>{
  assert.equal(TURN_LINKS.filter(p=>p.median).length,5)
  assert.equal(TURN_LINKS.filter(p=>!p.median).length,21)
  for(const {points} of TURN_LINKS) for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1], [u,v]=points[i]
    assert.equal(sweepAt(x,z,u,v,.28),1,JSON.stringify([x,z,u,v]))
    const n=Math.ceil(Math.hypot(x-u,z-v)/.2)
    for(let j=0;j<=n;j++){
      const a=x+(u-x)*j/n,b=z+(v-z)*j/n
      assert.ok(turnAt(a,b))
      assert.equal(avenueHeight(a,b),ROAD_Y)
      assert.equal(medianBarrier(a,b),false)
      assert.ok(walkable(a,b))
    }
  }
  for(const d of [-1,1]){
    for(const stop of STOPS) {
      const x=gantryAt(stop,d),z=roadZ(x,d)+d*1.79
      assert.equal(turnAt(x,z,.3),false)
      assert.equal(solidAt(x,z,.02),true)
    }
    for(const p of [...avenueTrees(d),...avenueLamps(d)]) assert.equal(turnAt(p.x,p.z,.2),false)
    for(const bed of avenueBeds(d)) {
      if(bed.hasInner) assert.equal(turnAt(bed.x,bed.inner,.25),false)
      if(bed.hedge) assert.equal(turnAt(bed.x,bed.outer,.18),false)
    }
  }
  // 原香梅路街灯、新洲路龙门架不能在旧坐标残留透明碰撞。
  assert.equal(solidAt(-389.1,-184.93,.12),false)
  assert.equal(solidAt(-227.37,-193.37,.12),false)
  assert.equal(solidAt(-198.97,-202.77,.12),false)
})

const area = p=>p.reduce((sum,[x,z],i)=>{
  const [u,v]=p[(i+1)%p.length]
  return sum+(z*u-x*v)/2
},0)

test('路面裁切无重叠、无缺口，保持三角形朝向与纹理连续',()=>{
  const cells=new Map()
  let asphalt=0,removed=0
  for(const {quads} of TURN_LINKS) for(const {q,x0,x1,z0,z1,planes} of quads){
    for(const [x,z] of q) assert.ok(planes.every(([a,b,c])=>a*x+b*z+c>=-1e-7))
    assert.ok(area(q)>0)
    asphalt+=area(q)
    for(let x=Math.floor(x0/2)*2;x<x1;x+=2)
      for(let z=Math.floor(z0/2)*2;z<z1;z+=2) cells.set(x+','+z,[x,z])
  }
  for(const [x,z] of cells.values()){
    const pieces=carveTurns(x,x+2,z,z+2,z,z+2,1,4)
    if(!pieces) continue
    removed+=4
    for(const poly of pieces){
      assert.ok(area(poly)>-1e-7)
      removed-=area(poly)
      for(const [a,b,u,v] of poly) {
        assert.ok(Math.abs(u-(b-z)/2)<1e-7)
        assert.ok(Math.abs(v-a/4)<1e-7)
      }
    }
  }
  assert.ok(Math.abs(asphalt-removed)<1e-5)
  // 无匝道的区域沿用原始铺装，不修改原路面索引。
  const y=roadZ(-92,1)+EDGE
  assert.equal(carveTurns(-92,-91,y,y+1,y,y+1,1,4),null)
})
