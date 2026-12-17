import {Group} from 'three'
import {prepareStreetPrograms} from './useStreetPrograms.js'

// The first request for a car turns the camera across the road. Its paint,
// glass and the reverse-facing facades can otherwise link serially in the
// arrival frame. Queue a few real surfaces after the street is playable.
// No extra render, material copy, scene mutation or blocking readiness poll.
function collect(gl,scene) {
  const cars=[],street=[],seen=new Set()
  scene.traverseVisible(o=>{
    if(!o.isMesh||o.isSkinnedMesh||o.isBatchedMesh)return
    const m=o.material
    if(!m?.isMeshStandardMaterial||!m.visible||m.isNodeMaterial||seen.has(m))return
    if(gl.properties?.has?.(m)&&gl.properties.get(m).currentProgram)return
    const list=m.isMeshPhysicalMaterial?cars:m.vertexColors?street:null
    if(!list||list.length>=64)return
    seen.add(m)
    list.push(o.children.length?Object.create(o,{children:{value:[]}}):o)
  })
  const batch=new Group()
  batch.children.push(...cars,...street)
  return batch
}

export function approachPrograms(gl,scene,getFrame,stats) {
  if(gl.getContext().isContextLost()||!gl.extensions.has('KHR_parallel_shader_compile'))return
  const batch=collect(gl,scene)
  if(stats)stats.turnMaterials=batch.children.length
  return prepareStreetPrograms(batch,getFrame)
}
