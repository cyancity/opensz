import {Suspense,useEffect} from 'react'
import {Canvas} from '@react-three/fiber'
import {initialAA,renderDpr} from '../perf/settings.js'
import PauseGate from './screen/PauseGate.jsx'
import CityRenderer from '../perf/CityRenderer.jsx'
import GarageEntrance from '../cars/GarageEntrance.jsx'
import {SzScene} from './SzScene.jsx'
import StreetOverlays from './StreetOverlays.jsx'
import {SzPanels} from './Panels.jsx'
import Rush from './Rush.jsx'
import Feedback,{FeedbackCapture} from '../feedback/Feedback.jsx'
import {ModObjects,ExtensionPanels,StreetPresence} from './StreetExtensions.jsx'

export default function StreetGame(){
  useEffect(()=>{
    if(!import.meta.env.DEV||new URLSearchParams(location.search).get('qa')!=='1')return
    let mounted=true,release
    import('./cityQa.js').then(({installCityQA})=>{if(mounted)release=installCityQA()})
    return ()=>{mounted=false;release?.()}
  },[])
  return <>
    <Canvas shadows="percentage" camera={{position:[0,30,60],fov:55,near:.045,far:480}} dpr={renderDpr()}
      gl={{antialias:initialAA,powerPreference:'high-performance',stencil:false}}>
      <PauseGate/>
      <CityRenderer street/>
      <FeedbackCapture/>
      <ModObjects/>
      <Suspense fallback={null}>
        <SzScene/>
        <StreetPresence/>
        <GarageEntrance/>
      </Suspense>
    </Canvas>
    <StreetOverlays/>
    <SzPanels/>
    <Rush/>
    <Feedback/>
    <ExtensionPanels/>
  </>
}
