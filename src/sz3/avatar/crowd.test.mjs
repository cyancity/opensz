import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { walkerGeometry } from './walker.js'
import { bindWalker, makeCrowd, walkerMaterial, walkerStyle, walkerUniforms } from './crowd.js'

function person(i,z){
  return {x:i*.001,y:.075,z,yaw:0,speed:.281,style:walkerStyle(i,()=>.53),placed:true}
}
const settings={traffic:3,distance:3,effects:3}
const camera=new T.PerspectiveCamera(68,16/9,.014,380)
camera.position.set(0,.352,0)
const visiblePeople=group=>group.children.slice(0,6).reduce((sum,o)=>sum+o.count,0)

function shaderFor(material,key){
  const shader={...T.ShaderLib[key],uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

test('Crowd outlines use the same moving vertices, outfit visibility and view normals as the colour pass',t=>{
  const scene=new T.Scene(),override=new T.MeshNormalMaterial()
  const {group,update,dispose}=makeCrowd(1)
  t.after(()=>{dispose();override.dispose()})
  const actors=group.children.filter(mesh=>!mesh.material.transparent)
  assert.equal(actors.length,6)
  update([person(0,-1)],1,camera,settings,.725)
  for(const {material} of actors){
    const shader=shaderFor(material,material.isMeshStandardMaterial?'standard':'lambert')
    assert.match(shader.vertexShader,/transformed=walkerPose\(transformed,1\.\)/)
    assert.match(shader.vertexShader,/objectNormal=walkerPose\(objectNormal,0\.\)/)
    assert.match(shader.vertexShader,/return hiddenPart\?/)
    assert.equal(shader.uniforms.uTime.value,.725)
    assert.match(shader.fragmentShader,/#include <normal_fragment_maps>\s+if\(uWalkerNormals\)\{\s+gl_FragColor=vec4\(normalize\(normal\)\*\.5\+\.5,1\.\);\s+return;/)
    for(const target of [null,override,null]){
      scene.overrideMaterial=target
      const active=material.allowOverride&&target?target:material
      assert.equal(active,material)
      active.onBeforeRender(null,scene)
      assert.equal(shader.uniforms.uWalkerNormals.value,!!target)
    }
  }
})

test('Standalone walkers retain animated shadow depth without a normal output override',t=>{
  const uniforms=walkerUniforms()
  const body=walkerMaterial(uniforms)
  const depth=bindWalker(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),uniforms)
  t.after(()=>{body.map?.dispose();body.dispose();depth.dispose()})
  const lit=shaderFor(body,'standard'),shadow=shaderFor(depth,'depth')
  assert.equal(shadow.uniforms.uWalkPhase,lit.uniforms.uWalkPhase)
  assert.match(shadow.vertexShader,/transformed=walkerPose\(transformed,1\.\)/)
  assert.equal(shadow.fragmentShader,T.ShaderLib.depth.fragmentShader)
  assert.equal(shadow.uniforms.uWalkerNormals,undefined)
})

test('neighbourhood LOD budgets include a colourable face on nearby commuters',()=>{
  for(const gender of [false,true]){
    const sizes=[]
    for(let lod=0;lod<3;lod++){
      const g=walkerGeometry(lod,gender)
      sizes.push(g.userData.triangles)
      for(const attribute of Object.values(g.attributes)){
        assert.ok(attribute.array.every(Number.isFinite))
        assert.equal(attribute.count,g.attributes.position.count)
      }
      g.computeBoundingBox()
      assert.equal(g.boundingBox.min.y,0)
      assert.ok(g.boundingBox.max.y>.355 && g.boundingBox.max.y<.365)
      if(lod===2){
        assert.ok(g.attributes.uv && g.attributes.aSlot.array.includes(6))
        assert.ok(g.attributes.aPart.array.includes(10))
      }
      g.dispose()
    }
    assert.ok(sizes[0]<400 && sizes[1]<1100 && sizes[2]<4800)
    assert.ok(sizes[0]<sizes[1] && sizes[1]<sizes[2])
  }
})

test('distance transitions preserve pose, outfit and height and release shared buffers',()=>{
  const crowd=makeCrowd(4), {group,update,dispose}=crowd
  const walkers=[person(0,-1),person(1,-9),person(2,-62),person(3,8)]
  const style=walkers[0].style
  update(walkers,4,camera,settings,.25)
  assert.deepEqual(group.children.map(o=>o.count),[0,1,1,0,0,1,2])
  const near=group.children[5],far=group.children[1]
  const before=near.geometry.attributes.iShirt.array.slice(0,3)
  const phase=near.geometry.attributes.iGait.getX(0)
  assert.equal(near.geometry.attributes.iGait.getZ(0),style.bag)
  assert.ok(Math.abs(near.instanceMatrix.array[5]-style.height/180)<1e-6)
  walkers[0].z=-43
  update(walkers,4,camera,settings,.5)
  assert.equal(near.count,0)
  assert.equal(far.count,2)
  assert.deepEqual(far.geometry.attributes.iShirt.array.slice(0,3),before)
  assert.equal(far.geometry.attributes.iGait.getX(0),phase)
  update(walkers,4,camera,{...settings,distance:0},.75)
  assert.equal(visiblePeople(group),2)
  let freed=0
  for(const mesh of group.children){
    for(const obj of [mesh,mesh.geometry,mesh.material])obj.addEventListener('dispose',()=>freed++)
  }
  dispose()
  assert.equal(freed,21)
})

test('crowded views cap close detail without duplicating actors',()=>{
  const crowd=makeCrowd(120),walkers=Array.from({length:120},(_,i)=>person(i,-1-i*.01))
  const {group,update,dispose}=crowd
  for(const traffic of [0,1,2,3]){
    update(walkers,120,camera,{...settings,traffic},1)
    assert.equal(visiblePeople(group),120)
    assert.equal(group.children[4].count+group.children[5].count,[2,4,7,10][traffic])
    for(const mesh of group.children)assert.ok(mesh.count<=mesh.instanceMatrix.count)
  }
  dispose()
})

test('Reply and recovery reuse the walking instance and keep the shadow on the road',()=>{
  const {group,update,dispose}=makeCrowd(1),n=person(0,-1)
  const near=group.children[5],patch=group.children[6]
  const gait=near.geometry.attributes.iGait
  const frame=time=>update([n],1,camera,settings,time)
  frame(.25)
  const ordinary=gait.getY(0)
  assert.ok(ordinary>0)
  const attrCount=Object.keys(near.geometry.attributes).length
  n.answer=1;n.wave=.84
  frame(.5)
  assert.ok(Math.abs(gait.getY(0)+1.84)<.00001)
  n.answer=0;n.down=1;n.fall=1
  frame(.9)
  assert.equal(gait.getY(0),-4)
  assert.ok(Math.abs(near.instanceMatrix.array[5])<1e-7)
  assert.ok(near.instanceMatrix.array[13]>n.y)
  assert.ok(Math.abs(patch.instanceMatrix.array[13]-n.y-.002)<1e-6)
  n.down=n.fall=0
  frame(3.4)
  assert.equal(gait.getY(0),ordinary)
  assert.equal(Object.keys(near.geometry.attributes).length,attrCount)
  assert.equal(visiblePeople(group),1)
  dispose()
})
