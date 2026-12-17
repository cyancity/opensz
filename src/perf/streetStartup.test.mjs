import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PerspectiveCamera,Scene,Group,BoxGeometry} from 'three'
import {streetStartup} from './streetStartup.js'
import {prepareStreetPrograms} from './useStreetPrograms.js'

function init() {
  let time=0,target=null,disposals=0,passCount=0,ready=0
  const screen=new Mesh(new BoxGeometry())
  const scene=new Scene(),camera=new PerspectiveCamera()
  scene.add(screen);camera.position.z=2
  scene.onBeforeRender=()=>passCount++
  const stats={},updates=[]
  const entry={link:(...args)=>updates.push(args)}
  const context={isContextLost:()=>false}
  const gl={
    properties:new WeakMap(),info:{programs:[]},getRenderTarget:()=>target,
    extensions:new Set(['KHR_parallel_shader_compile']),debug:{checkShaderErrors:true},
    getContext:()=>context,getActiveCubeFace:()=>3,getActiveMipmapLevel:()=>1,domElement:{isConnected:true},
    setRenderTarget(t,face,mip){
      if(t){
        assert.equal(t.width*t.height,1)
        t.addEventListener('dispose',()=>disposals++)
      }else assert.deepEqual([face,mip],[3,1])
      target=t
    },
    compile(batch,eye,world){
      assert.equal(world,scene)
      assert.equal(eye,camera)
      assert.ok(target.isWebGLRenderTarget)
      for(const i of [1,2])gl.info.programs.push({isReady:()=>ready>=i,program:{},usedTimes:1})
    }
  }
  const render=streetStartup(gl,scene,stats,()=>time)
  return {entry,scene,camera,stats,gl,context,updates,screen,
    read:()=>({target,passCount,disposals}),frame:(t=0,n=0,pipe=true)=>{time=t;ready=n;return render(camera,pipe,entry)}}
}

test('links on a linear target, yields until ready, keeps diagnostics and never calls a foreign draw hook',()=>{
  const {frame,stats,read,updates,gl}=init()
  assert.equal(frame(),false)
  assert.deepEqual(read(),{target:null,passCount:0,disposals:1})
  assert.equal(frame(50),false)
  assert.equal(frame(200,1),false)
  assert.equal(frame(500,1),false)
  assert.equal(frame(560,2),undefined)
  assert.equal(frame(590,0),undefined)
  assert.deepEqual(updates,[[0,2],[1,2],[0,0]])
  assert.equal(stats.streetPrograms.outcome,'ready')
  assert.equal(stats.streetPrograms.waitMs,560)
  assert.equal(stats.streetPrograms.linked,stats.streetPrograms.links)
  assert.equal(gl.debug.checkShaderErrors,true)
  assert.equal(read().disposals,1)
})

test('registered instancing groups keep the same camera and are drained once before the visible batch',()=>{
  const {gl,scene,camera,frame,stats,read}=init()
  const group=new Group()
  group.add(new Mesh())
  let count=0
  gl.compileAsync=(g,cam,s)=>{
    count++
    assert.equal(g,group)
    assert.equal(cam,camera)
    assert.equal(s,scene)
    gl.info.programs.push({isReady:()=>true,program:{},usedTimes:1})
  }
  const cleanup=prepareStreetPrograms(group,()=>({gl,scene,camera}))
  frame()
  assert.equal(count,1)
  assert.equal(stats.streetPrograms.links,3)
  assert.equal(read().passCount,0)
  frame(100,2);cleanup()
  scene.onBeforeRender(gl,scene,camera,null)
  assert.equal(read().passCount,1)
  assert.equal(count,1)
})

test('timeout, device loss, replacement, disposed programs and unsupported APIs fall back to a normal frame',()=>{
  for(const path of ['timeout','changed','disposed','pipeline','lost']){
    const {gl,frame,context,stats}=init()
    frame()
    if(path==='changed')gl.domElement.isConnected=false
    if(path==='lost')context.isContextLost=()=>true
    if(path==='disposed')gl.info.programs[1].program=null
    assert.equal(frame(path==='timeout'?3001:18,0,path!=='pipeline'),undefined)
    assert.equal(stats.streetPrograms.outcome,['lost','pipeline'].includes(path)?'changed':path)
  }
  const {gl,frame,read}=init()
  gl.compile=()=>gl.info.programs.push({})
  assert.equal(frame(),undefined)
  assert.equal(read().disposals,1)
  const b=init()
  const release=b.frame(30,0,false)
  release()
  assert.equal(b.read().disposals,0)
})

test('a compile error still restores the previous target and lets the entry boundary report it',()=>{
  const {gl,frame,read}=init()
  gl.compile=()=>{throw Error('bad shader')}
  assert.throws(()=>frame(),/bad shader/)
  assert.deepEqual(read(),{target:null,passCount:0,disposals:1})
})
