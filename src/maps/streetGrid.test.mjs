import test from 'node:test'
import assert from 'node:assert/strict'
import * as source from '../../tools/cityTiles/terrain.js'
import * as packed from './streetGrid.js'
import raw from './streetGrid.json' with {type:'json'}
import {SCENE_BOUNDS} from '../sz3/geo/scale.js'
test('东扩后原街区所有地形位和原始碰撞网格完全一致',()=>{
  for(const name of ['N','XMIN','XMAX','ZMIN','ZMAX','CX0','CZ0','HX','HZ','RIVERS','BRIDGE_LIST'])assert.deepEqual(raw[name],source[name])
  for(const name of ['N','XMIN','ZMIN','ZMAX','CZ0','HZ','RIVERS','BRIDGE_LIST'])assert.deepEqual(packed[name],source[name])
  const {N,XMIN,XMAX,ZMIN,ZMAX}=source
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){
    const x=XMIN+(i+.5)*(XMAX-XMIN)/N,z=ZMIN+(j+.5)*(ZMAX-ZMIN)/N
    for(const name of ['walkable','streetTerrain'])assert.equal(packed[name](x,z),!!source[name](x,z))
  }
})
test('东区保留原采样步长和地图投影，深圳河以南不可通行',()=>{
  assert.equal(packed.columns,source.N+raw.east.columns)
  assert.equal(packed.cellWidth,(source.XMAX-source.XMIN)/source.N)
  assert.equal(packed.cellDepth,(source.ZMAX-source.ZMIN)/source.N)
  assert.equal(packed.XMAX,source.XMAX+raw.east.columns*packed.cellWidth)
  assert.equal(packed.XMAX,packed.CX0+packed.HX)
  assert.equal(packed.XMIN,packed.CX0-packed.HX)
  assert.deepEqual(SCENE_BOUNDS,{xmin:packed.XMIN,xmax:packed.XMAX,zmin:packed.ZMIN,zmax:packed.ZMAX})
  assert(packed.XMAX>750)
  assert(packed.streetTerrain(553,-234))
  assert(!packed.streetTerrain(740,-70))
  assert(!packed.walkable(740,5))
  assert(!packed.walkable(569.3,-235.4))
  assert(packed.streetTerrain(569.3,-235.4)) // precise player collision handles the actual walls
})
