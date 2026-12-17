import {test} from 'node:test'
import assert from 'node:assert/strict'
import {walkable} from '../../../maps/streetGrid.js'
import {solidAt,routeClear,routeAround,sweepAt} from '../../collision/world.js'
import {LOCS,DELIVERY_DESTS} from '../../locations.js'
import {PLAZA_BRIDGES} from '../centralPlazaLayout.js'
import {streetGeometry} from './geometry.js'
import {
  WEST,EAST,NORTH,SOUTH,ROAD,WALK,PAINT,HALF,arms,armPoint,mainPoint,
  depth,crossings,footBlocks,signalPoles,
} from './layout.js'

const scene=([x,z])=>[x/5,z/5]
const point=[-1,-44.9]

test('福华三路的四个路口与六条支路都能通过，正门引导线可达展会任务',()=>{
  assert.equal(arms(-1).length,4)
  assert.equal(arms(1).length,2)
  assert.deepEqual(crossings.map(c=>c.way),[692087664,853337025,692087665,692087667])
  assert.deepEqual(arms(-1).map(j=>j.direction),[0,-1,1,-1])
  for(const c of crossings){
    assert.ok(Math.abs(c.atOffset(0))>100)
    for(let i=1;i<c.points.length;i++){
      const a=scene(c.points[i-1]), b=scene(c.points[i])
      assert.ok(routeClear(...a,...b,.13))
      assert.equal(sweepAt(...a,...b,.15),1)
    }
  }
  for(const {x,z} of signalPoles) assert.equal(solidAt(x/5,z/5,.02),true)
  for(const d of [-1,1]) for(const j of arms(d)){
    const a=scene(armPoint(j,d,1)),b=scene(armPoint(j,d,depth(j,d)-1))
    assert.equal(sweepAt(...a,...b,.28),1)
    assert.ok(routeClear(...a,...b,.12))
  }
  for(const [a,b] of [[point,[0,-34]],[[0,-34],point]]){
    const path=routeAround(...a,...b)
    assert.deepEqual(path.at(-1),b)
    assert.ok(path.some(([x,z])=>Math.abs(x)>20 && z< -39 && z> -44))
  }
  for(const p of [...LOCS,...DELIVERY_DESTS]){
    const [x,z]=p.pos
    if(x<WEST/5 || x>EAST/5 || z>SOUTH/5 || z<NORTH/5) continue
    assert.equal(solidAt(x,z,.1),false,p.name)
    assert.ok(walkable(x,z),p.name)
    assert.deepEqual(routeAround(...point,x,z).at(-1),p.pos,p.name)
  }
})

test('皇庭周边铺装与原有地块相接，保留天桥下的地面通道',()=>{
  const block=footBlocks(-1).find(b=>b.frontage)
  for(const [x,z] of [[-130,-232],[117,-235],[-89,-224.32],[77,-224.32]]){
    assert.ok(block.points.some(([u,v])=>u===x && v===z))
  }
  assert.ok(ROAD>.25 && ROAD<PAINT && PAINT<WALK && WALK<.348)
  for(const b of PLAZA_BRIDGES){
    const [x,,z]=b.at(b.length/2,0,0)
    assert.equal(solidAt(x/5,z/5,.1),false)
  }
})

test('福华三路的合批几何面无缺失坐标、翻面和退化三角形',()=>{
  const geometry=streetGeometry()
  assert.equal(Object.keys(geometry).length,4)
  for(const [name,mesh] of Object.entries(geometry)){
    const {position,normal,color,uv}=mesh.attributes
    assert.equal(uv.count,position.count)
    assert.equal(color.count,position.count)
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(uv.array.every(Number.isFinite))
    for(let i=0;i<normal.count;i++){
      const x=normal.getX(i),y=normal.getY(i),z=normal.getZ(i)
      if(name==='road'||name==='walk') assert.ok(y>0)
      assert.ok(x*x+y*y+z*z>.99)
    }
    mesh.dispose()
  }
})
