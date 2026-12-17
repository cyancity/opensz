import {useEffect,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {drive} from '../drive/store.js'
import {playField,stopField,updateField} from '../audio/field/index.js'
import {createSkidPlayer} from '../audio/skid/index.js'
import {getState,sz} from './store.js'
import {scenicView} from './social/pair/scenery.js'
import {createStreetSampler} from './streetSound.js'

export default function StreetAudio(){
  const frame=useRef(null)
  useEffect(()=>{
    const skid=createSkidPlayer()
    const sample=createStreetSampler({updateField,playField})
    let away=false
    const refresh=()=>sample(performance.now(),drive.vehicle,getState(),sz.pos,
      scenicView.read(),!away&&!document.hidden)
    const hide=()=>{away=true;refresh()}
    const show=()=>{away=false;refresh()}
    frame.current=()=>{
      skid.update(drive.vehicle)
      refresh()
    }
    // Reattach gesture listeners on return, even before the first frame.
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('pagehide',hide)
    window.addEventListener('pageshow',show)
    refresh()
    return ()=>{
      frame.current=null
      document.removeEventListener('visibilitychange',refresh)
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',show)
      skid.dispose()
      stopField()
    }
  },[])
  useFrame(()=>frame.current?.())
  return null
}
