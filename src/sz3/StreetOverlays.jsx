import {SzHud} from './Hud.jsx'
import DriveHud from './DriveHud.jsx'
import OrderHud from './order/OrderHud.jsx'
import Guide from './guide/Guide.jsx'
import Credits from './mapBoundary/Credits.jsx'
import QuickControls from './quick/QuickControls.jsx'
import NearbyTalk from './avatar/NearbyTalk.jsx'
import GestureWheel from './avatar/GestureWheel.jsx'
import ArtSwitch from '../art/ArtSwitch.jsx'
import {selectOriginal} from '../perf/streetArt.js'
import './portable.css'
import './hudGlass.css'

const demo=new URLSearchParams(location.search).get('artdemo')==='1'
export default function StreetOverlays(){
  return <>
    <div className="city-street">
      <SzHud/>
      <Guide/>
      <OrderHud/>
    </div>
    <DriveHud/>
    <GestureWheel/>
    <NearbyTalk/>
    <QuickControls/>
    <Credits/>
    {demo&&<div onClickCapture={selectOriginal}><ArtSwitch/></div>}
  </>
}
