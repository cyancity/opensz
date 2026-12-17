import {useEffect,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {keys} from '../../drive/input.js'
import {drive} from '../../drive/store.js'
import {steering} from '../touch/input.js'
import {getState} from '../store.js'
import {pilot} from './runtime.js'

export default function PilotTicker(){
  const lamps=useRef()
  useEffect(()=>pilot.leave,[])
  // Manual and touch sampling run at -2. Hand off before physics starts at 0.
  useFrame(({clock},dt)=>{
    if(pilot.owner())pilot.tick(drive.mode==='drive'?drive.vehicle:null,dt,clock.elapsedTime,getState(),keys,steering)
  },-1.5)
  useFrame(({clock})=>{
    const v=pilot.owner(),g=lamps.current
    const visible=!!v?.turnLamp&&!!v.group&&drive.carView!=='seat'&&clock.elapsedTime%.71<.37
    g.visible=visible
    if(!visible)return
    const m=v.group
    g.position.copy(m.position)
    g.scale.copy(m.scale)
    g.quaternion.copy(m.quaternion)
    const x=-v.turnLamp*(v.spec.width||1.87)*.36
    const z=v.spec.length*.495,y=v.spec.height*.45
    g.children[0].position.set(x,y,-z)
    g.children[1].position.set(x,y,z)
  })
  return <group ref={lamps} name="turn-signals" visible={false}>
    {[0,1].map(k=><mesh key={k}>
      <boxGeometry args={[.235,.067,.095]}/>
      <meshBasicMaterial color={[3,1.05,.06]} toneMapped={false}/>
    </mesh>)}
  </group>
}
