import {DoubleSide,Frustum,Group,Matrix4,WebGLCoordinateSystem} from 'three'

// Use the actual exposed geometry, instance/skinning flags and original
// material. A temporary *leaf* gives compile() just this surface. Never
// reparent a live mesh or walk invisible descendants through a visible one.
function surface(object,material){
  if(!object.children.length&&object.material===material)return object
  return Object.create(object,{children:{value:[]},material:{value:material}})
}

function firstBatch(renderer,scene,camera,limit,stats){
  const batch=new Group(),seen=new Set()
  const clip=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const frustum=new Frustum().setFromProjectionMatrix(clip,WebGLCoordinateSystem,camera.reversedDepth)
  function select(o,m){
    if(!m?.isMaterial||m.visible===false||m.isNodeMaterial||seen.has(m))return
    // The transparent two-pass path mutates side and needsUpdate. Leave
    // it, and extra variants of one material, to the normal draw path.
    if(m.transparent&&m.side===DoubleSide&&!m.forceSinglePass)return
    seen.add(m)
    // The registered street groups run first. They already queued their
    // programs, including future visible instances, against this target.
    if(renderer.properties?.has?.(m)&&renderer.properties.get(m).currentProgram){
      stats.alreadyPrepared++
      return
    }
    if(batch.children.length<limit)batch.children.push(surface(o,m))
    else stats.overBudget++
  }
  scene.traverseVisible(o=>{
    if(!(o.isMesh||o.isLine||o.isPoints||o.isSprite)||o.isBatchedMesh||
       !o.layers.test(camera.layers)||o.count===0||!o.geometry||o.geometry.drawRange?.count===0)return
    if(batch.children.length>=limit){stats.overBudget++;return}
    if(o.frustumCulled&&!o.intersectsFrustum(frustum))return
    stats.visible++
    if(Array.isArray(o.material)){
      const range=o.geometry.drawRange
      for(const g of o.geometry.groups){
        if(g.count<=0||g.start>=range.start+range.count||g.start+g.count<=range.start)continue
        select(o,o.material[g.materialIndex])
      }
    }else select(o,o.material)
  })
  return batch
}

// StreetGame starts with R3F's "percentage" (PCF). Three r187 otherwise
// changes the default soft PCF key between this hook and the colour draw,
// discarding the work. Always use the renderer's actual, unmodified state.
export function prepareVisible(gl,scene,metrics=null){
  const stats={result:'waiting',tries:0}
  if(metrics)metrics.streetPrograms=stats
  const context=gl.getContext()
  if(!gl.compile||!gl.extensions?.has?.('KHR_parallel_shader_compile')||context.isContextLost()){
    stats.result='unsupported'
    return null
  }
  const device=gl.domElement?.ownerDocument?.defaultView?.navigator
  stats.limit=device?.deviceMemory<=4||device?.hardwareConcurrency<=4?64:device?.maxTouchPoints>0?128:512
  function queue(camera,buffer){
    if(stats.result!=='waiting')return
    if(context.isContextLost()){stats.result='lost';return}
    const start=performance.now()
    Object.assign(stats,{visible:0,alreadyPrepared:0,overBudget:0})
    const batch=firstBatch(gl,scene,camera,stats.limit,stats)
    // A canvas can render an empty Suspense fallback before the street.
    if(!batch.children.length)return
    const ready=performance.now()
    Object.assign(stats,{at:start,scanMs:ready-start,materials:batch.children.length,
      offscreen:!!buffer,initialPrograms:gl.info.programs?.length,checks:gl.debug?.checkShaderErrors===true})
    // Only enqueue link work here. Do not wait for completion, fetch
    // uniforms, change targets, or suppress the renderer's diagnostics.
    stats.result='compiling'
    try{
      gl.compile(batch,camera,scene)
      stats.result='queued'
      stats.afterPrograms=gl.info.programs?.length
    }finally{
      batch.children.length=0
      stats.queueMs=performance.now()-ready
    }
  }
  function arm(camera){
    if(stats.result!=='waiting')return
    if(++stats.tries>60){stats.result='no-colour-pass';return}
    const previous=scene.onBeforeRender
    function release(){
      if(scene.onBeforeRender===before)scene.onBeforeRender=previous
    }
    function before(renderer,target,eye,buffer){
      // A pending useStreetPrograms job restores its own predecessor by
      // identity. Unwrap before invoking it, and never overwrite its cleanup.
      release()
      previous.call(this,renderer,target,eye,buffer)
      if(renderer!==gl||target!==scene||eye!==camera||scene.overrideMaterial||
         eye.isArrayCamera||gl.xr?.isPresenting||gl.getRenderTarget()!==buffer){
        if(scene.onBeforeRender===previous)scene.onBeforeRender=before
        return
      }
      queue(camera,buffer)
    }
    scene.onBeforeRender=before
    return release
  }
  return Object.assign(arm,{queue})
}
