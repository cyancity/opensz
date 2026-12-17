import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene,PerspectiveCamera,Group,Mesh,BoxGeometry,MeshBasicMaterial,MeshNormalMaterial,
  Points,InstancedMesh,Sprite,DoubleSide,WebGLRenderTarget,DirectionalLight,Texture,
  PCFShadowMap,VSMShadowMap} from 'three'
import {prepareVisible} from './prepareVisible.js'
import {prepareStreetPrograms} from './useStreetPrograms.js'

function setup(t,touch=0){
  const scene=new Scene(),camera=new PerspectiveCamera(60,1,.1,32)
  camera.position.z=6
  const materials=[],normal=new MeshNormalMaterial(),cube=new BoxGeometry()
  function material(options){
    const m=new MeshBasicMaterial(options)
    materials.push(m)
    return m
  }
  const target=new WebGLRenderTarget(2,2)
  const sun=new DirectionalLight()
  sun.castShadow=true
  scene.environment=new Texture()
  scene.add(sun)
  const frame=[],order=[],metrics={},properties=new WeakMap()
  const original=function(renderer,world,cam,buffer){order.push('original');frame.push([this,renderer,world,cam,buffer])}
  scene.onBeforeRender=original
  const context={lost:false,isContextLost(){return this.lost}}
  let active=target
  const calls=[]
  const gl={
    properties,debug:{checkShaderErrors:true},extensions:new Set(['KHR_parallel_shader_compile']),
    getContext:()=>context,getRenderTarget:()=>active,info:{programs:[]},
    domElement:{ownerDocument:{defaultView:{navigator:{maxTouchPoints:touch}}}},
    compile(batch,eye,world){
      const count=[]
      batch.traverse(o=>{if(o.material)count.push(o)})
      order.push('batch')
      calls.push({eye,world,active,count,hook:scene.onBeforeRender})
      gl.info.programs.push({})
    },
    compileAsync(group,eye,world){
      order.push('prior')
      group.traverse(o=>{if(o.material)properties.set(o.material,{currentProgram:{}})})
      assert.equal(eye,camera)
      assert.equal(world,scene)
    },
  }
  function mesh(m=material()){
    const obj=new Mesh(cube,m)
    scene.add(obj)
    return obj
  }
  function draw(eye=camera,buffer=target){
    scene.updateMatrixWorld()
    eye.updateMatrixWorld()
    active=buffer
    scene.onBeforeRender(gl,scene,eye,buffer)
  }
  function start(){return prepareVisible(gl,scene,metrics)}
  t.after(()=>{
    cube.dispose();normal.dispose();target.dispose();scene.environment.dispose()
    materials.forEach(m=>m.dispose())
  })
  return {scene,camera,context,gl,material,normal,cube,mesh,draw,start,frame,calls,order,metrics,original,target}
}

test('街景直接使用首帧最终绘制的 PCF，普通进入也能预热且无需性能记录',t=>{
  const source=readFileSync(new URL('../sz3/StreetGame.jsx',import.meta.url),'utf8')
  assert.match(source,/<Canvas\b[^>]*\bshadows="percentage"/)
  const {gl,scene,camera,mesh,draw,calls,original}=setup(t)
  mesh()
  const end=prepareVisible(gl,scene)(camera)
  draw()
  end()
  assert.equal(calls.length,1)
  assert.equal(scene.onBeforeRender,original)
})

test('沿用真实渲染目标、光照、多人和车流预热，回调只消耗一次且不改父子关系',t=>{
  const {scene,camera,gl,mesh,draw,start,calls,frame,order,metrics,original,target}=setup(t)
  const prior=new Group()
  const registered=mesh(),single=mesh()
  prior.add(registered)
  scene.add(prior)
  const children=scene.children.slice()
  const dispose=prepareStreetPrograms(prior,()=>({scene,camera,gl}))
  const arm=start(),end=arm(camera)
  draw()
  end()
  assert.equal(scene.onBeforeRender,original)
  assert.deepEqual(order,['original','prior','batch'])
  assert.equal(calls.length,1)
  const [q]=calls
  assert.equal(q.active,target)
  assert.equal(q.eye,camera)
  assert.equal(q.world,scene)
  assert.equal(q.hook,original)
  assert.deepEqual(q.count,[single])
  assert.equal(metrics.streetPrograms.alreadyPrepared,1)
  assert.equal(metrics.streetPrograms.afterPrograms,1)
  assert.equal(metrics.streetPrograms.checks,true)
  assert.equal(scene.children.length,children.length)
  children.forEach((o,i)=>assert.equal(scene.children[i],o))
  assert.equal(registered.parent,prior)
  assert.equal(single.parent,scene)
  assert.equal(arm(camera),undefined)
  draw()
  assert.deepEqual(frame[1],[scene,gl,scene,camera,target])
  dispose()
  assert.equal(scene.onBeforeRender,original)
  assert.equal(calls.length,1)
})

