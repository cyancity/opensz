import test from 'node:test'
import assert from 'node:assert/strict'
import { onAvenue, turnAt, STOPS, roadZ } from './axis.js'
import { pedestrianGround } from './walkSafety.js'
import { INTERSECTIONS } from '../streetData.js'
import { streetFurniture } from '../collision/streetLayout.js'
import { solidAt } from '../collision/world.js'
import { gantryAt } from '../collision/avenueLayout.js'
import { SIGNAL, streetCrossings, streetSignals, crossingLegs } from './signalLayout.js'

test('双线金田路与福华路只生成一个路口，两个角点均有灯',()=>{
  const match=s=>[s.nameA,s.nameB].sort().join('/')==='福华路/金田路'
  assert.ok(INTERSECTIONS.filter(match).length>1)
  assert.equal(streetCrossings.filter(match).length,1)
  const lights=streetSignals.filter(s=>match(streetCrossings[s.index]))
  assert.equal(lights.length,2)
  assert.notEqual(lights[0].green,lights[1].green)
})

test('通用灯移到路肩并同步碰撞，旧路中位置不留隐形柱',()=>{
  assert.ok(streetSignals.length>100)
  const {lamps,trees}=streetFurniture()
  for(const s of streetSignals) {
    const {x,z,yaw}=s
    assert.ok(pedestrianGround(x,z))
    assert.equal(onAvenue(x,z,2.2)||turnAt(x,z,.5),false)
    assert.ok(!lamps.some(p=>Math.hypot(p.x-x,p.z-z)<.35))
    assert.ok(!trees.some(p=>Math.hypot(p.x-x,p.z-z)<.35))
    assert.ok(solidAt(x,z,.01))
    const u=SIGNAL.width*.42
    assert.ok(solidAt(x+u*Math.cos(yaw),z-u*Math.sin(yaw),.005,SIGNAL.motor))
  }
  for(const [x,z] of [[70.885,-87.459],[164.467,34.094],[173.383,41.053]]) {
    assert.equal(pedestrianGround(x,z),0)
    assert.equal(solidAt(x,z,.04),false)
  }
})

test('通用斑马线不压到精修的深南大道或转向匝道',()=>{
  const legs=crossingLegs()
  assert.ok(legs.length>250)
  for(const {x,z,dx,dz,span,count} of legs) {
    for(let k=0;k<count;k++) {
      const t=span*(k/(count-1)-.5),u=x-dz*t,v=z+dx*t
      assert.equal(onAvenue(u,v,2.2)||turnAt(u,v,.5),false)
    }
  }
})

test('大道每个方向的信号和龙门架仍有支柱，天桥下无额外阻挡',()=>{
  for(const d of [-1,1]) {
    for(const s of STOPS) {
      const gx=gantryAt(s,d),fx=s.x+d*(s.half-.94)
      assert.ok(solidAt(gx,roadZ(gx,d)+d*1.79,.02))
      assert.ok(solidAt(fx,roadZ(fx,d)+d*1.77,.02))
    }
    for(const x of [101.076,106,112.081,123.078]) {
      assert.equal(solidAt(x,roadZ(x,d)+d*.85,.18,.35),false)
    }
  }
})
