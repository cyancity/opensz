import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {AdditiveBlending,MathUtils} from 'three'
import {drive} from '../../drive/store.js'
import {beamTexture,setLamps} from './lamps.js'
import {halfLength} from './vehicleFootprint.js'

export default function PlayerLights({night}){
  const map=useMemo(beamTexture,[])
  const beam=useRef(null),last=useRef(null)
  useEffect(()=>()=>map.dispose(),[map])
  useFrame(()=>{
    const v=drive.mode==='drive'?drive.vehicle:null
    if(last.current!==v){
      setLamps(last.current,0)
      last.current=v
    }
    const level=MathUtils.smoothstep(night?.value??0,.3,.6)
    setLamps(v,level)
    const mesh=beam.current
    mesh.visible=!!v&&level>0
    if(!mesh.visible)return
    // 车壳在驾驶席视角下会隐藏，路面光斑独立跟随车头，不继承悬挂俯仰或侧倾。
    const forward=halfLength(v)+15
    mesh.position.set((v.x+Math.sin(v.yaw)*forward)*.2,(v.groundY||0)+.007,
      (v.z+Math.cos(v.yaw)*forward)*.2)
    mesh.rotation.set(-Math.PI/2,v.yaw,0,'YXZ')
    mesh.material.opacity=level*.68
  })
  return <mesh ref={beam} visible={false} renderOrder={3}>
    <planeGeometry args={[9*.2,30*.2]}/>
    <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} blending={AdditiveBlending}/>
  </mesh>
}
