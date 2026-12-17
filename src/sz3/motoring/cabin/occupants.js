import {Group, Mesh, MeshLambertMaterial} from 'three'
import {mould} from './form.js'
import {seatsFor} from './seats.js'
import {trim} from './trim.js'
import {rider} from './riders.js'

// Static silhouettes for occupied public road cars. Attach once to the
// grounded, metre-scaled outer group. A single indexed draw contains the
// lining, both seats, the driver and finally the optional passenger.
export function makeOccupants(modelId){
  const p=seatsFor(modelId)
  if(!p)return null
  const root=new Group()
  root.name='前排乘员'
  root.userData.noMerge=true
  const g=mould()
  trim(g,p)
  rider(g,p,true)
  const solo=g.count()
  rider(g,p,false)
  const geometry=g.finish()
  const material=new MeshLambertMaterial({vertexColors:true})
  const mesh=new Mesh(geometry,material)
  mesh.name='座舱 · 前排'
  mesh.matrixAutoUpdate=false
  mesh.raycast=()=>{}
  root.add(mesh)
  let current=-1,disposed=false
  function setCount(n){
    if(disposed)return
    const count=n===2?2:n===1?1:0
    if(count===current)return
    current=count
    root.visible=count!==0
    geometry.setDrawRange(0,count===2?geometry.index.count:count===1?solo:0)
  }
  function dispose(){
    if(disposed)return
    setCount(0)
    disposed=true
    root.removeFromParent()
    root.clear()
    geometry.dispose()
    material.dispose()
  }
  setCount(0)
  return {root,setCount,dispose}
}
