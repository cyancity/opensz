import {useMemo,useLayoutEffect} from 'react'
import {useFrame} from '@react-three/fiber'
import {drive} from '../../drive/store.js'
import {createDriverCabin} from './cabin/fit.js'
import {hasPassenger} from './cabin/sharing.js'
import PilotTicker from '../autopilot/PilotTicker.jsx'
import VehicleSmoke from '../VehicleSmoke.jsx'
import ImpactParticles from './ImpactParticles.jsx'
import SkidEffects from './SkidEffects.jsx'
import DrivingBoundary from '../mapBoundary/DrivingBoundary.jsx'
import ReverseGuide from './reverse/ReverseGuide.jsx'

// Render after the vehicle step. These pools stay alive across seat changes
// and dismounts so short-lived effects can finish without retaining a car.
export default function VehicleEffects(){
  const seats=useMemo(createDriverCabin,[])
  useLayoutEffect(()=>seats.dispose,[seats])
  useFrame(()=>seats.update(drive.mode==='drive'?drive.vehicle:null,hasPassenger()))
  return <><PilotTicker/><VehicleSmoke/><ImpactParticles/><SkidEffects/><ReverseGuide/><DrivingBoundary/></>
}
