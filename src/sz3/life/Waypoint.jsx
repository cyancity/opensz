import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { useSz } from '../store.js'
import {targetOf} from './navigation.js'
import { locationRingsVisible, waypointLayout } from './waypointLayout.js'

export default function Waypoint({places}){
  const s=useSz(), target=s.delivery&&!s.pin?null:targetOf(s)
  const x=target?.pos[0],z=target?.pos[1],id=target?.id
  const layout=useMemo(()=>x==null||z==null?null:waypointLayout(x,z,id,places),[x,z,id,places])
  const ref=useRef()
  useFrame(({clock})=>{
    if(ref.current)ref.current.position.y=.84+Math.sin(clock.elapsedTime*3)*.055
  })
  if(!layout)return null
  const color=s.pin?'#38e6cb':'#ffc85a'
  const ring=locationRingsVisible(s)?layout.ring:layout.soloRing
  return <group position={[x,layout.y,z]}>
    {ring&&<mesh matrixAutoUpdate={false} matrix={ring.matrix}>
      <ringGeometry args={ring.args}/>
      <meshBasicMaterial color={color} toneMapped={false} transparent opacity={.84} depthWrite={false}/>
    </mesh>}
    <mesh ref={ref} position-y={.84}>
      <octahedronGeometry args={[.108]}/>
      <meshStandardMaterial color={color} emissive={s.pin?'#078777':'#dc8116'} emissiveIntensity={.76}/>
    </mesh>
  </group>
}
