import {useEffect,useState} from 'react'
import TouchControls from './touch/TouchControls.jsx'
import {useHudMenu} from './CityDock.jsx'
import {useRT} from './script/runtime.js'
import {LifeHud} from './life/LifeHud.jsx'
import {useSz} from './store.js'
import HudMap from './hud/HudMap.jsx'
import HudExtras from './hud/HudExtras.jsx'
import Vitals from './hand/Vitals.jsx'
import {PerfHud} from '../perf/PerfHud.jsx'
import {ScriptEntry} from './script/ScriptEntry.jsx'
import Fullscreen from './screen/Fullscreen.jsx'

export function SzHud(){
  const state=useSz()
  const script=useRT()
  const hidden=!!state.panel||state.portrait||script.open||script.report
  const menu=useHudMenu(hidden)
  const mapOpen=state.panel==='map'

  // 距离、方向和剩余时间来自非响应式数据，统一低频刷新。
  const [,tick]=useState(0)
  useEffect(()=>{
    const timer=setInterval(()=>tick(n=>n+1),250)
    return ()=>clearInterval(timer)
  },[])

  return <>
    {!hidden&&<PerfHud/>}
    <ScriptEntry/>
    <Vitals {...{state,menu,hidden}}>
      <div className="city-screen-slot"><Fullscreen/></div>
    </Vitals>
    <LifeHud mapOpen={mapOpen} menu={menu}/>
    <TouchControls/>
    <HudMap hidden={hidden} menu={menu} delivery={state.delivery} mapOpen={mapOpen}/>
    <HudExtras {...{state,menu,hidden}}/>
  </>
}
