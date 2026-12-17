import {WebGLRenderTarget,HalfFloatType} from 'three'
import {drainStreetPrograms} from './useStreetPrograms.js'
import {prepareVisible} from './prepareVisible.js'

// Art uses a private linear offscreen colour target. Link against a 1 px
// equivalent so Three selects the very same shaders without drawing a pixel
// or borrowing the composer's buffers. Neither depth nor MSAA is sampled.
function enqueue(gl,scene,camera,prepare) {
  if(scene.matrixWorldAutoUpdate)scene.updateMatrixWorld()
  if(!camera.parent&&camera.matrixWorldAutoUpdate)camera.updateMatrixWorld()
  const previous=new Set(gl.info.programs)
  const face=gl.getActiveCubeFace(),mip=gl.getActiveMipmapLevel()
  const target=new WebGLRenderTarget(1,1,{type:HalfFloatType,depthBuffer:false})
  try {
    gl.setRenderTarget(target)
    drainStreetPrograms(gl,scene,camera)
    prepare.queue(camera,target)
  } finally {
    gl.setRenderTarget(null,face,mip)
    target.dispose()
  }
  return gl.info.programs.filter(p=>!previous.has(p))
}

// Return false only while the existing entry preview is covering the canvas.
// A normal camera or pipeline change, context loss, missing readiness API, or
// long link always gives control back to the standard rendering path.
export function streetStartup(gl,scene,metrics,now=()=>performance.now()) {
  const stats=metrics||{}
  const prepare=prepareVisible(gl,scene,stats)
  if(!prepare)return null
  let active=null,done=false
  const batch=stats.streetPrograms
  function finish(reason,entry) {
    done=true
    if(active) {
      batch.waitMs=now()-active.start
      active=null
      entry?.link?.(0,0)
    }
    batch.outcome=reason
  }
  function frame(camera,pipeline,entry) {
    if(done)return
    const supported=entry?.link&&pipeline&&gl.domElement?.isConnected&&
      !camera.isArrayCamera&&!gl.xr?.isPresenting&&!scene.overrideMaterial&&
      gl.getRenderTarget()===null&&gl.debug?.checkShaderErrors&&gl.info.programs&&
      !gl.getContext().isContextLost()
    if(active) {
      if(!supported||active.camera!==camera||active.pipeline!==pipeline)return finish('changed',entry)
      if(now()-active.start>3000)return finish('timeout',entry)
      let ready=0
      for(const item of active.programs) {
        if(!item.program||item.usedTimes===0)return finish('disposed',entry)
        if(item.isReady())ready++
      }
      batch.pollFrames++
      if(ready===active.programs.length) {
        batch.linked=ready
        return finish('ready',entry)
      }
      if(ready!==batch.linked) {
        batch.linked=ready
        entry.link(ready,active.programs.length)
      }
      return false
    }
    if(!supported) {
      const release=prepare(camera)
      if(!release)finish('ordinary',entry)
      return release
    }
    const programs=enqueue(gl,scene,camera,prepare)
    if(batch.result!=='queued'||!programs.length||programs.some(p=>typeof p.isReady!=='function')){
      return finish('ordinary',entry)
    }
    active={programs,camera,pipeline,start:now()}
    Object.assign(batch,{links:programs.length,linked:0,pollFrames:0})
    entry.link(0,programs.length)
    return false
  }
  return frame
}