test('按真实视锥、层、可见树、有效材质槽和实例数筛选，不把隐藏后代带入编译',t=>{
  const {scene,camera,cube,mesh,material,draw,start,calls,metrics}=setup(t)
  const parent=mesh(),child=mesh()
  child.visible=false
  parent.add(child)
  const outer=mesh()
  outer.position.x=100
  mesh().layers.set(4)
  const m=material(),hide=material({visible:false})
  const multi=mesh([m,hide,m])
  mesh(m)
  mesh(hide)
  const blend=material({transparent:true,side:DoubleSide})
  const version=blend.version
  mesh(blend)
  const empty=new InstancedMesh(cube,material(),2)
  empty.count=0
  scene.add(empty)
  const forced=mesh()
  forced.position.x=100
  forced.frustumCulled=false
  const points=new Points(cube,material()),sprite=new Sprite()
  scene.add(points,sprite)
  const group=new Group()
  group.add(mesh())
  group.visible=false
  scene.add(group)
  const end=start()(camera)
  draw(camera,null)
  end()
  const list=calls[0].count
  assert.ok(list.every(o=>!o.children.length&&!Array.isArray(o.material)))
  assert.deepEqual(list.map(o=>o.material),[parent.material,m,forced.material,points.material,sprite.material])
  assert.equal(list[1].geometry,multi.geometry)
  assert.equal(multi.material.length,3)
  assert.equal(child.parent,parent)
  assert.equal(metrics.streetPrograms.offscreen,false)
  assert.equal(version,blend.version)
  assert.equal(blend.side,DoubleSide)
  sprite.material.dispose()
  empty.dispose()
})

test('忽略其他相机、法线覆盖和空场，实际场景只准备第一帧',t=>{
  const {scene,camera,normal,mesh,draw,start,calls,metrics,original}=setup(t)
  const arm=start()
  let end=arm(camera)
  draw()
  end()
  assert.equal(calls.length,0)
  assert.equal(scene.onBeforeRender,original)
  mesh()
  end=arm(camera)
  draw(new PerspectiveCamera())
  scene.overrideMaterial=normal
  draw()
  scene.overrideMaterial=null
  assert.equal(calls.length,0)
  draw()
  end()
  assert.equal(metrics.streetPrograms.tries,2)
  assert.equal(calls.length,1)
  mesh()
  draw()
  assert.equal(calls.length,1)
})

test('不支持并行扩展、上下文丢失或中途替换回调都不启动额外编译',t=>{
  const {scene,camera,gl,context,mesh,draw,start,calls,original}=setup(t)
  mesh()
  gl.extensions.clear()
  assert.equal(start(),null)
  gl.extensions.add('KHR_parallel_shader_compile')
  const release=start()(camera)
  context.lost=true
  draw()
  release()
  assert.equal(scene.onBeforeRender,original)
  assert.equal(start(),null)
  context.lost=false
  const end=start()(camera)
  const other=()=>{}
  scene.onBeforeRender=other
  end()
  assert.equal(scene.onBeforeRender,other)
  assert.equal(calls.length,0)
})

test('触屏只排小批量，若渲染器抛错不吞错误也不残留回调',t=>{
  const {scene,camera,gl,mesh,draw,start,calls,metrics,original}=setup(t,5)
  for(let i=0;i<160;i++)mesh()
  const end=start()(camera)
  draw()
  end()
  assert.equal(calls[0].count.length,128)
  assert.equal(metrics.streetPrograms.overBudget,32)
  assert.equal(scene.onBeforeRender,original)
  gl.compile=()=>{throw Error('shader')}
  const undo=start()(camera)
  assert.throws(()=>draw(),/shader/)
  undo()
  assert.equal(scene.onBeforeRender,original)
  assert.equal(gl.debug.checkShaderErrors,true)
})

test('两个预热入口都沿用当前不可变的渲染配置，异常路径也一样',t=>{
  for(const mode of ['no-shadow','normal','vsm','throw']){
    const {scene,camera,gl,mesh,draw,start}=setup(t)
    mesh()
    const type=mode==='vsm'?VSMShadowMap:PCFShadowMap
    gl.shadowMap=Object.freeze({enabled:mode!=='no-shadow',type})
    const seen=[]
    const group=new Group().add(mesh())
    gl.compileAsync=()=>seen.push(gl.shadowMap.type)
    gl.compile=()=>{seen.push(gl.shadowMap.type);if(mode==='throw')throw Error('abort')}
    prepareStreetPrograms(group,()=>({gl,scene,camera}))
    const end=start()(camera)
    if(mode==='throw')assert.throws(()=>draw(),/abort/)
    else draw()
    assert.equal(gl.shadowMap.type,type)
    assert.deepEqual(seen,[type,type])
    end()
  }
})

test('低核数和小内存设备最多选 64 项，不扫描剩余物体的包围盒',t=>{
  for(const device of [{hardwareConcurrency:4},{deviceMemory:2}]){
    const {gl,camera,mesh,draw,start,calls,metrics,scene}=setup(t)
    Object.assign(gl.domElement.ownerDocument.defaultView.navigator,device)
    for(let i=0;i<64;i++)mesh()
    mesh().intersectsFrustum=()=>assert.fail('budget exceeded')
    const end=start()(camera)
    draw()
    end()
    assert.equal(calls[0].count.length,64)
    assert.equal(metrics.streetPrograms.overBudget,1)
    assert.equal(scene.children.length,66)
  }
})

test('空场景的预热有帧数上限，退出后没有回调也没有额外绘制',t=>{
  const {scene,camera,mesh,draw,start,calls,metrics,original}=setup(t)
  const arm=start()
  for(let i=0;i<60;i++){
    const end=arm(camera)
    draw()
    end()
    assert.equal(scene.onBeforeRender,original)
  }
  assert.equal(arm(camera),undefined)
  assert.equal(metrics.streetPrograms.result,'no-colour-pass')
  mesh()
  draw()
  assert.equal(calls.length,0)
})
