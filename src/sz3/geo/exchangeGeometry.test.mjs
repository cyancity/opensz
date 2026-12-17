import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Raycaster, Vector3 } from 'three'
import osm from '../../sz/futian-osm.json' with { type:'json' }
import poi from '../../sz/futian-poi.json' with { type:'json' }
import { CollisionGrid } from '../collision/grid.js'
import { resolveLandmarkHeights } from './landmarkHeights.js'
import { perimeter } from './metricAxis.js'
import { exchangeAxes } from './exchangeLayout.js'
import { exchangeBatches, gardenSpans, updateExchangeVisibility } from './exchangeGeometry.js'
import { clipFacadeEdges, buildFacadeGeometry } from './facadeEdges.js'

const raw=osm.buildings.find(row=>row.n==='深圳证券交易所')
const original=structuredClone(raw)
const rows=resolveLandmarkHeights(osm.buildings,poi.buildings)
const way=id=>rows.find(row=>row.wayId===id)
const shaft=way(529086136),plate=way(923157986),fund=way(529086137)
const batches=exchangeBatches(rows)
const models=batches.map(b=>{
  const m=new Mesh(b.geometry)
  m.name=b.name
  m.userData={detail:b.detail,cell:b.cell}
  m.updateMatrixWorld()
  return m
})
const near=(a,b,delta=0.002)=>assert.ok(Math.abs(a-b)<delta,a+' versus '+b)

test('the plate stays centred on the tagged tower after matching the original footprint',()=>{
  const s=exchangeAxes(shaft.p),p=exchangeAxes(plate.p)
  assert.deepEqual(raw,original)
  assert.equal(osm.buildings[plate.sourceIndex],raw)
  assert.equal(plate.sourceIndex,shaft.parentIndex)
  assert.equal(plate.p.length,5)
  assert.deepEqual(plate.p[0],plate.p.at(-1))
  near(p.a[0],s.a[0])
  near(p.a[1],s.a[1])
  near(p.yaw,s.yaw,1e-8)
  near(p.halfWidth-s.halfWidth-17,36)
  near(p.halfDepth-s.halfDepth,22)
  near(plate.extent.area,4*p.halfWidth*p.halfDepth)
  assert.deepEqual([shaft.baseM,shaft.h,plate.baseM,plate.h,fund.h],[0,245.8,36,64,208])
  // Guests can pass under the cantilever, but cannot walk through the core.
  const grid=new CollisionGrid()
  for(const b of [plate,shaft]) grid.polygon(b.p.map(([x,z])=>[x/5,z/5]),b.h/5,b.baseM/5)
  function blocked(dx,dz,y) {
    const [x,,z]=p.at(dx,0,dz)
    return grid.at(x/5,z/5,0.07,y/5)
  }
  assert.ok(blocked(0,0,0))
  for(const d of [-1,1]) {
    assert.equal(blocked(72*d,0,0),false)
    assert.equal(blocked(72*d,0,41),true)
    assert.equal(blocked(0,47*d,39),true)
    assert.equal(blocked(0,58*d,39),false)
  }
})

test('the silver grid leaves the original tower glass exposed between its members',()=>{
  const facade=new Mesh(buildFacadeGeometry(clipFacadeEdges([shaft])[0],1))
  const edge=perimeter(shaft)
  for(let i=0;i<4;i++) {
    const axis=edge(i),h=plate.h+(shaft.h-plate.h)*12.5/39
    const first=x=>new Raycaster(new Vector3(...axis.at(x,h,5)),
      new Vector3(axis.v,0,-axis.u),0,8).intersectObjects([facade,models[0]],false)[0]
    const clear=first(axis.length*5.5/12)
    assert.equal(clear?.object,facade)
    near(clear.distance,5)
    const grid=first(axis.length/2)
    assert.equal(grid?.object,models[0])
    near(grid.distance,5-0.79)
  }
  facade.geometry.dispose()
})

