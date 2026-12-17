import {useEffect,useMemo,useSyncExternalStore} from 'react'
import {useFrame} from '@react-three/fiber'
import {onDrive} from '../../drive/store.js'
import {rider,riding} from './session.js'
import {makeCycle,ridePose} from './art/index.js'
import {makeRideShadows} from './wheelShadow.js'

function InUse({actor,modelRef,scale}){
  const color=rider.dock?.color
  const bike=useMemo(()=>makeCycle({color}),[color])
  const shadows=useMemo(()=>makeRideShadows(),[])
  useEffect(()=>()=>bike.dispose(),[bike])
  useEffect(()=>()=>shadows.dispose(),[shadows])
  useFrame(()=>{
    const model=modelRef.current
    bike.root.visible=!!model&&rider.active
    if(!bike.root.visible){
      shadows.mesh.visible=false
      return
    }
    bike.root.position.copy(model.position)
    bike.root.quaternion.copy(model.quaternion)
    bike.step(rider)
    shadows.update(bike.root.position,rider)
    if(model.visible&&actor.current)ridePose(actor.current,model,scale,rider)
  },.32)
  return <>
    <primitive object={bike.root} dispose={null}/>
    <primitive object={shadows.mesh} dispose={null}/>
  </>
}

export default function MountedCycle(props){
  const active=useSyncExternalStore(onDrive,riding,riding)
  return active?<InUse {...props}/>:null
}
