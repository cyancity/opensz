import {useLayoutEffect,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {phoneLens} from '../hand/state.js'
import {drive} from '../../drive/store.js'
import {postcards} from '../postcard/runtime.js'
import {createCompanions} from './visual/index.js'
import {connectPeers} from '../stories/bridge.js'
import {createPassengerLens} from './pair/lens.js'
import {ride} from './pair/street.js'
import {circle,roofGesture,publishStreet} from './runtime.js'

import {streetSeating} from './seatSync.js'
import {terrace} from './worldFrame.js'
import {hideRoofPeers} from '../../cars/memento/permit.js'

export default function Frames({controls,walk=true,pass}){
  const scene=useThree(s=>s.scene)
  const manager=useRef(null),next=useRef(0)
  const zone=controls?'roof':'street'
  useLayoutEffect(()=>{
    if(!walk){circle.away();return}
    if(!document.hidden)circle.foreground()
    const m=createCompanions({scene,zone})
    const lens=zone==='street'?createPassengerLens():null
    const watch=lens?circle.subscribe(()=>{
      if(circle.read().pair?.phase!=='riding')lens.restore()
    }):null
    manager.current={m,lens,seats:zone==='street'?streetSeating():null}
    const disconnect=zone==='street'?connectPeers(()=>circle.frames('street')):null
    const unsubscribe=zone==='street'?postcards.setPeers(()=>m.subjects()):null
    return ()=>{
      if(lens)circle.pair.stop()
      watch?.()
      lens?.restore()
      disconnect?.()
      unsubscribe?.()
      manager.current=null
      m.dispose()
    }
  },[scene,zone,walk])
  // A passenger has no active local camera rig. Apply its one sample early so
  // roadside geometry, crowds, shadows and audio all see the same viewpoint.
  useFrame(({camera})=>{
    const current=manager.current
    if(!current?.lens||document.hidden)return
    current.scenic=null
    const {pair,partner}=circle.read()
    if(pair?.phase!=='riding')return
    const frame=circle.pair.sample()
    if(!frame)return
    current.scenic=current.lens.show(camera,circle.frames('street'),partner,frame)
    if(current.scenic)ride.lag(frame.stale)
    else circle.pair.stop(pair)
  },-.35)
  useFrame(({camera,clock,gl},dt)=>{
    if(!manager.current||document.hidden)return
    const {m,lens,seats}=manager.current
    const now=performance.now()
    const peers=manager.current.scenic??(zone==='roof'&&hideRoofPeers()?[]:circle.frames(zone,now))
    seats?.(circle.read().id,peers)
    if(!controls)publishStreet(now,false)
    else if(now>=next.current){
      circle.publish(terrace(controls.current.walk,pass,roofGesture))
      next.current=now+82
    }
    const {pair}=circle.read()
    if(lens&&pair?.role==='driver')circle.pair.capture(camera,drive.vehicle,drive.carView,clock.elapsedTime)
    m.setLabelsVisible(pair?.phase!=='riding'&&!drive.photoActive&&!document.body.classList.contains('photo-mode'))
    // Keep idle companions alive but out of the street camera. A photo
    // invitation is valid for exactly one peer and one shutter release.
    const lensPeer=zone!=='street'?null:drive.photoActive?0:!phoneLens.active?null:
      phoneLens.pair?.started&&phoneLens.pair.valid()?phoneLens.pair.id:0
    m.update(peers,Math.min(.125,dt),camera,lensPeer,manager.current.scenic?circle.read().partner:0,gl.domElement)
    if(lensPeer&&phoneLens.selfie)m.focus(lensPeer,gl.domElement,phoneLens.exposure?.pair===phoneLens.pair)
  },controls?0:.25)
  return null
}
