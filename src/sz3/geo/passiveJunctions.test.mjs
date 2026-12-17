import test from 'node:test'
import assert from 'node:assert/strict'
import {ALL_ROADS,S,Y,carriageways} from '../streetData.js'
import {streetCrossings,streetSignals} from '../avenue/signalLayout.js'
import {groundJunction,indexWays} from '../avenue/streetApproaches.js'
import {driveSweep,solidAt} from '../collision/world.js'
import {streetFurniture} from '../collision/streetLayout.js'
import {overlapsLane} from '../collision/sampleClearance.js'
import {ROAD_SIGNS_FIXED} from '../collision/roadSigns.js'
import {prepareStreets} from '../roadRules/network.js'
import {crossCurb,prepareCurbs} from '../roadRules/curbs.js'
import {streetStops} from '../roadRules/streetLights.js'
import {streetFloorAt} from './streetFloor.js'
import {junctionClearance,passiveZones,roadZones} from './junctionZones.js'

const ids=[52,68,75,78,85,87]
const selected=streetStops.filter(s=>ids.includes(s.index))
const point=(s,a,m)=>[s.x-S*(a*s.fx+m*s.fz),s.z+S*(m*s.fx-a*s.fz)]

// 沿白条前后每 25 cm 重投影真实轴线，找车宽可容纳的断面。
// 红荔路西行的外缘有弯，直线延长到 18 m 会越过实际道路边缘。
function section(segments,s,a){
  const [x,z]=point(s,a,0)
  let left=Infinity,right=-Infinity
  for(const q of segments){
    const dot=q.tx*s.fx+q.tz*s.fz
    if(q.r.bridge||q.r.layer||q.r.t==='motorway'||q.r.oneway&&dot<0||Math.abs(dot)<.93)continue
    const b=(q.x-x)*s.fx+(q.z-z)*s.fz,c=(q.u-x)*s.fx+(q.v-z)*s.fz
    if(Math.min(b,c)>1e-6||Math.max(b,c)< -1e-6)continue
    const t=-b/dot
    const d=((q.z+t*q.tz-z)*s.fx-(q.x+t*q.tx-x)*s.fz)/S
    const half=q.r.w/Math.abs(dot)/2
    left=Math.min(left,d-half)
    right=Math.max(right,d+half)
  }
  assert.ok(right-left>2.22)
  return [left+1.11,right-1.11]
}

test('既有双幅六口中心和 23 条来向保留，直线净空与真实弯道路面分别核准',t=>{
  const ways=indexWays()
  assert.equal(selected.length,23)
  prepareStreets()
  prepareCurbs()
  let samples=0,swept=0,arc=0
  for(const [i,id] of ids.entries()){
    const site=streetCrossings[id],zone=passiveZones[i]
    assert.ok(Math.hypot(site.x-zone.x,site.z-zone.z)<.002*S)
    const ground=groundJunction(ways,site)
    assert.equal(ground.shared,true)
    assert.deepEqual(new Set(Object.keys(zone.roads)),new Set([site.nameA,site.nameB]))
    for(const s of selected.filter(row=>row.index===id)){
      const half=s.length/(2*S)-1.11
      const prior=[]
      for(let a=-18;a<=18;a+=.25){
        const [left,right]=section(ground[s.axis],s,a)
        for(let j=0;j<=32;j++){
          const start=half*(j/16-1)
          if(a===-18){
            const [prevX,prevZ]=point(s,29,start),[x,z]=point(s,-31,start)
            assert.equal(driveSweep(prevX,prevZ,x,z,.22),1)
            assert.equal(crossCurb({prevX,prevZ,x,z}),null)
            swept++
          }
          const m=Math.max(left,Math.min(right,start))
          const [x,z]=point(s,a,m)
          if(streetFloorAt(x,z)!==Y.major)assert.fail([id,s.axis,x/S,z/S].join())
          if(m!==start){
            assert.ok(Math.abs(m-start)<2.1)
            if(prior[j])assert.equal(driveSweep(x,z,...prior[j],.22),1)
            arc++
          }
          prior[j]=[x,z]
          samples++
        }
      }
    }
  }
  assert.equal(samples,110055)
  assert.ok(arc>0)
  t.diagnostic('地面 '+samples+' 点，弯道靠近实际路轴 '+arc+' 点，连续直线扫掠 '+swept+' 次')
})

