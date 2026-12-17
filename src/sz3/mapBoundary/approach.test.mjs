import test from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../../../public/chunks/manifest.json' with {type:'json'}
import {streetTerrain} from '../../maps/streetGrid.js'
import {SCENE_BOUNDS, inSceneBounds} from '../geo/scale.js'
import {LOCS, DELIVERY_DESTS, SPAWN} from '../locations.js'
import {trialBays, ownedBay} from '../avenue/parkingBays.js'
import {ALL_ROADS} from '../streetData.js'
import {solidAt, driveSweep} from '../collision/world.js'
import {docks} from '../cycling/docks.js'
import {buildBoundary} from './geometry.js'
import {createBoundaryHint, queryBoundary} from './boundary.js'

const city = buildBoundary(manifest)
test('场景、出生点、互动与送达地点、车位均落在开发范围内', () => {
  assert.deepEqual(manifest.bounds, SCENE_BOUNDS)
  assert.equal(manifest.tileMeters / manifest.tileSize, 5)
  const points = [SPAWN, ...[...LOCS,...DELIVERY_DESTS].map(p=>p.pos),
    ...[...trialBays,ownedBay,...docks].map(p=>[p.x,p.z])]
  for (const [x,z] of points) {
    const {inside,distanceM} = queryBoundary(city,x,z)
    assert.ok(inside && distanceM > 50, [x,z].join(','))
  }
  for (const r of ALL_ROADS) for (const [x,z] of r.pts) {
    if (inSceneBounds(x,z,-4)) assert.ok(city.contains(x,z), r.name)
  }
})

test('真实西南缺片仍有步行和车辆净空，开发边界不可用作碰撞墙', () => {
  for (const z of [-1,0,1,20]) {
    const x = -1050
    assert.ok(inSceneBounds(x,z,-4.24) && streetTerrain(x,z))
    assert.ok(!solidAt(x,z,.071))
    assert.equal(driveSweep(x,z-.275,x,z+.275,.188),1)
    assert.deepEqual(queryBoundary(city,x,z), {inside:z<=0,distanceM:Math.abs(z)*5,nx:0,nz:1})
  }
})

test('西南凹角取端点距离，缺片外侧取最近线段，分片接缝不参与', () => {
  const corner = queryBoundary(city,-897,-4)
  assert.ok(corner.inside && corner.distanceM === 25)
  assert.ok(Math.hypot(corner.nx+.6,corner.nz-.8)<1e-12)
  assert.deepEqual(queryBoundary(city,-904,3), {inside:false,distanceM:15,nx:0,nz:1})
  assert.deepEqual(queryBoundary(city,-899,20), {inside:true,distanceM:5,nx:-1,nz:0})
  assert.ok(queryBoundary(city,-850,0).distanceM > 100)
})

test('清单前沿用场景矩形，步行与车辆硬限前提示，清单接管不重发', () => {
  const {xmin,zmin} = SCENE_BOUNDS
  const x = xmin+10, z = -250
  for (const area of [null,city]) {
    for (const m of [50,21.2,20.8,10,0,-1]) {
      const hit = queryBoundary(area,xmin+m/5,z)
      assert.equal(hit.inside,m>=0)
      assert.ok(Math.abs(hit.distanceM-Math.abs(m)) < 1e-9)
      assert.deepEqual([hit.nx,hit.nz],[-1,0])
    }
  }
  assert.equal(queryBoundary(null,x,zmin+1).inside,true)
  assert.equal(queryBoundary(city,x,zmin+1).inside,false)
  let current = null
  const seen = []
  const update = createBoundaryHint(t=>seen.push(t),()=>current)
  update(x+.01,z)
  assert.equal(seen.length,0)
  update(x,z)
  assert.deepEqual(seen,['前方待开发'])
  current = city
  update(x-2,z)
  assert.equal(seen.length,1)
})

const tiles = []
for (let ix=-1; ix<=1; ix++) for (let iz=-1; iz<=1; iz++) {
  if (ix || iz) tiles.push({ix,iz})
}
tiles.push({ix:2,iz:2},{ix:-1,iz:0})
const ring = buildBoundary({tileSize:20,tiles})

test('闭边、内部接缝、洞内和凹角两侧都给出朝外单位法向', () => {
  for (const [x,z,inside,distanceM,nx,nz] of [
    [-10,0,true,50,-1,0], [-1,8,true,5,1,0], [0,8,true,0,1,0],
    [1,8,false,5,1,0], [18,10,false,10,-1,0], [8,19,false,5,0,-1],
    [10,-1,true,5,0,1], [-3,-4,true,25,.6,.8], [43,-24,false,25,.6,-.8],
    [0,0,true,0,Math.SQRT1_2,Math.SQRT1_2], [50,41,true,5,0,-1],
  ]) {
    const hit = queryBoundary(ring,x,z)
    assert.equal(hit.inside,inside)
    assert.equal(hit.distanceM,distanceM)
    assert.ok(Math.hypot(hit.nx-nx,hit.nz-nz)<1e-12, [x,z].join(','))
  }
  const corner = queryBoundary(ring,40,40)
  assert.equal(corner.distanceM,0)
  assert.equal(ring.contains(40+corner.nx,40+corner.nz),false)
})

test('索引与绘图边全量投影一致，覆盖裁剪、断行、远处离岛、负坐标', () => {
  const sparse = buildBoundary({tileSize:20,tiles:[...tiles,{ix:100000,iz:-200000}]})
  const clipped = buildBoundary({tileSize:20,tiles,bounds:{xmin:-13,zmax:33}})
  for (const area of [city,ring,sparse,clipped]) {
    const samples = [[-1e6,2e6],[2000001,-3999999],[50,-7]]
    for (const [l,t,r,b] of area.edges) {
      for (const offset of [-.25,0,.25]) {
        samples.push([l+offset,t-offset],[(l+r)/2+offset,(t+b)/2+offset])
      }
    }
    for (const [x,z] of samples) {
      const expected = area.rows.some(([l,t,r,b])=>x>=l && x<=r && z>=t && z<=b)
      let d = Infinity
      for (const [l,t,r,b] of area.edges) {
        d = Math.min(d,Math.hypot(Math.max(l-x,0,x-r),Math.max(t-z,0,z-b)))
      }
      const hit = queryBoundary(area,x,z)
      assert.equal(hit.inside,expected)
      assert.ok(Math.abs(hit.distanceM-d*5)<1e-8)
      assert.ok(Math.abs(Math.hypot(hit.nx,hit.nz)-1)<1e-12)
      assert.ok(area.within(x,z,d+1e-8))
      if (d>0) assert.ok(!area.within(x,z,d-1e-8))
    }
  }
})

test('缺失或损坏的清单回退，异常坐标不发出引导', () => {
  for (const data of [null,{tileSize:1,tiles:[null]},{tileSize:1,tiles,preview:true}]) {
    assert.equal(buildBoundary(data),null)
  }
  for (const x of [NaN,Infinity,undefined]) {
    assert.equal(queryBoundary(city,x,0),null)
    assert.equal(queryBoundary(null,0,x),null)
    assert.ok(!city.within(x,0,10))
  }
})
