import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BRIDGE_LIST, walkable } from '../../maps/streetGrid.js'
import { START, END, STOPS, SHELTERS, EDGE, laneAt, roadZ, slopeAt } from '../avenue/axis.js'
import { directionPanels } from '../avenue/boulevardDetails.js'
import { fleetShape } from '../avenue/fleetShapes.js'
import { LOCS, LOC_MAP, SPAWN, DELIVERY_DESTS } from '../locations.js'
import { TRANSIT, CONTRACTS } from '../life/contracts.js'
import { CollisionGrid } from './grid.js'
import { avenueLamps, avenueTrees, BRIDGES, gantryAt } from './avenueLayout.js'
import { streetFurniture } from './streetLayout.js'
import {
  solidAt, sweepAt, supportAt, bridgeHeightAt, registerBox, nearestOpen, routeAround, routeClear,
} from './world.js'

const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, a+' 与 '+b+' 不等')

test('高速扫掠可以截获细柱、圆角、斜墙和上方的雨棚，支持移除', () => {
  const grid = new CollisionGrid()
  const pole = grid.pole(-4, 8, .03, 2)
  near(grid.sweep(-104,8,96,8,.07,0,0), 99.9/200)
  assert.equal(grid.sweep(-104,8.11,96,8.11,.07,0,0), 1)
  grid.remove(pole)
  grid.remove(pole)
  assert.equal(grid.cells.size, 0)
  const diagonal = grid.box(0, 0, 4, .2, 3, Math.PI/4)
  assert.equal(grid.at(1,-1,.065,0), true)
  assert.equal(grid.at(1,1,.065,0), false)
  near(grid.sweep(-2,0,2,0,.1,0,0), (2 - .2*Math.SQRT2)/4)
  grid.remove(diagonal)
  grid.box(0, 0, 2, 2, 1, 0, .7)
  assert.equal(grid.sweep(-2,0,2,0,.1,.3,.3), 1)
  near(grid.sweep(-2,0,2,0,.1,.2,1.2), .5)
  near(grid.sweep(-2,0,2,0,.1,1.5,.5), .5)
  near(grid.sweep(0,0,0,0,.1,1.5,.5), .5)
  near(grid.sweep(-2,1.06,2,1.06,.1,.8,.8), .23)
})

test('凹多边形保留内庭，不能抄近道穿过外墙', () => {
  const grid = new CollisionGrid()
  grid.polygon([[0,0],[3,0],[3,1],[1,1],[1,3],[0,3],[0,0]], 5)
  assert.equal(grid.at(2,2,.08,0), false)
  assert.equal(grid.at(.5,2,.08,0), true)
  assert.equal(grid.at(2,.5,.08,0), true)
  near(grid.sweep(3,2,-1,2,.1,0,0), 1.9/4)
})

test('深南大道中央花境与路边绿篱能落脚、能跳过，原地走过会被挡住', () => {
  const x = -91.55, z = roadZ(x,1)
  const bed = z - EDGE - .34, hedge = z + EDGE + .23
  assert.equal(solidAt(x,bed), true)
  near(supportAt(x,bed), .205)
  near(supportAt(x,hedge), .155)
  assert.equal(supportAt(x,bed,.07,.20), 0)
  assert.equal(solidAt(x,bed,.07,.205), false)
  assert.equal(solidAt(x,hedge,.07,.16), false)
  assert.ok(sweepAt(x,z-.75,x,z-2.75) < .5)
  assert.equal(sweepAt(x,z-.75,x,z-2.75,.07,.24), 1)
  assert.equal(solidAt(...SPAWN,.2), false)
  assert.equal(sweepAt(...SPAWN,-86,-199,.05,.34), 1)
})

