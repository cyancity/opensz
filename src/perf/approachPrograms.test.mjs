import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Mesh,MeshPhysicalMaterial,MeshStandardMaterial,Scene} from 'three'
import {approachPrograms} from './approachPrograms.js'

function hardware(){
  const camera={},scene=new Scene(),properties=new Map(),calls=[],stats={}
  const gl={extensions:new Set(['KHR_parallel_shader_compile']),properties,
    getContext:()=>({isContextLost:()=>false}),
    compileAsync:(batch,cam,s)=>calls.push({batch,cam,s})}
  const get=()=>({gl,camera,scene})
  return {camera,scene,properties,calls,stats,gl,run:()=>approachPrograms(gl,scene,get,stats),
    render:()=>scene.onBeforeRender(gl,scene,camera,{})}
}

test('转身材质在下一次正常主相机绘制中排队，一套车漆只提交一次',()=>{
  const h=hardware(),paint=new MeshPhysicalMaterial({clearcoat:1})
  const glass=new MeshPhysicalMaterial({transparent:true})
  const wall=new MeshStandardMaterial({vertexColors:true})
  const child=new Mesh(undefined,new MeshStandardMaterial())
  const car=new Mesh(undefined,paint)
  car.add(child)
  h.scene.add(car,new Mesh(undefined,paint),new Mesh(undefined,glass),new Mesh(undefined,wall))
  const done=h.run()
  assert.equal(h.calls.length,0)
  h.scene.onBeforeRender(h.gl,h.scene,{},null)
  assert.equal(h.calls.length,0)
  h.render()
  h.render()
  done()
  assert.equal(h.calls.length,1)
  const [{batch,cam,s}]=h.calls
  assert.deepEqual(batch.children.map(o=>o.material),[paint,glass,wall])
  assert.equal(s,h.scene)
  assert.equal(cam,h.camera)
  assert.equal(car.parent,s)
  assert.equal(child.parent,car)
  assert.equal(batch.children[0].children.length,0)
  assert.equal(h.stats.turnMaterials,3)
})

test('无需处理已编译和已隐藏材质，低端无扩展设备不强行同步编译',()=>{
  const h=hardware(),m=new MeshPhysicalMaterial()
  const hidden=new Group()
  hidden.add(new Mesh(undefined,new MeshPhysicalMaterial()))
  hidden.visible=false
  h.scene.add(hidden,new Mesh(undefined,m))
  h.properties.set(m,{currentProgram:{}})
  assert.equal(h.run(),undefined)
  h.properties.clear()
  h.gl.extensions.clear()
  assert.equal(h.run(),undefined)
  h.render()
  assert.deepEqual(h.calls,[])
})

test('城市再密集也为车身留预算，切换场景提前卸载不遗留钩子',()=>{
  const h=hardware(),before=h.scene.onBeforeRender
  for(let i=0;i<140;i++){
    h.scene.add(new Mesh(undefined,new MeshStandardMaterial({vertexColors:true})))
  }
  h.scene.add(new Mesh(undefined,new MeshPhysicalMaterial()))
  const stop=h.run()
  assert.equal(h.stats.turnMaterials,65)
  stop()
  assert.equal(h.scene.onBeforeRender,before)
  h.render()
  assert.deepEqual(h.calls,[])
})