test('the ribbon wraps all four elevations below the truss while keeping street clearance',()=>{
  const ribbon=models.find(m=>m.name.includes('red ribbon'))
  const axis=exchangeAxes(plate.p)
  const soffit=new Raycaster(new Vector3(...axis.at(58,1.65,0)),new Vector3(0,1,0))
  const underside=soffit.intersectObject(models[0],false)[0]
  near(underside.point.y,35.87)
  const edge=perimeter(plate)
  for(let i=0;i<4;i++) {
    const wall=edge(i),dir=new Vector3(wall.v,0,-wall.u)
    // The exact midline can fall on one of the projecting panel joints.
    const first=y=>new Raycaster(new Vector3(...wall.at(wall.length/2+0.61,y,4)),dir,0,6)
      .intersectObjects(models,false)[0]
    assert.equal(first(36.8)?.object,ribbon)
    near(first(38.75).distance,4-1.04)
    assert.equal(first(15),undefined)
  }
})

test('the three projections on the SBF parcel remain separated by four glazed volumes',()=>{
  const axis=exchangeAxes(fund.p),levels=gardenSpans(fund.h)
  const visible=new Set()
  assert.equal(levels.length,3)
  const p=models[3].geometry.attributes.position
  for(let i=0;i<p.count;i++) {
    const dx=p.getX(i)-axis.a[0],dz=p.getZ(i)-axis.a[1]
    const u=Math.abs(dx*axis.u+dz*axis.v),v=Math.abs(dz*axis.u-dx*axis.v)
    if(u<axis.halfWidth+1 && v<axis.halfDepth+1) continue
    const idx=levels.findIndex(({bottom,pitch})=>p.getY(i)>=bottom-0.001&&p.getY(i)<=bottom+pitch*5+0.001)
    assert.ok(idx>=0,'outlying balcony on the plain glass floors')
    visible.add(idx)
  }
  assert.equal(visible.size,3)
  assert.deepEqual(exchangeBatches([]),[])
})

test('the details stay within their host cells and the combined GPU buffer budget',()=>{
  let bytes=0,triangles=0
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  assert.equal(batches.length,5)
  for(const {geometry:g,cell} of batches) {
    const [tx,tz]=cell.split('_').map(Number)
    const {min,max}=g.boundingBox
    assert.ok(min.x>=500*tx && max.x<500*(tx+1))
    assert.ok(min.z>=500*tz && max.z<500*(tz+1))
    assert.ok(min.y>0 && max.y<245.801)
    const {position:p,normal:n,color}=g.attributes
    assert.ok(color.normalized&&color.array instanceof Uint8Array)
    assert.ok(g.index.array instanceof Uint16Array)
    assert.equal(n.count,p.count)
    assert.equal(p.count,color.count)
    for(const attr of [...Object.values(g.attributes),g.index]) bytes+=attr.array.byteLength
    triangles+=g.index.count/3
    for(let j=0;j<g.index.count;j+=3) {
      const i=g.index.getX(j)
      a.fromBufferAttribute(p,i)
      b.fromBufferAttribute(p,g.index.getX(j+1)).sub(a)
      c.fromBufferAttribute(p,g.index.getX(j+2)).sub(a)
      assert.ok(b.cross(c).dot(a.fromBufferAttribute(n,i))>1e-8,'invalid or zero-area triangle')
      near(a.length(),1)
    }
  }
  assert.ok(triangles<=12500)
  assert.ok(bytes<768*1024)
})

test('distance, per-tile occlusion and static fallback choose complete batches',()=>{
  const tiles=[{name:'City -2_-3 L1',visible:true},{name:'City -1_-3 L0',visible:true}]
  const eye=new Vector3(-667,2,-975)
  function count(owners,horizon=1100) {
    updateExchangeVisibility(models,eye,horizon,3,owners)
    return models.filter(m=>m.visible).length
  }
  assert.equal(count(tiles),5)
  tiles[0].visible=false
  assert.equal(count(tiles),2)
  assert.equal(count([]),0)
  assert.equal(count(undefined),5)
  updateExchangeVisibility(models,eye,1100,3,undefined,100)
  assert.equal(models.filter(m=>m.visible).length,3,'subpixel joints should drop before the silhouettes')
  eye.z=-600
  assert.equal(count(undefined),3)
  assert.equal(count(undefined,420),0)
  eye.z=300
  assert.equal(count(undefined),0)
})
