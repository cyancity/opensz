import {useLayoutEffect,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {sz} from '../../store.js'
import {postcards} from '../../postcard/runtime.js'
import {drive} from '../../../drive/store.js'
import {isPaused} from '../../screen/pause.js'
import {cardStage} from './runtime.js'
import {createDisplay} from './stand.js'

// Street Canvas only. The controller owns all objects and GPU lifetimes,
// including the case where the editor is paused while RAF is suspended.
export function StageSet(){
  const scene=useThree(state=>state.scene)
  const handle=useRef(null)
  useLayoutEffect(()=>{
    const display=handle.current=createDisplay(scene)
    const off=cardStage.subscribe(()=>{
      if(!cardStage.getState().active)display.dispose()
    })
    return ()=>{off();display.dispose();handle.current=null}
  },[scene])
  useFrame(({camera})=>{
    const state=cardStage.getState()
    if(!state.active)return
    const hidden=drive.mode!=='walk'||drive.photoActive||postcards.getState().active||isPaused()
    handle.current?.update(state,sz.pos,camera.position,hidden)
  })
  return null
}
export default StageSet
