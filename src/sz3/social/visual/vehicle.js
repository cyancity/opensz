import * as T from 'three'
import {CARS,MOTORCYCLES} from '../../../cars/registry.js'
import {mergeStatic} from '../../../perf/merge.js'
import {mountCabin} from '../../motoring/cabin/fit.js'
import {carNames} from '../pose.js'

const models=new Map([...CARS,...MOTORCYCLES].map(model=>[model.id,model]))
export function carFor(code){
  return models.get(carNames[code])||CARS[0]
}

// Remote cars only mirror the public shell. Never create a Vehicle, attach
// a driver, read an imported car pack or fire a local engine/audio hook.
function buildShell(model){
  const source=model.build(T)
  const {group}=mergeStatic(source)
  const obsolete=new Set()
  source.traverse(o=>{if(o.geometry)obsolete.add(o.geometry)})
  for(const geo of obsolete)geo.dispose()
  const box=new T.Box3().setFromObject(group)
  group.position.y=-box.min.y
  group.updateMatrix()
  const height=box.max.y-box.min.y
  return {group,height,width:box.max.x-box.min.x,length:box.max.z-box.min.z,count:0}
}

function disposeShell({group}){
  const materials=new Set(),maps=new Set()
  group.traverse(o=>{
    o.geometry?.dispose()
    if(o.material)materials.add(o.material)
  })
  for(const mat of materials){
    if(mat.map)maps.add(mat.map)
    mat.dispose()
  }
  for(const map of maps)map.dispose()
}

export function makeVehicle(pool,model,unit){
  let shell=pool.get(model.id)
  if(!shell){
    shell=buildShell(model)
    pool.set(model.id,shell)
  }
  shell.count++
  const root=new T.Group()
  root.name='同行 · '+model.name
  root.scale.setScalar(unit)
  const body=shell.group.clone()
  body.traverse(o=>{o.raycast=()=>{}})
  root.add(body)
  let cabin=null,near=false
  function occupy(count){
    if(count&&!near){
      cabin=mountCabin(root,model.id,body)
      near=true
    }
    cabin?.setCount(count)
  }
  function frame(s){
    root.position.set(s.x,s.y,s.z)
    root.rotation.y=s.yaw
  }
  function dispose(){
    cabin?.dispose()
    root.removeFromParent()
    if(--shell.count===0){
      disposeShell(shell)
      pool.delete(model.id)
    }
  }
  return {root,frame,occupy,dispose,height:shell.height*unit,width:shell.width*unit,length:shell.length*unit,vehicle:true}
}
