import { useEffect, useMemo } from 'react'
import { LOC_MAP } from '../sz3/locations.js'
import { lettering } from './roof.js'

// 与商店地点检测共用同一入口，由 Player 统一分派 E 键，避免与交接任务冲突。
export default function GarageEntrance(){
  const [x,z]=LOC_MAP.cafe.pos
  const sign=useMemo(()=>lettering('观景天台  ↑','天台咖啡   /   ROOFTOP','#122f46'),[])
  useEffect(()=>()=>{sign.map.dispose();sign.dispose()},[sign])
  return <group position={[x,.061,z-.57]} scale={.2}>
    <mesh position-y={1.65}><boxGeometry args={[4.58,3.3,1.56]}/><meshStandardMaterial color="#253646"/></mesh>
    <mesh position={[0,1.32,.8]}><planeGeometry args={[3.52,2.64]}/><meshStandardMaterial color="#0c141b"/></mesh>
    {[-1,1].map(d=><mesh key={d} position={[d*.8,1.25,.83]}>
      <boxGeometry args={[1.57,2.5,.05]}/><meshStandardMaterial color="#a5b1ae" metalness={.35}/></mesh>)}
    <mesh position={[0,.04,1.71]}><boxGeometry args={[4.58,.08,2]}/><meshStandardMaterial color="#828991"/></mesh>
    <mesh position={[0,3.14,.84]} material={sign}><planeGeometry args={[4.42,1.1]}/></mesh>
  </group>
}
