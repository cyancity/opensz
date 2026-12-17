import test from 'node:test'
import assert from 'node:assert/strict'
import { CONTRACTS, TRANSIT } from '../../life/contracts.js'
import { parkingNear } from '../parking.js'
import { EDGE, roadZ } from '../axis.js'
import { sweepAt } from '../../collision/world.js'
import { prepareCurbs } from '../../roadRules/curbs.js'
import { prepareStreets } from '../../roadRules/network.js'
import { createLanes } from '../../autopilot/lanes.js'
import { leaveBay } from '../../autopilot/route.js'
import { KERB_BAYS, kerbBayAt, kerbStopBlocked } from './layout.js'

test('站点及任务召车与标线同心，车身四角不出界',()=>{
  const investment=CONTRACTS.flatMap(c=>c.steps).find(s=>s.name.startsWith('投资大厦'))
  const origins=[...TRANSIT,{...investment,id:'investment',yaw:1.57}]
  for(const bay of KERB_BAYS){
    const {pos,yaw}=origins.find(t=>t.id===bay.id)
    const p=parkingNear(pos,yaw,kerbStopBlocked)
    assert.ok(p && Math.hypot(p.x-bay.x,p.z-bay.z,p.yaw-bay.yaw)<1e-6,bay.id)
    const first=parkingNear(pos,yaw)
    if(bay.id==='lake')assert.ok(kerbStopBlocked(first.x,first.z) || first.x===p.x)
    else assert.deepEqual(p,first)
    const dx=Math.sin(p.yaw), dz=Math.cos(p.yaw)
    for(const a of [-.485,0,.485])for(const b of [-.22,0,.22]){
      assert.ok(kerbBayAt(p.x+a*dx-b*dz,p.z+a*dz+b*dx)===bay,bay.id)
    }
    assert.equal(kerbBayAt(p.x,roadZ(p.x,1)+EDGE+1.09),null)
    assert.equal(kerbBayAt(p.x,roadZ(p.x,1)+EDGE),null)
    assert.equal(kerbBayAt(bay.a-.01,p.z),null)
  }
})

test('提示线与 leaveBay 的折线相差不超过 3cm，方向穿过真实缺口',()=>{
  prepareStreets()
  prepareCurbs()
  const l=createLanes().find(l=>l.name==='深南大道' && l.d===1)
  for(const bay of KERB_BAYS){
    const t=l.project(bay)
    const line=leaveBay({l,t,side:l.side(bay,t)})?.line
    assert.ok(line?.length>1,bay.id)
    let j=1
    for(const p of bay.guide){
      while(line[j].x<p.x)j++
      const a=line[j-1],b=line[j]
      const z=a.z+(b.z-a.z)*(p.x-a.x)/(b.x-a.x)
      assert.ok(Math.abs(z-p.z)<.006,bay.id)
      assert.ok(kerbBayAt(p.x,p.z)===bay,bay.id)
      assert.ok(p.r>.2 && p.r<.74)
    }
    const tip=bay.guide.at(-1)
    const next=line.find(p=>p.z-roadZ(p.x,1)<EDGE)
    assert.ok(next && next.x-tip.x<.45 && next.x>tip.x)
    assert.equal(sweepAt(tip.x,tip.z,next.x,next.z,.245),1)
  }
})
