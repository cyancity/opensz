import {test} from 'node:test'
import assert from 'node:assert/strict'
import osm from '../../sz/futian-osm.json' with {type:'json'}
import poi from '../../sz/futian-poi.json' with {type:'json'}
import {resolveLandmarkHeights} from './landmarkHeights.js'
import {driveSweep,solidAt} from '../collision/world.js'
import {ALL_ROADS} from '../streetData.js'

test('平安商场连廊离地 15 米，福华三路两幅车道保持净空',()=>{
  const rows=resolveLandmarkHeights(osm.buildings,poi.buildings)
  const deck=rows.find(b=>b.wayId===773719241)
  assert.equal(deck?.h,55)
  assert.equal(deck?.baseM,15)
  for(const [x0,z0,x1,z1] of [[-465,-193.74,-396,-194.99],[-395,-208.92,-465,-207.74]]){
    assert.equal(driveSweep(x0/5,z0/5,x1/5,z1/5,.18),1)
    const z=(z0+z1)/10
    assert.equal(solidAt(-86,z,.06,2.95),false)
    assert.equal(solidAt(-86,z,.06,3.02),true)
  }
})
test('中心四路地下段不计入地面道路，不放行直穿会展中心',()=>{
  const link=osm.roads.find(r=>r.oid===269974955)
  assert.equal(link?.layer,-2)
  assert.equal(link?.tunnel,true)
  assert.equal(link?.oneway,true)
  assert.equal(ALL_ROADS.some(r=>r.name==='中心四路'&&r.pts.some(p=>p[1]>0)&&r.pts.some(p=>p[1]<0)),false)
  assert.equal(solidAt(-27,0,.18),true)
})
