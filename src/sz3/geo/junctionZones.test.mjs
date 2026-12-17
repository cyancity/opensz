import test from 'node:test'
import assert from 'node:assert/strict'
import {ALL_ROADS,INTERSECTIONS,PAVED_WALKS,S,SIDEWALK_W,Y,baseWalkPaths,offsetPolyline} from '../streetData.js'
import {joinCrossings,crossingLegs,streetCrossings} from '../avenue/signalLayout.js'
import {groundJunction,indexWays,incomingBar,measuredArms} from '../avenue/streetApproaches.js'
import {streetStops} from '../roadRules/streetLights.js'
import {prepareStreets} from '../roadRules/network.js'
import {crossCurb,prepareCurbs} from '../roadRules/curbs.js'
import {driveSweep} from '../collision/world.js'
import {indexCarriageways} from '../streetClearance.js'
import {asphaltEnds} from './fuhuaSurface.js'
import {streetFloorAt} from './streetFloor.js'
import {junctionZones,surfaceZones,junctionRadius,junctionClearance,roadZones,withinDisk} from './junctionZones.js'

const ids=[11,12,37,53,80,89]
const selected=streetStops.filter(s=>ids.includes(s.index))
const point=(s,a,m)=>[s.x-S*(a*s.fx+m*s.fz),s.z+S*(m*s.fx-a*s.fz)]

test('六口中心以原地面共有结点的两个法向独立复算，未引入第四个南侧主路进口',()=>{
  const raw=joinCrossings(INTERSECTIONS),ways=indexWays()
  assert.equal(junctionZones.length,ids.length)
  for(const [k,id] of ids.entries()){
    const s=raw[id],site=streetCrossings[id],c=junctionZones[k]
    assert.deepEqual(new Set(Object.keys(c.roads)),new Set([s.nameA,s.nameB]))
    const measured=measuredArms(s,groundJunction(ways,s))
    assert.ok(measured)
    for(const [axis,value] of [['A',measured.a],['B',measured.b]]){
      const yaw=s['yaw'+axis]
      const error=(c.z-s.z)*Math.sin(yaw)-(c.x-s.x)*Math.cos(yaw)-value
      assert.ok(Math.abs(error)<.002*S,[id,axis,error/S].join())
    }
    assert.ok(Math.hypot(site.x-c.x,site.z-c.z)<.002*S)
    assert.equal(selected.filter(s=>s.index===id).length,id===37?3:4)
  }
})

test('仅核准地面宽度参与裁切，外圈保留原步道，两侧各有实铺人行带',()=>{
  const c=junctionZones[0],x=c.x,z=c.z
  const line=d=>[[x-30,z+d],[x+30,z+d]]
  assert.ok(Math.abs(junctionClearance+SIDEWALK_W-junctionRadius)<1e-9)
  assert.equal(roadZones('福民路',20*S,false,true,'secondary').length,0)
  assert.equal(roadZones('福民路',14*S,false,false,'secondary').length,0)
  assert.equal(roadZones('皇岗路',10.5*S,false,false,'trunk').length,0)
  assert.equal(roadZones('皇岗路',10.5*S,true,false,'trunk').length,1)
  assert.equal(roadZones('',14*S,false,true,'primary').length,0)
  const index=indexCarriageways([{name:'福民路',w:20*S,pts:line(0)}])
  assert.ok(index.blocks(x,z,0))
  assert.ok(!index.blocks(x+91*S,z,0))
  const before=line(0),runs=index.split(before,SIDEWALK_W/2)
  assert.equal(runs.length,2)
  assert.deepEqual(runs[0][0],before[0])
  assert.deepEqual(runs[1].at(-1),before[1])
  assert.ok(Math.abs(runs[1][0][0]-x-(junctionRadius-SIDEWALK_W/2))<1e-7)
  const outer=line(27)
  assert.equal(baseWalkPaths(outer,3)[0],outer)
  assert.equal(withinDisk(c,junctionRadius,x-30,z+junctionRadius,60,0),null)
  for(const zone of junctionZones){
    const spots=PAVED_WALKS.flatMap(sw=>sw.pts).filter(([u,v])=>
      Math.hypot(u-zone.x,v-zone.z)<75*S&&streetFloorAt(u,v)===Y.paving)
    assert.ok(spots.some(p=>p[0]>zone.x)&&spots.some(p=>p[0]<zone.x),Object.keys(zone.roads).join())
  }
})