test('仅覆盖可证实连接两条已核准主路的 22 条弧线，整车中心线连续',t=>{
  let total=0,roads=0
  for(const r of ALL_ROADS){
    if(r.name)continue
    const zones=roadZones(r.name,r.w,r.oneway,r.raised,r.t,r.pts).filter(c=>passiveZones.includes(c))
    if(!zones.length)continue
    let onRoad=false
    for(let j=1;j<r.pts.length;j++){
      const [x,z]=r.pts[j-1],dx=r.pts[j][0]-x,dz=r.pts[j][1]-z
      const n=Math.ceil(Math.hypot(dx,dz)/(.5*S))
      for(let i=0;i<n;i++){
        const u=x+dx*i/n,v=z+dz*i/n
        if(!zones.some(k=>Math.hypot(u-k.x,v-k.z)<junctionClearance))continue
        const y=streetFloorAt(u,v)
        assert.ok(y===Y.minor||y===Y.major)
        assert.equal(driveSweep(u,v,u+dx/n,v+dz/n,.22),1)
        total++
        onRoad=true
      }
    }
    if(onRoad)roads++
  }
  assert.equal(roads,22)
  assert.ok(total>3500)
  t.diagnostic('弯道地表与净空 '+total+' 点')
})

test('信号杆在车道外，停止线前四个观察距离不被树干或路灯柱遮住',()=>{
  const f=streetFurniture(),items=f.trees.concat(f.lamps)
  const poles=streetSignals.filter(p=>ids.includes(p.index))
  assert.equal(poles.length,23)
  for(const {x,z,stop} of poles){
    assert.equal(carriageways.blocks(x,z,.03),false)
    assert.ok(solidAt(x,z,.01))
    for(const d of [0,1.68,4.68,7.68]){
      const u=x-stop.x+stop.fx*d,v=z-stop.z+stop.fz*d,range=u*u+v*v
      const theta=Math.atan2(v*stop.fx-u*stop.fz,u*stop.fx+v*stop.fz)
      assert.ok(Math.abs(theta)<20*Math.PI/180)
      for(const p of items){
        const a=x-p.x,b=z-p.z,t=a*u+b*v
        if(t>0&&t<range)assert.ok((a*v-b*u)**2>.095**2*range)
      }
    }
  }
})

test('侨香与农林两块路牌落在现有人行带，路面不残留隐形柱',()=>{
  for(const [x,z] of [[-4930,-1745],[-4970,-1725]]){
    assert.equal(streetFloorAt(x*S,z*S),Y.major)
    assert.equal(solidAt(x*S,z*S,.15),false)
  }
  for(const [x,z,name] of [[-4884,-1794,'侨香路'],[-4899,-1709,'农林路']]){
    assert.ok(ROAD_SIGNS_FIXED.some(p=>p.name===name&&p.x===x*S&&p.z===z*S))
    assert.ok(solidAt(x*S,z*S,.01))
    assert.equal(streetFloorAt(x*S,z*S),Y.paving)
  }
})

test('十四个独立采样点仅按原物类型和精确位置去重，附近及另一种物件不受影响',()=>{
  const spots=[
    [-1023.561,-1538.556],[-987.565,-1539.128],[-990.075,-1521.563],[-1026.071,-1521.004],
    [-456.115,-1954.431],[-467.264,-1975.469],[-417.496,-1980.278],[-306.815,-1961.714],
    [820.592,-1203.795],[838.574,-1222.116],[821.303,-1224.135,true],[837.496,-1237.93,true],
    [-3183.442,-349.713],[843.482,-1251.233],
  ]
  for(const [a,b,lamp] of spots){
    const p={x:a*S,z:b*S,s:lamp?undefined:1}
    assert.ok(overlapsLane(p))
    assert.ok(!overlapsLane({...p,x:p.x+.01*S}))
    assert.ok(!overlapsLane({...p,s:lamp?1:undefined}))
    assert.equal(solidAt(p.x,p.z,.05),false,[a,b].join())
  }
})
