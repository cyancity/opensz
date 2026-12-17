import {useSyncExternalStore} from 'react'

let current=null
const listeners=new Set()
function subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
export const getPreview=()=>current
export const usePreview=()=>useSyncExternalStore(subscribe,getPreview,getPreview)
export function preview(session){
  current=session
  for(const listener of listeners)listener()
}

// A mod uses metres in its own coordinate system. Negative Z faces the camera's forward direction.
export function project(point,anchor){
  const s=Math.sin(anchor.yaw),c=Math.cos(anchor.yaw)
  return {x:anchor.x+(point.x*c+point.z*s)/5,z:anchor.z+(point.z*c-point.x*s)/5}
}
// Only live models created from the workshop's car slots may enter the city.
// Importing a record, renaming its id or restoring JSON never grants a test drive.
const trialModels=new WeakSet()
export function streetTrialVehicle(session){
  const v=session?.vehicle
  return trialModels.has(v?.model)?v:null
}
export function testDriveModel(row,models){
  const id={coupe:'gpt-992-gt3',sedan:'gpt-m4-f82',suv:'city-crossover'}[row.model]
  const source=id&&models.find(m=>m.id===id&&(!m.kind||m.kind==='car')&&!m.bike&&!m.owner&&!m.hero&&!m.invincible)
  if(!source)throw Error('这个车型槽尚未安装，请换用已有车型。')
  const model={...source,hero:false,invincible:false,owner:null,id:'mod-'+row.id,name:row.title,color:row.paint,
    build(T){
      const group=source.buildTraffic?source.buildTraffic(T):source.build(T)
      const paint=new T.Color(source.color)
      const seen=new Map()
      group.traverse(mesh=>{
        if(!mesh.isMesh)return
        const swap=m=>{
          if(!m?.color||(!m.color.equals(paint)&&!/paint|body|车漆/i.test(m.name)))return m
          if(!seen.has(m)){
            const copy=m.clone()
            copy.color.set(row.paint)
            seen.set(m,copy)
          }
          return seen.get(m)
        }
        mesh.material=Array.isArray(mesh.material)?mesh.material.map(swap):swap(mesh.material)
      })
      return group
    }}
  trialModels.add(Object.freeze(model))
  return model
}
