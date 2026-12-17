import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {baseCity,extractEast,appendEast,bakeEastTerrain} from './expansion.mjs'
import osm from '../../src/sz/futian-osm.json' with {type:'json'}
import poi from '../../src/sz/futian-poi.json' with {type:'json'}
import grid from '../../src/maps/streetGrid.json' with {type:'json'}
import {XMAX,streetTerrain} from '../../src/maps/streetGrid.js'
import {wgs84ToScene,SCENE_BOUNDS} from '../../src/sz3/geo/scale.js'
import {resolveLandmarkHeights} from '../../src/sz3/geo/landmarkHeights.js'
import {driveSweep,routeClear,solidAt} from '../../src/sz3/collision/world.js'
import {END,roadZ} from '../../src/sz3/avenue/axis.js'
import {createTilePlanner} from '../../src/perf/tilePlan.js'

const url=new URL('../../public/chunks/manifest.json',import.meta.url)
const manifest=JSON.parse(readFileSync(url))
const pack=JSON.parse(gunzipSync(readFileSync(new URL(manifest.expansion.url,url))))
const east=pack.data
const scene=p=>p.map(v=>v/5)

test('ODbL extract re-applies once without changing any original indices, terrain or extent',()=>{
  assert.equal(manifest.attribution,'© OpenStreetMap contributors')
  assert.equal(pack.meta.license,'https://opendatacommons.org/licenses/odbl/1-0/')
  assert.deepEqual(pack.meta.origin,poi.origin)
  assert.deepEqual(manifest.bounds,SCENE_BOUNDS)
  assert.deepEqual(pack.meta.counts,manifest.expansion.counts)
  assert.deepEqual(appendEast(baseCity(osm),pack),osm)
  assert.deepEqual(bakeEastTerrain(grid,osm),grid)
  assert.throws(()=>extractEast({version:.6,elements:[]},baseCity(osm),grid),/ODbL/)
  assert.throws(()=>extractEast({version:.6,elements:[],osm3s:{copyright:'ODbL',timestamp_osm_base:'x'}},baseCity(osm),grid),/bank/)
  for(const {oid,p} of Object.values(east).flat()) {
    assert(Number.isSafeInteger(oid))
    assert(p.length>=2&&p.every(q=>q.length===2&&q.every(Number.isFinite)))
  }
})

test('WGS84 nodes project to their source geometry, retaining tagged and floor-estimated heights separately',()=>{
  const checks=[
    [64896107,22.5437697,114.082714],
    [627529512,22.5515803,114.0815082],
    [1050532711,22.5426911,114.0643294],
  ]
  for(const [id,lat,lon] of checks) {
    const [u,v]=[...east.roads,...east.buildings].find(r=>r.oid===id).p[0]
    const {x,z}=wgs84ToScene(lat,lon)
    assert(Math.abs(u-x*5)<=.05&&Math.abs(v-z*5)<=.05)
  }
  const buildings=resolveLandmarkHeights(osm.buildings,poi.buildings)
  const seg=buildings.find(r=>r.wayId===64896107)
  assert.equal(seg.n,'赛格广场')
  assert.equal(seg.h,291.6)
  assert.equal(seg.precision,'tagged')
  assert.equal(buildings.find(r=>r.wayId===99498037).precision,'levels')
  assert(solidAt(569.3,-235.4,.085))
  assert(!solidAt(553,-234,.085))
  assert.equal(east.parks.filter(r=>r.rel===17354200).length,6)
})

test('both Shennan carriageways connect the hand-authored seam to the eastern limit without missing ground or fixtures in lane',()=>{
  const plan=createTilePlanner(manifest)
  const roads=east.roads.filter(r=>r.n==='深南大道'||r.n==='深南中路')
  for(const d of [1,-1]) {
    const lines=roads.filter(r=>Math.sign(r.p.at(-1)[0]-r.p[0][0])===d).map(r=>{
      assert(r.oneway)
      assert([3,4].includes(r.lanes))
      return d===1?r.p:r.p.slice().reverse()
    }).sort((a,b)=>a[0][0]-b[0][0])
    const [x,z]=scene(lines[0][0])
    assert(x<=END&&END-x<.2)
    assert(Math.abs(z-roadZ(END,d))<.05)
    let last
    for(const p of lines) {
      if(last) assert.deepEqual(p[0],last)
      last=p.at(-1)
      for(let i=1;i<p.length;i++) {
        const [x,z]=scene(p[i-1]),[u,v]=scene(p[i])
        assert.equal(driveSweep(x,z,u,v,.22),1,'vehicle blocked at '+p[i-1])
        const steps=Math.ceil(Math.hypot(u-x,v-z)*5)
        for(let j=0;j<=steps;j++) {
          const a=x+(u-x)*j/steps,b=z+(v-z)*j/steps
          if(a>=XMAX) continue
          assert(streetTerrain(a,b),'missing terrain at '+[a,b])
          if(j===0||j%125===0) {
            const r=plan({start:[a,b],tier:0})
            assert(r.wanted.some(t=>t.id===r.centre&&t.lod===0))
          }
        }
      }
    }
    assert(last[0]>=XMAX*5)
  }
})

test('Huaqiang North pedestrian way is continuously walkable past SEG Plaza',()=>{
  const {p,t}=east.roads.find(r=>r.oid===627529512)
  assert.equal(t,'pedestrian')
  let metres=0
  for(let i=1;i<p.length;i++) {
    assert(routeClear(...scene(p[i-1]),...scene(p[i])))
    metres+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])
  }
  assert(metres>920)
})
