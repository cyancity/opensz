import { useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { sz } from '../store.js'
import { motion } from '../contact.js'
import { drive } from '../../drive/store.js'
import { avatarScale, normalizeAppearance } from './appearance.js'
import { makeAvatar } from './character.js'
import { gesturePose } from './gestures.js'
import { createGroundFeet } from './groundFeet.js'

const portrait={preview:true}
const originalFeet=import.meta.env?.DEV&&new URLSearchParams(location.search).get('curbFeet')==='0'

// A height adjustment is only a scale change. It never allocates another
// skeleton or rebuilds the surface when a slider is being dragged.
export default function Avatar({appearance,cloth,preview=false,actorRef}){
  const p=normalizeAppearance(appearance)
  const {gender,build,skin,hair,hairColor,pants,glasses,bag,look,pack,details}=p
  const actor=useMemo(()=>makeAvatar({gender,build,skin,hair,hairColor,pants,glasses,bag,look,pack,details},cloth),
    [gender,build,skin,hair,hairColor,pants,glasses,bag,look,pack,details,cloth])
  const scale=avatarScale(p)
  const feet=useMemo(()=>preview||originalFeet?null:createGroundFeet(),[actor,preview,scale])
  const last=useRef(null)
  useImperativeHandle(actorRef,()=>actor,[actor])
  useEffect(()=>()=>actor.dispose(),[actor])
  useFrame((_,dt)=>{
    if (preview) {
      actor.pose(dt,0,false,portrait)
      return
    }
    const x=sz.pos[0],z=sz.pos[1]
    if (!last.current) last.current={x,z}
    const prev=last.current
    const speed=Math.hypot(x-prev.x,z-prev.z)*5/Math.max(dt,.001)
    prev.x=x
    prev.z=z
    const model=actor.mesh.parent?.parent
    if(!model?.visible){feet?.reset();return}
    actor.pose(dt,speed,sz.running,motion)
    feet?.apply(actor,model,scale,dt,speed,motion,gesturePose,drive.bicycle||sz.running)
  },preview?0:.125) // After the player's world transform, before hand/gesture poses at .25.
  return <group scale={scale} dispose={null}>
    <primitive object={actor.mesh} dispose={null}/>
  </group>
}
