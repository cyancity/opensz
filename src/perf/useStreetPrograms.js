import {useEffect} from 'react'
import {useThree} from '@react-three/fiber'

// A compile from a plain animation callback sees the canvas target. The
// street's colour pass can use a linear render target instead. That changes
// Three's tone mapping and program key, even for the exact same object.
// Join the next real colour pass before Three builds its render list. Only
// the registered instanced groups are compiled, never the whole city.
const pending=new WeakMap()

export function prepareStreetPrograms(group,getFrame){
  if(!group?.isGroup||!group.children.length)return
  const {gl,scene}=getFrame()
  if(gl.getContext().isContextLost()||!gl.extensions.has('KHR_parallel_shader_compile'))return
  let job=pending.get(scene)
  if(!job){
    const original=scene.onBeforeRender
    const groups=new Set()
    function release(){
      if(pending.get(scene)!==job)return
      if(scene.onBeforeRender===before)scene.onBeforeRender=original
      pending.delete(scene)
    }
    function before(renderer,target,camera,buffer){
      original.call(this,renderer,target,camera,buffer)
      flush(renderer,target,camera)
    }
    function flush(renderer,target,camera){
      if(!groups.size||renderer!==gl||target!==scene||scene.overrideMaterial||camera!==getFrame().camera)return
      release()
      if(!gl.getContext().isContextLost()){
        for(const item of groups)void gl.compileAsync(item,camera,scene)
      }
      groups.clear()
    }
    job={groups,release,before,flush}
    pending.set(scene,job)
    scene.onBeforeRender=before
  }
  job.groups.add(group)
  return ()=>{
    job.groups.delete(group)
    if(!job.groups.size)job.release()
  }
}

// Drain our own queue only. Foreign before-render callbacks still run
// exactly once, at the actual draw with the real scene colour target.
export function drainStreetPrograms(gl,scene,camera){
  const job=pending.get(scene)
  if(job&&scene.onBeforeRender===job.before)job.flush(gl,scene,camera)
}

export function useStreetPrograms(group){
  const getFrame=useThree(s=>s.get)
  useEffect(()=>prepareStreetPrograms(group,getFrame),[group,getFrame])
}
