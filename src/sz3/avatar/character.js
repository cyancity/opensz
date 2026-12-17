import * as T from 'three'
import { normalizeAppearance, hexColor } from './appearance.js'
import { Sculpt } from './modeling.js'
import { makeRig, proportions, gaitState, pose } from './skeleton.js'
import { face } from './face.js'
import { hair } from './hair.js'
import { jacket } from './jacket.js'
import { trousers } from './trousers.js'
import { sling } from './bag.js'
import { portrait, animateEyes } from './portrait.js'
import { outfitById } from './lookbook.js'
import { tailor } from './tailor.js'
import { bookbag } from './adorn.js'

function sculpt(p,size,rig,look,dye){
  const g=new Sculpt()
  const finishFace=face(g,p,size,rig.ids)
  const finishHair=hair(g,p,size,rig.ids,p.details?look?.detail:null)
  if(look&&look.cut!=='metro')tailor(g,p,size,rig.ids,look,dye)
  else jacket(g,p,size,rig.ids,dye)
  trousers(g,p,size,rig.ids,dye,look)
  if(p.bag){
    if(p.pack==='books')bookbag(g,size,rig.ids,look??{pants:p.pants,accent:dye})
    else sling(g,size,rig.ids)
  }
  const geometry=g.geometry()
  finishFace(geometry)
  finishHair(geometry)
  return geometry
}

// Only the finished bind-pose buffers may be shared. Editor and local
// avatars still own their geometry. Every instance owns its own skeleton,
// portrait, eye uniforms, gait and cleanup, even with the same outfit.
export function makeAvatar(appearance,cloth,borrow=null){
  const p=normalizeAppearance(appearance),size=proportions(p),rig=makeRig(size)
  const look=outfitById(p.look),dye=hexColor(cloth,look?.top??'#4fd2d9')
  const build=()=>sculpt(p,size,rig,look,dye)
  const lease=borrow?.(JSON.stringify([p,dye,look]),build)
  const geometry=lease?.geometry??build()
  const blink={value:0}
  const state=gaitState()
  let map,material,focus,skeleton,disposed=false
  function animate(dt,speed,run,motion){
    pose(rig,state,dt,speed,run,motion)
    blink.value=1-rig.joints.eyes.scale.y
    focus?.()
  }
  function dispose(){
    // A local React preview can acquire GPU buffers again after its
    // development cleanup. Only a borrowed surface is a one-shot lease.
    if(disposed&&lease)return
    disposed=true
    skeleton?.dispose()
    if(lease)lease.release()
    else geometry.dispose()
    map?.dispose()
    material?.dispose()
  }
  try{
    map=portrait(p)
    material=new T.MeshStandardMaterial({
      vertexColors:true,roughness:.74,metalness:.018,map,
    })
    focus=map?animateEyes(material,blink,p):null
    const mesh=new T.SkinnedMesh(geometry,material)
    mesh.name=look?.name??'福田 · 城市旅人'
    mesh.add(rig.joints.hips)
    skeleton=new T.Skeleton(rig.bones)
    mesh.bind(skeleton)
    mesh.castShadow=true
    mesh.frustumCulled=false
    animate(0,0,false,null)
    return {mesh,pose:animate,dispose,rig,gait:state,focus}
  }catch(error){
    dispose()
    throw error
  }
}
