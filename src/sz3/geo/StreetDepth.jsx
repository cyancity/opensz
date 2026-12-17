import {lazy,Suspense,useMemo,useEffect,useSyncExternalStore} from 'react'
import {useFrame} from '@react-three/fiber'
import {prefs,subscribeQuality,quality} from '../../perf/settings.js'
import {drive,onDrive} from '../../drive/store.js'
import {facadeUniforms} from '../../FutianScene.jsx'
import {streetFurniture} from '../collision/streetLayout.js'
import {avenueTrees} from '../collision/avenueLayout.js'
import {Y} from '../streetData.js'
import {createCanopy} from '../avenue/canopy/canopy.js'
import {isPaused,onPauseChange} from '../screen/pause.js'
import {scenicView} from '../social/pair/scenery.js'
import Horizon from './distance/Horizon.jsx'

const AfterRain=lazy(()=>import('./afterRain/AfterRain.jsx'))
const inside=()=>drive.mode==='drive'
const conditions=()=>prefs().weather
function Rain(){
  const weather=useSyncExternalStore(subscribeQuality,conditions)
  const inVehicle=useSyncExternalStore(onDrive,inside)
  const passenger=useSyncExternalStore(scenicView.subscribe,scenicView.live)
  const paused=useSyncExternalStore(onPauseChange,isPaused)
  if(weather==='clear')return null
  return <Suspense fallback={null}>
    <AfterRain intensity={weather==='rain'?.92:.53} maxDistance={12} paused={paused}
      night={facadeUniforms.uNight} quality={quality} inVehicle={passenger||inVehicle||weather==='after'}/>
  </Suspense>
}

// Street and avenue retain their original trunks, palms and colliders. One
// distance budget covers all broadleaf crowns, including at road junctions.
export default function StreetDepth(){
  const canopy=useMemo(()=>createCanopy({
    street:streetFurniture().trees,avenue:[...avenueTrees(-1),...avenueTrees(1)],pavingY:Y.paving,
  }),[])
  useFrame(({camera})=>canopy.update(camera,quality))
  useEffect(()=>()=>canopy.dispose(),[canopy])
  return <>
    <primitive object={canopy.group} dispose={null}/>
    <Horizon night={facadeUniforms.uNight}/>
    <Rain/>
  </>
}