test('实际停止条和未经转弯支路收窄的原始来向都无铺砖、底层缝隙、假路缘和碰撞杆',t=>{
  const ways=indexWays(),full=[]
  for(const leg of crossingLegs()){
    if(!ids.includes(leg.index))continue
    const ground=groundJunction(ways,streetCrossings[leg.index])
    const bar=incomingBar(leg,ground[leg.axis])
    if(bar)full.push(bar)
  }
  assert.equal(full.length,23)
  assert.equal(selected.length,23)
  prepareStreets()
  prepareCurbs()
  for(const [stops,n,step] of [[selected,32,.25],[full,8,1]]){
    let swept=0,samples=0
    for(const s of stops){
      const half=s.length/(2*S)-1.11
      assert.ok(half>0)
      for(let i=0;i<=n;i++){
        const m=(2*i/n-1)*half
        const [prevX,prevZ]=point(s,29,m),[x,z]=point(s,-31,m)
        const where=[s.index,s.axis,s.fx,m].join()
        assert.equal(driveSweep(prevX,prevZ,x,z,.22),1,where)
        assert.equal(crossCurb({prevX,prevZ,x,z}),null,where)
        swept++
        for(let a=-18;a<=18;a+=step){
          const p=point(s,a,m),y=streetFloorAt(...p)
          if(y!==Y.major)assert.fail([where,a,p[0]/S,p[1]/S,y].join())
          samples++
        }
      }
    }
    t.diagnostic((stops===selected?'实装':'原全宽')+'，整车 '+swept+' 次扫掠，地表 '+samples+' 点')
  }
})

test('沙嘴、福中八条弯道和沙嘴南侧两条地面支路均保持连续',t=>{
  let roads=0,points=0
  for(const r of ALL_ROADS){
    if(r.raised||r.w!==14*S||!(r.name==='沙嘴路'&&r.t==='tertiary'||!r.name&&r.t==='primary'))continue
    const zones=roadZones(r.name,r.w,r.oneway,r.raised,r.t,r.pts).filter(c=>junctionZones.includes(c))
    let active=false
    for(let i=1;i<r.pts.length;i++){
      const [x,z]=r.pts[i-1],dx=r.pts[i][0]-x,dz=r.pts[i][1]-z
      if(!zones.some(c=>withinDisk(c,junctionClearance,x,z,dx,dz)))continue
      const n=Math.ceil(Math.hypot(dx,dz)/(.5*S))
      for(let j=0;j<n;j++){
        const u=x+dx*j/n,v=z+dz*j/n
        if(!zones.some(c=>Math.hypot(u-c.x,v-c.z)<junctionClearance))continue
        const y=streetFloorAt(u,v)
        assert.ok(y===Y.major||y===Y.minor,[u/S,v/S,y].join())
        assert.equal(driveSweep(u,v,u+dx/n,v+dz/n,.22),1)
        points++
        active=true
      }
    }
    if(active)roads++
  }
  // 南侧两条支路中，北行幅在弯道接点拆为前后两段。
  assert.equal(roads,11)
  assert.ok(points>1400)
  t.diagnostic('支路地表与连续车宽净空 '+points+' 点')
})

test('仅配对同名同宽同向公用路端，边缘顶点严格对齐且远离修正界限',()=>{
  const joins=new Map()
  for(const {name,w,pts} of ALL_ROADS){
    const ends=asphaltEnds(name,w,pts)
    if(!ends)continue
    const a=offsetPolyline(pts,w/2,ends),b=offsetPolyline(pts,-w/2,ends)
    for(const [dir,i] of [[ends.first,0],[ends.last,-1]]){
      if(!dir)continue
      const x=a.at(i),z=b.at(i)
      assert.ok(surfaceZones.some(c=>[x,z].every(p=>Math.hypot(c.x-p[0],c.z-p[1])<junctionRadius)))
      if(!joins.has(dir))joins.set(dir,[])
      joins.get(dir).push([x,z])
    }
  }
  assert.equal(joins.size,89)
  for(const pair of joins.values()){
    assert.equal(pair.length,2)
    assert.deepEqual(pair[0],pair[1])
  }
  for(const [x,z] of [[486.35,814.93],[485.86,815.072],[485.371,815.214],[484.882,815.356]]){
    assert.equal(streetFloorAt(x*S,z*S),Y.major)
  }
})
