import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CollisionGrid } from '../collision/grid.js'
import { resolveLandmarkHeights } from './landmarkHeights.js'
import { buildPlazaBatches } from './centralPlazaModel.js'
import { addCentralPlazaColliders, PLAZA_BRIDGES, perimeter, plazaBridgeSupport, plazaFronts } from './centralPlazaLayout.js'
import osm from '../../sz/futian-osm.json' with { type: 'json' }
import poi from '../../sz/futian-poi.json' with { type: 'json' }

const rows = resolveLandmarkHeights(osm.buildings,poi.buildings)
const row = id => rows.find(b => b.wayId === id)
const grid = new CollisionGrid()
addCentralPlazaColliders(grid)
const at = (a, x, y, z) => {
  const [u,,v] = a.at(x,y,z)
  return grid.at(u/5,v/5,0.055,y/5)
}

test('local POI types identify the office and hotel. All exterior axes face out', () => {
  assert.equal(poi.buildings.find(b=>b.id===776141683).bt,'hotel')
  assert.equal(poi.buildings.find(b=>b.id===776141684).bt,'commercial')
  for (const id of [193921212,193923327,776141684]) {
    const building=row(id)
    const edge=perimeter(building)
    for (let i=0;i<building.p.length-1;i++) {
      const a=edge(i)
      const [x,,z]=a.at(a.length/2,0,0)
      const dot=(x-building.extent.x)*-a.v+(z-building.extent.z)*a.u
      assert.ok(dot>0,'reversed elevation on way '+id)
    }
  }
})

test('all six elevated links in eight segments clear road level and have supported decks, rails and solid columns', () => {
  assert.equal(PLAZA_BRIDGES.length,8)
  assert.equal(new Set(PLAZA_BRIDGES.map(b=>b.name)).size,6)
  for (const b of PLAZA_BRIDGES) {
    const x=b.length/2, z=b.split?3.1:0, h=b.deckAt(x)
    assert.ok(b.length>61 && b.length<122)
    assert.ok(Math.abs(b.clear-(b.kind==='side'?2:3))<1e-8)
    assert.ok(Math.hypot(b.at(b.length,0,0)[0]-b.b[0],b.at(b.length,0,0)[2]-b.b[1])<1e-5)
    for (const c of [-0.71,0,0.71]) {
      assert.equal(at(b,x,0,c),false)
      assert.equal(at(b,x,5.6,c),false)
      assert.equal(at(b,x,h-0.65,c),true)
    }
    assert.equal(at(b,x,h+0.06,z),false)
    assert.equal(at(b,x,h+0.4,b.width/2-0.06),true)
    assert.equal(at(b,x,h+3.66,0),b.covered)
    for(const [u,v] of b.piers) assert.equal(at(b,u,0,v),true)
    const [px,,pz]=b.at(x,0,z)
    assert.equal(plazaBridgeSupport(px/5,pz/5,0.065,0.3),0)
    assert.ok(Math.abs(plazaBridgeSupport(px/5,pz/5,0.065,2.2)-h/5)<1e-8)
    assert.equal(plazaBridgeSupport(500,500,0.065,3),0)
  }
})

test('north bridges meet the Link and Wongtee surveyed perimeter nodes', () => {
  for (const [i,link,wong] of [[0,6,24],[1,11,29]]) {
    const b=PLAZA_BRIDGES[i]
    for (const [id,index,target] of [[193921212,link,b.a],[193921211,wong,b.b]]) {
      const p=row(id).p, edge=perimeter(row(id))(index)
      const [x,,z]=edge.at(edge.length/2,0,0)
      assert.ok(Math.hypot(x-target[0],z-target[1])<0.16)
      assert.ok(Math.abs(b.width-Math.hypot(p[index][0]-p[index+1][0],p[index][1]-p[index+1][1]))<0.42)
    }
  }
})

test('entrance canopies stay clear under the overhang. Name pylons remain solid', () => {
  let doors=0
  for (const id of [193921212,193923327]) {
    for(const {axis,entries,marker} of plazaFronts(row(id),id===193921212)) {
      if (marker!==null) assert.equal(at(axis,marker,0,1),true)
      for (const [u] of entries) {
        doors++
        assert.equal(at(axis,u,0,0.3),true)
        assert.equal(at(axis,u,0,1.8),false)
        assert.equal(at(axis,u,5.3,1.8),true)
        assert.equal(at(axis,u,7,1.8),false)
      }
    }
  }
  assert.equal(doors,10)
})

test('facades, garden and bridges stay in seven finite batches without repeated faces', () => {
  const batches=buildPlazaBatches(rows,osm.roads)
  const unique=new Set()
  assert.equal(batches.length,7)
  for (const {name,geometry:g,labels} of batches) {
    const {position,uv,normal,pane,accent}=g.attributes
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(g.index.array.every(index=>index<position.count))
    if (labels) {
      assert.equal(uv.count,position.count)
      assert.ok(uv.array.every(x=>x>=0&&x<=1))
    } else {
      assert.equal(normal.count,position.count)
      assert.equal(pane.count,position.count)
      assert.equal(accent.count,position.count)
      assert.ok(accent.array.every(Number.isFinite))
      for(let j=0;j<position.count;j++)
        assert.ok(Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))>0.99)
    }
    for (let j=0;j<position.array.length;j+=12) {
      const signature=position.array.subarray(j,j+12).join()
      assert.ok(!unique.has(signature),'repeated face in '+name)
      unique.add(signature)
    }
    g.computeBoundingBox()
    if(name==='Galaxy Center') assert.equal(g.boundingBox.max.y,100)
    if(name==='Link CentralWalk') assert.ok(g.boundingBox.max.y<26)
    if(name==='Arcades') assert.ok(g.boundingBox.max.y<23.6)
    g.dispose()
  }
})
