import test from 'node:test'
import assert from 'node:assert/strict'
import {ORIGIN,SCALE,sceneDistanceMeters,wgs84ToScene,sceneToWgs84,sceneBearingDeg,cameraYawToBearing,bearingToCameraYaw,inSceneBounds} from './scale.js'
import {AXES,roadZ,STOPS} from '../avenue/axis.js'
import {XMIN,XMAX,ZMIN,ZMAX} from '../streetData.js'

test('会展中心原点与 OSM 导入数据一致，整个边界按每单位 5 米展开',()=>{
  assert.equal(ORIGIN.lat,22.5335218)
  assert.equal(ORIGIN.lon,114.054747)
  assert.equal(SCALE.worldWidthMeters,(XMAX-XMIN)*5)
  assert.equal(SCALE.worldHeightMeters,(ZMAX-ZMIN)*5)
  assert.deepEqual(wgs84ToScene(ORIGIN.lat,ORIGIN.lon),{x:0,z:0})
  assert.equal(sceneDistanceMeters(-91,-70,-91,-170),500)
  assert.ok(inSceneBounds(XMAX,1))
  assert.ok(!inSceneBounds(XMAX+1,1))
  assert.throws(()=>wgs84ToScene(Infinity,0))
})
test('深南大道双向折线每个节点和路口均可无损回到游戏平面',()=>{
  const points=AXES.flat().concat(STOPS.flatMap(s=>[-1,1].map(d=>[s.x,roadZ(s.x,d)])))
  for(const [x,z] of points){
    const ll=sceneToWgs84(x,z)
    const p=wgs84ToScene(ll.lat,ll.lon)
    assert.ok(sceneDistanceMeters(x,z,p.x,p.z)<1e-7)
  }
})
test('向北走纬度增加，向东走经度增加，朝向与小地图一致',()=>{
  assert.ok(sceneToWgs84(0,-1).lat>ORIGIN.lat)
  assert.ok(sceneToWgs84(1,0).lon>ORIGIN.lon)
  const cardinals=[[0,-1],[1,0],[0,1],[-1,0]]
  for(const [i,[x,z]] of cardinals.entries()){
    assert.equal(sceneBearingDeg(0,0,x,z),90*i)
    assert.equal(cameraYawToBearing(bearingToCameraYaw(90*i)),90*i)
  }
})
