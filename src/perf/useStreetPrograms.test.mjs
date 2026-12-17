import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Scene,PerspectiveCamera,MeshNormalMaterial,WebGLRenderTarget,Texture} from 'three'
import {makeCrowd} from '../sz3/avatar/crowd.js'
import {prepareStreetPrograms} from './useStreetPrograms.js'

function setup(){
  const scene=new Scene(),camera=new PerspectiveCamera()
  const calls=[],frames=[]
  function original(...args){frames.push([this,...args])}
  scene.onBeforeRender=original
  let target=null
  const context={lost:false,isContextLost:()=>context.lost}
  const gl={
    getContext:()=>context,extensions:new Set(['KHR_parallel_shader_compile']),
    compileAsync:(...args)=>calls.push([...args,target,scene.onBeforeRender]),
  }
  function pass(output=null,eye=camera){
    target=output
    scene.onBeforeRender(gl,scene,eye,output)
    target=null
  }
  return {scene,camera,gl,calls,frames,original,pass,get:()=>({gl,camera,scene})}
}

test('近景无人时预热实例小组，沿用真实后处理目标和灯光，只在主颜色通道运行一次',t=>{
  const {scene,camera,gl,calls,frames,original,pass,get}=setup()
  const crowd=makeCrowd(3),buffer=new WebGLRenderTarget(4,4),normal=new MeshNormalMaterial()
  t.after(()=>{crowd.dispose();normal.dispose();buffer.dispose()})
  scene.add(crowd.group)
  const near=crowd.group.children.filter(m=>m.material.isMeshStandardMaterial)
  assert.equal(near.length,2)
  // Node has no portrait canvas. Retain the same textured variant without a DOM.
  for(const mesh of near){
    mesh.material.map??=new Texture()
    assert.equal(mesh.count,0)
  }
  const dispose=prepareStreetPrograms(crowd.group,get)
  pass(null,new PerspectiveCamera())
  scene.overrideMaterial=normal
  pass(buffer)
  scene.overrideMaterial=null
  assert.equal(calls.length,0)
  pass(buffer)
  pass(buffer)
  assert.equal(calls.length,1)
  assert.deepEqual(calls[0],[crowd.group,camera,scene,buffer,original])
  assert.ok(near.every(mesh=>mesh.material.map&&mesh.count===0))
  assert.equal(frames.length,4)
  assert.deepEqual(frames[2],[scene,gl,scene,camera,buffer])
  assert.equal(scene.onBeforeRender,original)
  dispose()
})

test('取消、重新挂载和直绘画面均保持单次回调，不会复用已释放的车队或覆盖新的回调',()=>{
  const {scene,camera,calls,original,pass,get}=setup()
  const a=new Group().add(new Group()),b=new Group().add(new Group())
  scene.add(a,b)
  const cancel=prepareStreetPrograms(a,get)
  const previous=prepareStreetPrograms(b,get)
  cancel()
  pass()
  assert.equal(calls.length,1)
  assert.deepEqual(calls[0],[b,camera,scene,null,original])
  const cleanup=prepareStreetPrograms(a,get)
  previous()
  pass()
  assert.equal(calls.length,2)
  assert.equal(calls[1][0],a)
  cleanup()
  const unmount=prepareStreetPrograms(a,get)
  unmount()
  assert.equal(scene.onBeforeRender,original)
  const release=prepareStreetPrograms(b,get)
  const next=()=>{}
  scene.onBeforeRender=next
  release()
  assert.equal(scene.onBeforeRender,next)
})

test('无物体、场景本身、图形上下文丢失、无并行编译扩展时均不强制编译',()=>{
  const {scene,gl,calls,original,pass,get}=setup()
  const group=new Group().add(new Group())
  scene.add(group)
  for(const value of [null,scene,new Group()])assert.equal(prepareStreetPrograms(value,get),undefined)
  assert.equal(scene.onBeforeRender,original)
  prepareStreetPrograms(group,get)
  gl.getContext().lost=true
  pass()
  assert.equal(prepareStreetPrograms(group,get),undefined)
  gl.getContext().lost=false
  gl.extensions.clear()
  assert.equal(prepareStreetPrograms(group,get),undefined)
  assert.equal(scene.onBeforeRender,original)
  assert.equal(calls.length,0)
})