test('杆件、公交站与人行天桥按实际轴线放置，树木避开站亭后窗', () => {
  for (const d of [-1,1]) {
    const trees = avenueTrees(d)
    for (const t of [...trees, ...avenueLamps(d)]) assert.equal(solidAt(t.x,t.z,.02,.32), true)
    for (const stop of STOPS) {
      const x = stop.x + d*(stop.half-.94)
      const gx = gantryAt(stop,d)
      assert.equal(solidAt(x, roadZ(x,d) + d*1.77, .02, .3), true)
      assert.equal(solidAt(gx, roadZ(gx,d) + d*1.79, .02, .3), true)
      for (const face of directionPanels(gx,d)) {
        assert.equal(solidAt(gx,face.z,.01,1.34),false)
        assert.equal(solidAt(gx,face.z,.01,1.59),true)
        assert.equal(solidAt(gx,face.z,.01,1.85),false)
      }
      // Two panels leave a 35 cm slit, with the pair of rails behind them.
      assert.equal(solidAt(gx,roadZ(gx,d),.01,1.59),false)
      assert.equal(solidAt(gx+d*.053,roadZ(gx,d),.01,1.653),true)
    }
    for (const [sx] of SHELTERS) {
      const x = sx+d*2, z = roadZ(x,d) + d*3.08, a = -Math.atan(slopeAt(x,d))
      assert.equal(solidAt(x + d*.24*Math.sin(a), z + d*.24*Math.cos(a), .02, .42), true)
      assert.equal(solidAt(x, z, .02, .66), true)
      assert.equal(solidAt(x, roadZ(x,d)+d*2.51, .15), false)
      assert.equal(trees.some(t => !t.palm && Math.abs(t.x-x) < 2.7), false)
    }
    for (const x of BRIDGES) {
      assert.equal(solidAt(x,roadZ(x,d) + d*3.33), true)
      assert.equal(solidAt(x,roadZ(x,d),.1,.2), false)
      assert.equal(solidAt(x,roadZ(x,d),.1,1.45), true)
    }
  }
})

test('以实际车身含后视镜、车顶设备的外包尺寸扫过双向四车道，指路牌底下净空足够',()=>{
  for(const kind of ['sedan','bus']){
    const geometry=fleetShape(kind,true)
    geometry.computeBoundingBox()
    const {min,max}=geometry.boundingBox
    geometry.dispose()
    const radius=Math.max(-min.x,max.x)/5
    const half=Math.max(-min.z,max.z)/5
    const roof=max.y/5
    assert.ok(roof>0 && roof<1.35 && radius>0 && half>radius)
    for(const d of [-1,1])for(const stop of STOPS){
      const x=gantryAt(stop,d)
      for(let lane=0;lane<4;lane++){
        const a=laneAt(x-d*half,d,lane), b=laneAt(x+d*half,d,lane)
        for(const y of [0,roof])assert.equal(sweepAt(a.x,a.z,b.x,b.z,radius,y),1,
          [kind,stop.name,d,lane,y].join())
      }
    }
  }
})

test('城市街具、地铁口、路牌和河桥护栏有实体，桥面中心开放', () => {
  const {trees,lamps} = streetFurniture()
  for (const p of [lamps[0], lamps.at(-1), trees[0], trees.at(-1)]) assert.equal(solidAt(p.x,p.z), true)
  assert.equal(solidAt(-123.82,168.5), true) // 石厦 A 口
  assert.equal(solidAt(-66,-194,.02,.4), true) // 益田路牌
  const b = BRIDGE_LIST.find(q => q.x === -217.5 && q.z === -167.9)
  const crown=bridgeHeightAt(b.x,b.z)
  assert.ok(crown>.0775&&crown<.32)
  for(const sign of [-1,1]){
    const at=t=>bridgeHeightAt(b.x+sign*t*Math.sin(b.yaw),b.z+sign*t*Math.cos(b.yaw))
    assert.ok(at(b.len/2)<crown)
    assert.ok(Math.abs(at(b.len/2-.05)-at(b.len/2+.05))<.002)
  }
  assert.equal(solidAt(b.x,b.z), false)
  const u = b.w/2-.08
  assert.equal(solidAt(b.x + Math.cos(b.yaw)*u,b.z - Math.sin(b.yaw)*u), true)
})

test('GLB 与沿街的 OSM 楼体不可穿行，会展北广场、桥下和车库门外可以走', () => {
  for (const [x,z] of [[0,0],[-91,-70],[-4.6,-280],[-996.4,-307.9],[-996.4,-291.04],[-39,-54]]) {
    assert.equal(solidAt(x,z,.1,.32), true, [x,z].join())
  }
  // 真实北广场和侧面装卸口开放，入口内墙与展厅不可穿行。
  for(const [x,z] of [[-2.3,-153.1],[-2,-130],[-1.8,-108],[-1.6,-90],[43,-129],[-137,-138]]) {
    assert.equal(solidAt(x/5,z/5,.071),false,[x,z].join())
  }
  assert.equal(solidAt(-1.3/5,-58/5,.071,1.5),false)
  assert.equal(solidAt(-1.3/5,-56.6/5,.071,1.5),true)
  assert.equal(solidAt(65/5,-103/5),true)
  for(const x of [-55.4,46.3]) {
    assert.equal(solidAt(x/5,-42,.071,0),false)
    assert.equal(solidAt(x/5,-42,.071,1),false)
    assert.equal(solidAt(x/5,-42,.071,1.94),true)
  }
  const [x,z] = LOC_MAP.cafe.pos
  assert.equal(solidAt(x,z-.57), true)
  assert.equal(solidAt(x,z), false)
  const free = nearestOpen(0,0,.2,walkable)
  assert.equal(walkable(...free) && !solidAt(...free,.2), true)
})

