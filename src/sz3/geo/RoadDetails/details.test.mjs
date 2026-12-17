import test from 'node:test'
import assert from 'node:assert/strict'
import { Texture, ShaderLib, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { EDGE, LANE, ROAD_Y, WALK_Y, junctionAt, roadZ, turnAt } from '../../avenue/axis.js'
import { SPAWN_POINT, Y } from '../../streetData.js'
import { ROAD, PAINT, laneOffset, medianZ, crossings } from '../CoreStreets/layout.js'
import { streetGeometry } from '../CoreStreets/geometry.js'
import { SIZE, tiles } from './atlas.js'
import { roadDetails } from './layout.js'
import { makeRoadDetails } from './batch.js'

const details=roadDetails()
const stone=new Set(['face','slot','cap','inlet','gutter'])

test('井盖、石缝和磨损贴花在图集内，弯道切片方向与可见面一致',()=>{
  for(const [x,y,w,h] of Object.values(tiles)){
    assert.ok(x>=12 && y>=12 && x+w<=SIZE-12 && y+h<=SIZE-12)
  }
  for(const quads of Object.values(details))for(const {name,points,alpha,from,to} of quads){
    assert.ok(tiles[name] && from>=-1e-6 && to<=1.000001 && to>from && alpha>0 && alpha<=1)
    const [[x,y,z],[u,v,w],,[a,,b]]=points
    assert.ok(points.every(p=>p.every(Number.isFinite)))
    if(name==='face'||name==='slot') {
      const d=Math.abs(roadZ(x,-1)-z)<2?-1:1
      assert.ok(v<y && (a-x)*d<0)
    } else assert.ok((w-z)*(a-x)-(u-x)*(b-z)>0)
  }
})

test('深南大道路沿贴合走向，井盖与修补避让停止线、箭头、匝道和虚线',()=>{
  const near=new Set()
  for(const {name,points} of details.avenue) {
    const [[x,,z]]=points,d=Math.abs(roadZ(x,-1)-z)<2?-1:1
    if(Math.hypot(x-SPAWN_POINT.x,z-SPAWN_POINT.z)<7)near.add(name)
    for(const [u,y,v] of points){
      const offset=Math.abs(roadZ(u,d)-v)
      if(stone.has(name)){
        assert.ok(offset>EDGE-.08 && offset<EDGE+.046)
        assert.ok(y>ROAD_Y && y<WALK_Y+.006)
      } else {
        assert.ok(y>ROAD_Y && y<ROAD_Y+.004)
        assert.ok(!junctionAt(u,3.24) && !turnAt(u,v,.03))
        assert.ok(offset>.017 && Math.abs(offset-LANE)>.017 && offset<EDGE-.115)
      }
    }
  }
  for(const name of ['inlet','slot','gutter','sewer','resurface'])assert.ok(near.has(name),name)
})

test('会展片区不重复绘制雨水箅子，路面磨损保留原有横道和分车线',()=>{
  let count=0
  for(const {name,points} of details.other) {
    const [[x,y,z]]=points
    if(y<ROAD/5) {
      assert.ok(y>Y.minor && y<Y.sidewalk)
      continue
    }
    assert.ok(y<PAINT/5 && name!=='grate')
    for(const [,top] of points){
      assert.ok(top*5-ROAD>.0025&&PAINT-top*5>.0025,name)
      assert.ok(Math.abs(top*5-(PAINT+ROAD)/2)<1e-7,name)
    }
    if(Math.abs(z*5-medianZ(x*5))>14)continue
    count++
    for(const [u,,v] of points) {
      const lateral=v*5-medianZ(u*5)
      for(const c of crossings)assert.ok(Math.abs(u*5-c.atOffset(lateral))>2.42)
      for(const mark of [1.38,laneOffset(.5),laneOffset(1.5),12.53])
        assert.ok(Math.abs(Math.abs(lateral)-mark)>.09)
    }
  }
  assert.ok(count>30)
})

test('会展贴花四角和中心都有实铺沥青，不穿过标线、路缘或雨水箅子',()=>{
  const geo=streetGeometry()
  const material=new MeshBasicMaterial({side:DoubleSide})
  const road=new Mesh(geo.road,material)
  const upper=[geo.mark,geo.detail,geo.walk].map(g=>new Mesh(g,material))
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  try{
    const decals=details.other.filter(({points})=>points[0][1]>=ROAD/5)
    assert.equal(decals.length,81)
    for(const {name,points} of decals){
      const center=points[0].map((v,i)=>(v+points[2][i])/2)
      for(const [x,y,z] of [...points,center]){
        ray.ray.origin.set(x*5,1,z*5)
        const hit=ray.intersectObject(road)[0]
        assert.ok(hit&&Math.abs(hit.point.y-ROAD)<1e-5,name)
        assert.ok(hit.point.y<y*5-.0025,name)
        assert.ok(ray.intersectObjects(upper).every(h=>h.point.y<y*5-.0001),name)
      }
    }
  }finally{
    material.dispose()
    for(const g of Object.values(geo))g.dispose()
  }
})

test('两批共用贴图，远处剔除，静止镜头不重复上传索引',()=>{
  const map=new Texture(),scene=makeRoadDetails(map)
  const layers=scene.group.children
  assert.equal(layers.length,2)
  for(const {geometry,material} of layers){
    const shader={uniforms:{},vertexShader:ShaderLib.standard.vertexShader}
    material.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/vColor\.a \*= 1\.0 - smoothstep/)
    assert.equal(geometry.attributes.color.itemSize,4)
    assert.equal(material.map,map)
    assert.ok(material.polygonOffset && !material.depthWrite)
  }
  const stats=(p,tier)=>{
    scene.update(p,{effects:tier,distance:tier})
    let triangles=0
    for(const {geometry:g,visible} of layers){
      assert.equal(visible,g.drawRange.count>0)
      const ids=g.index.array.subarray(0,g.drawRange.count)
      assert.ok(ids.every(i=>i<g.attributes.position.count))
      triangles+=ids.length/3
    }
    return triangles
  }
  const p={...SPAWN_POINT,y:.55}
  const high=stats(p,3),versions=layers.map(m=>m.geometry.index.version)
  assert.ok(high>0 && high<800)
  assert.equal(stats(p,3),high)
  assert.deepEqual(layers.map(m=>m.geometry.index.version),versions)
  assert.ok(stats(p,0)<high)
  assert.ok(stats({x:-1,y:.55,z:-44.9},3)>0)
  assert.equal(stats({...p,y:40},3),0)
  scene.dispose()
})
