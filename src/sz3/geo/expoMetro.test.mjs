import {test} from 'node:test'
import assert from 'node:assert/strict'
import {METRO_LAYOUT} from '../collision/metroLayout.js'
import {solidAt,sweepAt} from '../collision/world.js'
import {TRANSIT,CONTRACTS} from '../life/contracts.js'
import {stationFootway,onVerifiedWalk} from '../../maps/verifiedFootways.js'
import {streetTerrain,walkable} from '../../maps/streetGrid.js'
import {streetFloorAt} from './streetFloor.js'
import {pedestrianGround} from '../avenue/walkSafety.js'
import {sceneDistanceMeters,sceneToWgs84} from './scale.js'
import {dEntrance,expoArrival,expoGate} from './expoMetro.js'
import {drawExit,pickedExit} from '../mapBoundary/icons.js'
import {LabelLayout} from './labelLayout.js'
import {mapPalette} from '../mapBoundary/palette.js'

test('D 口的地铁换乘、任务与标记共用站口前方可达点，场景只生成一座亭子',()=>{
  const list=METRO_LAYOUT.filter(g=>g.station==='会展中心'&&g.exit==='D')
  assert.equal(list.length,1)
  const [m]=list
  assert.deepEqual(sceneToWgs84(dEntrance.x,dEntrance.z),{lat:22.5365178,lon:114.0560654})
  assert.ok(m.x>27&&m.x<28.5&&m.z>-68&&m.z<-65&&m.boardSide===-1)
  assert.ok(solidAt(m.x,m.z,.08))
  const arrival=TRANSIT.find(t=>t.id==='expo')
  assert.equal(arrival.pos,expoArrival.pos)
  const steps=CONTRACTS.flatMap(c=>c.steps).filter(s=>s.name===arrival.name)
  assert.ok(steps.length)
  for(const step of steps)assert.deepEqual(step.pos,arrival.pos)
  const [x,z]=arrival.pos
  assert.ok(sceneDistanceMeters(x,z,dEntrance.x,dEntrance.z)<1.5)
  assert.ok(walkable(x,z)&&!solidAt(x,z,.2)&&pedestrianGround(x,z))
  assert.ok(Math.abs(streetFloorAt(x,z)-m.ground)<1e-7)
  const face=(x-m.x)*Math.sin(m.yaw)+(z-m.z)*Math.cos(m.yaw)
  assert.ok(face>.72&&face<.94)
  const range=Math.hypot(x-m.x,z-m.z)
  assert.ok(((x-m.x)*Math.sin(arrival.yaw)+(z-m.z)*Math.cos(arrival.yaw))/range>.98)
})

test('中心五路东侧单独复核 1.7 米通行带。禁止切入玻璃亭、桥墩和星河侧墙',()=>{
  const [[ax,az],[bx,bz]]=stationFootway
  for(const d of [-.169,0,.169]){
    assert.equal(sweepAt(ax+d,az,bx+d,bz,.085),1)
    for(let i=0;i<=800;i++){
      const x=ax+(bx-ax)*i/800+d,z=az+(bz-az)*i/800
      assert.ok(onVerifiedWalk(x,z)&&streetTerrain(x,z)&&walkable(x,z)&&pedestrianGround(x,z))
      assert.equal(streetFloorAt(x,z),expoGate.ground)
    }
  }
  for(const [x,z] of [[expoGate.x,expoGate.z],[28.04,-65.31],[29.02,-66.7]]){
    assert.ok(!onVerifiedWalk(x,z)&&solidAt(x,z,.06))
  }
})

test('大地图 D 口可点，遮挡、局部退让或缩小后只响应实际出现的标记',()=>{
  const ctx=new Proxy({measureText:t=>({width:t.length*12})},{get:(o,k)=>o[k]||(()=>{})})
  for(const [w,h] of [[357,770],[826,348],[1180,690]]){
    for(const minute of [0,600]){
      const labels=new LabelLayout(w,h)
      const draw=pxPerU=>drawExit(ctx,{pxPerU},mapPalette(minute),()=>[140,165],labels.place.bind(labels))
      assert.equal(draw(3),null)
      const gate=draw(8)
      assert.ok(gate.caption)
      const tap=pickedExit(gate,140,165)
      assert.equal(tap.name,'会展中心站 D 口')
      assert.equal(tap.pos,expoArrival.pos)
      assert.equal(pickedExit(gate,152,138),tap)
      assert.equal(pickedExit(gate,160,165),null)
      assert.equal(draw(8),null)
      labels.reset(w,h)
      labels.reserve(140,137,8,8)
      const p=draw(8)
      assert.equal(p.caption,0)
      assert.equal(pickedExit(p,140,138),null)
      assert.equal(pickedExit(null,140,165),null)
      labels.reset(w,h)
      labels.reserve(140,165,48,44)
      assert.equal(draw(8),null)
    }
  }
})
