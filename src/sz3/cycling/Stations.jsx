import {useEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {DynamicDrawUsage,Group,InstancedMesh,Matrix4} from 'three'
import {places,rider,station} from './session.js'
import {makeCycle} from './art/index.js'
import {makeStandShadows} from './wheelShadow.js'

export function makeStands(){
  const root=new Group(),matrix=new Matrix4()
  const batches=[...new Set(places.map(d=>d.color))].map(color=>{
    const model=makeCycle({color,stand:true})
    const bikes=places.filter(d=>d.color===color)
    const mesh=new InstancedMesh(model.root.geometry,model.root.material,bikes.length)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.receiveShadow=true
    mesh.frustumCulled=false
    mesh.name='单车停放区'
    mesh.count=0
    root.add(mesh)
    return {model,bikes,mesh}
  })
  const shadows=makeStandShadows(places.length)
  root.add(shadows.mesh)
  let x=Infinity,z=Infinity,version=-1
  function update(px,pz,radius=25){
    if(version===rider.revision&&Math.abs(px-x)+Math.abs(pz-z)<.6)return
    version=rider.revision
    x=px;z=pz
    let shown=0
    for(const {bikes,mesh} of batches){
      let count=0
      for(const original of bikes){
        const d=station(original)
        if(!d||(x-d.x)**2+(z-d.z)**2>radius*radius)continue
        mesh.setMatrixAt(count++,matrix.makeRotationY(d.yaw).setPosition(d.x,d.y+.0015,d.z))
        shadows.add(shown++,matrix,d!==original)
      }
      mesh.visible=count>0
      mesh.count=count
      if(count)mesh.instanceMatrix.needsUpdate=true
    }
    shadows.finish(shown)
  }
  function dispose(){
    shadows.dispose()
    for(const {model,mesh} of batches){
      mesh.removeFromParent()
      mesh.dispose()
      model.dispose()
    }
  }
  return {root,update,dispose}
}
export default function Stations(){
  const kit=useMemo(makeStands,[])
  useEffect(()=>()=>kit.dispose(),[kit])
  useFrame(({camera})=>kit.update(camera.position.x,camera.position.z))
  return <primitive object={kit.root} dispose={null}/>
}
