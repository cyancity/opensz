import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CURB_W, PAVED_WALKS, S, SPAWN_POINT, Y } from '../streetData.js'
import { EDGE, ROAD_Y, WALK_Y, roadZ } from '../avenue/axis.js'
import { walkPath, walkerRules } from '../avenue/walkSafety.js'
import { buildCurbGeo, buildPavingGeo } from './sidewalkMesh.js'
import { EXPO_APPROACH, EXPO_FLOOR, EXPO_FLIGHTS, expoGround } from './expoLayout.js'
import { ROAD, WALK, SERVICE, medianZ } from './CoreStreets/layout.js'
import { streetFloorAt, playerFloorAt, cameraFloorAt } from './streetFloor.js'
import { SHOP_FRONTS } from './shopSigns.js'
import { storefrontShade } from './groundShade.js'

const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const down=new Vector3(0,-1,0)

test('原截图位、福华路店前和路缘逐点与实际铺装顶面相符',()=>{
  const walks=PAVED_WALKS.filter(w=>w.road==='福华路')
  const mat=new MeshBasicMaterial()
  const meshes=[buildPavingGeo(walks),buildCurbGeo(walks)].map(geo=>new Mesh(geo,mat))
  close(CURB_W/S,.21)
  assert.ok((Y.curb-Y.paving)/S<.015)
  for(const [x,z,y] of [[-111.132,-81.03,Y.paving],[-112,-80.9,Y.paving],[-111.13,-81.31,Y.curb]]){
    const hit=new Raycaster(new Vector3(x,1,z),down).intersectObjects(meshes)[0]
    assert.ok(hit)
    close(hit.point.y,y)
    close(streetFloorAt(x,z),hit.point.y)
  }
  // 每 7 cm 向路边采样，白色边条只占 3 个采样点。
  const samples=Array.from({length:22},(_,k)=>{
    const x=-111.13,z=-81.04-k*.014
    const hit=new Raycaster(new Vector3(x,1,z),down).intersectObjects(meshes)[0]
    const y=streetFloorAt(x,z)
    close(y,hit?.point.y??Y.ground)
    return y
  })
  assert.equal(samples.filter(y=>y===Y.curb).length,3)
  assert.equal(samples.filter(y=>y===Y.paving).length,17)
  assert.ok((Y.curb-Y.ground)/S<.2)
  close(streetFloorAt(-111.13,-81.34),Y.ground)
  close(playerFloorAt(-111.13,-81.34,0),Y.curb)
  close(playerFloorAt(-111.13,-81.34,Math.PI),Y.ground)
  close(playerFloorAt(-111.13,-81.37,0),Y.ground)
  close(playerFloorAt(-111.132,-81.03,-3.127),Y.paving)
  close(playerFloorAt(110.046,-131.068,2.382),Y.ground)
  for(const m of meshes)m.geometry.dispose()
  mat.dispose()
})

test('两侧路缘顶面和立面均朝外，纹理在弯道按米制连续',()=>{
  for(const side of [-1,1]){
    const paths=[{side,pts:[[0,0],[.96,0],[1.52,.1]]}]
    const curb=buildCurbGeo(paths), walk=buildPavingGeo(paths)
    const p=curb.attributes.position, uv=walk.attributes.uv
    close(uv.getX(2),1)
    close(uv.getX(4),1+Math.hypot(.56,.1)/.96)
    const tri=curb.index, vertex=i=>new Vector3().fromBufferAttribute(p,tri.getX(i))
    for(let i=0;i<tri.count;i+=3){
      const a=vertex(i),b=vertex(i+1),c=vertex(i+2)
      const n=b.sub(a).cross(c.sub(a)).normalize()
      assert.ok(n.dot(new Vector3().fromBufferAttribute(curb.attributes.normal,tri.getX(i)))>.98)
    }
    curb.dispose();walk.dispose()
  }
})

test('深南大道、支路、桥梁、福华三路接驳口和三个店面取各自标高',()=>{
  const x=SPAWN_POINT.x,z=roadZ(x,1)
  for(const [a,b,y] of [
    [x,z,ROAD_Y],[x,z+EDGE+1.2,WALK_Y],[-217.5,-167.9,Y.curb+.015*S+4.5*.0075],
    [120.76,30.38,Y.minor],[115.24,40.62,Y.major],[-4.55,-47.23,.348*S],
    [0,medianZ(0)*S,ROAD*S],[0,-34,WALK*S],[0,-37.8,SERVICE*S],
    [-112,(medianZ(-560)+15)*S,WALK*S],[-112,medianZ(-560)*S,ROAD*S],
    [110.046,-131.068,Y.ground],[-52,-72,WALK*S],
  ])close(streetFloorAt(a,b),y)
  const mesh=storefrontShade()
  mesh.computeVertexNormals()
  const {position,color,normal}=mesh.attributes
  assert.equal(position.count,Object.keys(SHOP_FRONTS).length*36)
  for(let i=0;i<position.count;i++){
    assert.ok(normal.getY(i)>.999)
    assert.ok(color.getW(i)>=0 && color.getW(i)<.61)
    close(position.getY(i)-streetFloorAt(position.getX(i),position.getZ(i)),.0016)
  }
  mesh.dispose()
})

test('会展中心 GLB 北广场及 48 个踏步，鞋底贴踏面，相机沿连续斜坡',async()=>{
  const data=await readFile(new URL('./expo-street.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  scene.updateMatrixWorld()
  const sample=(t,d)=>{
    const eye=new Vector3(...EXPO_APPROACH.at(t,9,d))
    const floor=streetFloorAt(eye.x*S,eye.z*S), hit=new Raycaster(eye,down).intersectObject(scene)[0]
    assert.ok(hit)
    close(floor/S,hit.point.y,.021)
    close(playerFloorAt(eye.x*S,eye.z*S,0),floor)
    return cameraFloorAt(eye.x*S,eye.z*S,floor)
  }
  sample(-17,6)
  for(const {start,end,steps} of EXPO_FLIGHTS){
    for(let k=0;k<steps;k++){
      const t=start+(k+.38)*(end-start)/steps
      const [x,,z]=EXPO_APPROACH.at(t,0,3)
      close(sample(t,3),EXPO_FLOOR*S+expoGround(x*S,z*S))
    }
  }
})

test('街边行人与玩家使用相同地表，原有禁行筛选优先',()=>{
  const x=110.046,z=-131.068, path=walkPath([[x-.1,z],[x+.1,z]])
  const actor={s:.1,lat:0,dir:1}
  const rules=walkerRules(()=>true,()=>false,streetFloorAt)
  assert.ok(rules.place(actor,path,true))
  close(actor.y,Y.ground)
  assert.equal(walkerRules(()=>true,()=>true,streetFloorAt).place(actor,path,true),false)
})
