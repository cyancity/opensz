import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,FrontSide,Mesh,MeshNormalMaterial,PerspectiveCamera,Raycaster} from 'three'
import * as T from 'three'
import {CARS} from '../registry.js'

test('GT3 公路版正前方车漆、双灯及保险杠在单面描边预通道不透出内部结构',t=>{
  const car=CARS.find(m=>m.id==='gpt-992-gt3').build(T)
  car.updateMatrixWorld(true)
  const normal=new MeshNormalMaterial()
  assert.equal(normal.side,FrontSide)
  const opaque=[],prepass=[],geometry=new Set(),materials=new Set([normal])
  car.traverse(m=>{
    if(!m.isMesh)return
    geometry.add(m.geometry)
    materials.add(m.material)
    if(m.name==='sculpted shoulder'){
      assert.equal(m.material.side,DoubleSide)
      assert.equal(m.material.opacity,1)
      assert.ok(!m.material.transparent&&m.material.depthWrite)
    }
    // 与街景描边预通道相同，跳过玻璃，复用实际索引与世界变换。
    if(m.material.transparent)return
    opaque.push(m)
    const mesh=new Mesh(m.geometry,normal)
    mesh.matrixWorld.copy(m.matrixWorld)
    prepass.push(mesh)
  })
  t.after(()=>{
    for(const g of geometry)g.dispose()
    for(const m of materials)m.dispose()
  })
  // 会展广场原视角的近似眼点，单位为米。采样窗口从风挡底边到前唇。
  const camera=new PerspectiveCamera(60,1101/932,.01,100),ray=new Raycaster()
  camera.position.set(-.083,2.15,6.23)
  camera.lookAt(0,.95,0)
  camera.updateMatrixWorld()
  const hood=[0,0],lamps=[0,0],bumper=[0,0]
  for(let y=503;y<662;y+=6)for(let x=396;x<726;x+=6){
    ray.setFromCamera({x:x/1101*2-1,y:1-y/932*2},camera)
    const hit=ray.intersectObjects(opaque,false)[0]
    if(!hit)continue
    const front=ray.intersectObjects(prepass,false)[0]
    assert.ok(front&&Math.abs(front.distance-hit.distance)<1e-6,'车头轮廓错层 '+x+','+y)
    const side=hit.point.x>0?1:0
    if(hit.object.name==='sculpted shoulder')hood[side]++
    if(Math.abs(hit.point.x)>.55&&hit.point.y>.5&&hit.point.z>1.92)lamps[side]++
    if(hit.point.y<.42&&hit.point.z>2)bumper[side]++
  }
  assert.ok(hood.every(n=>n>400)&&lamps.every(n=>n>40)&&bumper.every(n=>n>30))
  t.diagnostic('左右机盖 '+hood+'，灯座 '+lamps+'，保险杠 '+bumper)
})
