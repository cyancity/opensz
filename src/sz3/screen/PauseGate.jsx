import {useLayoutEffect} from 'react'
import {useThree} from '@react-three/fiber'
import {bindPauseFrames} from './pauseFrames.js'

export default function PauseGate(){
  const get=useThree(state=>state.get)
  useLayoutEffect(()=>bindPauseFrames(get),[get])
  return null
}
