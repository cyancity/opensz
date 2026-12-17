import {useLayoutEffect} from 'react'
import {useThree} from '@react-three/fiber'
import {useStreetLook} from '../quick/useStreetLook.js'
import {view} from './camera.js'

export default function GuideProjection() {
  const camera=useThree(s=>s.camera)
  const canvas=useThree(s=>s.gl.domElement)
  useStreetLook(canvas)
  useLayoutEffect(()=>{
    Object.assign(view,{camera,canvas})
    return ()=>{
      if (view.camera===camera) Object.assign(view,{camera:null,canvas:null})
    }
  },[camera,canvas])
  return null
}
