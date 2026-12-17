import test from 'node:test'
import assert from 'node:assert/strict'
import osm from '../../sz/futian-osm.json' with {type:'json'}
import {offsetPolyline,Y} from '../streetData.js'
import {junctionZones} from '../geo/junctionZones.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {driveSweep} from '../collision/world.js'
import {makeRoadJudge} from '../roadRules/sensor.js'
import {crossingFraction,streetStops} from '../roadRules/streetLights.js'
import {streetCrossings,crossingLegs} from './signalLayout.js'
import {turningLinks,surfacedSite} from './sideLinks.js'

// 本地投影路网的道路索引，用坐标、路名和实际方向交叉检查。
// 仅作为证据固定在回归中。生产逻辑不能据这些下标臆测路权。
const incoming=new Map([
  [11,[303,333,282,304]],
  [12,[4,290,19,287]],
  [37,[584,571,433]],
  [53,[761,898,890,885]],
  [80,[2457,2366,2333,2431]],
  [89,[2565,2566,2694,3692]],
])
const bends=new Map([
  [37,[553,554,555,556]],
  [80,[2343,2344,2345,2448]],
  [89,[3050,3051,3053,3054]],
])
const approaches=i=>streetStops.filter(s=>s.index===i)
const allRed=s=>(42-s.offset+27.5)*1000

test('限定六处分幅，23 个实际进口白条含四角均落在机动车道，90 米完整扫掠无立柱',t=>{
  let bars=0,checks=0
  for(const [index,roads] of incoming) {
    const site=streetCrossings[index]
    const zone=junctionZones.find(z=>z.roads[site.nameA] && z.roads[site.nameB])
    assert.ok(zone && Math.hypot(zone.x-site.x,zone.z-site.z)<.004)
    assert.ok(surfacedSite(site))
    assert.ok(!surfacedSite({...site,x:site.x+40}))
    assert.equal(approaches(index).length,roads.length)
    for(const s of approaches(index)){
      bars++
      assert.ok(s.length*5>9)
      for(let k=-40;k<=40;k++) {
        const d=s.length*k/80
        for(const p of [-.0425,0,.0425]) {
          assert.equal(streetFloorAt(s.x-s.fz*d+s.fx*p,s.z+s.fx*d+s.fz*p),Y.major,s.name)
          checks++
        }
      }
      for(let k=-8;k<=8;k++){
        const d=(s.length-.44)*k/16,x=s.x-s.fz*d,z=s.z+s.fx*d
        assert.equal(driveSweep(x-s.fx*7,z-s.fz*7,x+s.fx*11,z+s.fz*11,.22),1,s.name)
      }
    }
  }
  assert.equal(bars,23)
  t.diagnostic(bars+' 条白线 '+checks+' 个铺装见证点')
})

test('每条白条均只横过实际同向路带，皇岗路两条单向独立，沙嘴南侧不补信号',()=>{
  for(const [index,expected] of incoming){
    const bars=approaches(index)
    const matched=[]
    for(const s of bars){
      const hits=new Set()
      for(const [id,r] of osm.roads.entries()){
        if(r.bridge || r.layer || r.tunnel || ['pedestrian','footway','cycleway'].includes(r.t))continue
        for(let j=1;j<r.p.length;j++){
          const [x,z]=r.p[j-1],[u,v]=r.p[j]
          if(crossingFraction(s,x/5,z/5,u/5,v/5)!==null) hits.add(id)
          if(!r.oneway && crossingFraction(s,u/5,v/5,x/5,z/5)!==null)
            assert.fail('停止线不应额外触及背向路带 '+s.name+' '+id)
        }
      }
      assert.equal(hits.size,1,s.name)
      matched.push(...hits)
      const road=osm.roads[hits.values().next().value]
      assert.equal(road.n,streetCrossings[index]['name'+s.axis])
      if(index===89 && s.axis==='B') {
        assert.ok(road.oneway && road.t==='trunk' && road.w===10.5)
        assert.ok(s.length*5<=10.5)
      }
    }
    assert.deepEqual(new Set(matched),new Set(expected))
  }
  const south=crossingLegs().find(q=>q.index===37 && q.axis==='A' && q.sign===1)
  assert.ok(south && !south.stop)
})

test('四角转向连接线 12 条，循中线和两侧偏移行驶不误罚，弯道临近处不触发直行辅助急停',t=>{
  let samples=0,closest=Infinity
  for(const [index,ids] of bends){
    const bars=approaches(index),now=allRed(bars[0])
    const links=turningLinks(streetCrossings[index])
    assert.equal(links.length,ids.reduce((n,id)=>n+osm.roads[id].p.length-1,0))
    for(const s of bars) assert.equal(s.color(now/1000),'red')
    for(const id of ids) for(const off of [-1.5,0,1.5]){
      const judge=makeRoadJudge()
      const road=osm.roads[id]
      assert.ok(!road.n && !road.bridge && !road.tunnel)
      const path=offsetPolyline(road.p,off)
      for(let j=1;j<path.length;j++){
        const [x,z]=path[j-1], [u,v]=path[j]
        const n=Math.ceil(Math.hypot(u-x,v-z)/.4),yaw=Math.atan2(u-x,v-z)
        assert.equal(driveSweep(x/5,z/5,u/5,v/5,.22),1,'辅助路 '+id)
        for(const s of bars)assert.equal(crossingFraction(s,x/5,z/5,u/5,v/5),null)
        for(let k=1;k<=n;k++){
          const a=(u-x)/(5*n),b=(v-z)/(5*n)
          const px=x/5+k*a,pz=z/5+k*b
          const result=judge.step({x:px,z:pz,prevX:px-a,prevZ:pz-b,yaw,speed:8,dt:.05,now})
          assert.ok(!result.events.includes('red'),'弯道 '+id+' 侧移 '+off)
          if(result.redAhead)closest=Math.min(closest,result.signalDistanceM)
          samples++
        }
      }
    }
  }
  assert.ok(closest>6 && closest<20)
  assert.ok(samples>6900)
  t.diagnostic(samples+' 帧，最近的直行红灯提示保留至 '+closest.toFixed(2)+' 米')
})