test('沿全长核查八条机动车道、两侧步行通道、七个路口和十四道斑马线', () => {
  const p = {}
  for (const d of [-1,1]) {
    for (let x = START; x <= END; x += .2) {
      for (let l = 0; l < 4; l++) {
        laneAt(x,d,l,p)
        if (solidAt(x,p.z,.22) || !walkable(x,p.z)) assert.fail('机动车道受阻 '+[x,d,l])
      }
      const z = roadZ(x,d) + d*2.51
      if (solidAt(x,z,.085) || !walkable(x,z)) assert.fail('步行通道受阻 '+[x,d])
    }
    for (const s of STOPS) {
      for (const x of [s.x, s.x-d*(s.half-.57)]) {
        assert.ok(routeClear(x,roadZ(x,-1)-2.51,x,roadZ(x,1)+2.51), s.name)
      }
    }
  }
})

test('步道之间的带路经由斑马线，动态注册与移除后的路径会即时生效', () => {
  const x = -488
  const a = [x,roadZ(x,1)+2.51], b = [x,roadZ(x,-1)-2.51]
  const path = routeAround(...a,...b)
  assert.deepEqual(path.at(-1), b)
  assert.ok(path.some(([cx],i) => cx === path[i-1]?.[0] && STOPS.some(s => Math.abs(Math.abs(s.x-cx)-s.half+.57) < .001)))
  const dest = [-81.9,roadZ(-81.9,1)+2.51]
  assert.equal(routeClear(...SPAWN,...dest), true)
  const release = registerBox({x:-88,z:-195.51,w:.36,d:.36,height:1,yaw:.34})
  try {
    assert.equal(routeClear(...SPAWN,...dest), false)
    const reroute = routeAround(...SPAWN,...dest)
    assert.ok(reroute.length > 1)
    assert.deepEqual(reroute.at(-1), dest)
  } finally { release() }
  assert.equal(routeClear(...SPAWN,...dest), true)
  const extra = (x,z) => Math.hypot(x+88,z+195.51) > .3
  assert.ok(routeAround(...SPAWN,...dest,.085,extra).length > 1)
  assert.deepEqual(routeAround(...SPAWN,0,0), [])
})

test('所有商店、任务、站点及配送目标可以相互抵达，每段都符合地形与碰撞约束', t => {
  const locations = [...LOCS,...DELIVERY_DESTS,...TRANSIT,...CONTRACTS.flatMap(c => c.steps)]
  const unique = [...new Map(locations.map(o => [o.pos.join(),o])).values()]
  const start = performance.now()
  for (const a of unique) {
    assert.equal(solidAt(...a.pos,.2), false, a.name)
    assert.equal(walkable(...a.pos), true, a.name)
    for (const b of unique) {
      const desc = a.name+' → '+b.name
      const path = routeAround(...a.pos,...b.pos)
      assert.deepEqual(path.at(-1),b.pos,desc)
      let last = a.pos
      for (const q of path) {
        assert.ok(routeClear(...last,...q),desc)
        last = q
      }
    }
  }
  t.diagnostic(unique.length**2+' 条路线合计 '+(performance.now()-start).toFixed(1)+' ms')
})

test('大道密集区的点查询与短程扫掠性能', t => {
  const n = 100000
  for (const sweep of [false,true]) {
    let hits = 0
    const t0 = performance.now()
    for (let i = 0; i < n; i++) {
      const x = -120 + (i%590)*.1, z = roadZ(x,1) + 1.3 + (i%30)*.03
      if (sweep ? sweepAt(x,z,x+.03,z+.07) < 1 : solidAt(x,z)) hits++
    }
    const elapsed = performance.now()-t0
    assert.ok(hits > 0 && hits < n)
    assert.ok(elapsed < 2000, '平均每次应快于 20 微秒')
    t.diagnostic(n+' 次'+(sweep ? '扫掠' : '点查询')+'共 '+elapsed.toFixed(1)+' ms')
  }
})
