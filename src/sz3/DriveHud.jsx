import {useLayoutEffect,useRef,useSyncExternalStore} from 'react'
import {subscribeTouchMode,tap,wantsTouch} from './touch/input.js'
import {repairSeconds} from './carCondition.js'
import {drive,onDrive} from '../drive/store.js'
import {sz,useSz} from './store.js'
import {Icon} from './CityDock.jsx'
import {useLimit} from './order/InlineLimit.jsx'
import {useRT} from './script/runtime.js'
import PilotStatus from './autopilot/PilotStatus.jsx'
import Paddles from './motoring/Paddles.jsx'
import RideHud from './cycling/RideHud.jsx'
import {watchInstruments} from './motoring/Tach.js'
import {bikeNearby,boardingHint,onBike} from './quick/riding.js'
import './driveHud.css'

const currentVehicle=()=>drive.mode==='drive'?drive.vehicle:null
const currentView=()=>drive.photoActive?'photo':drive.carView
const cycleState=()=>onBike(drive)?'riding':
  drive.mode==='walk'&&!drive.vehicle&&bikeNearby(sz)?sz.nearVehicleState:null

function Tach({electric}){
  return <div className="sz-drive-tach" data-electric={electric||undefined}
    title={electric?'动力请求 · 踏板输入百分比':'发动机转速 · 红区提示升挡'}>
    <i className="sz-tach-dot" aria-hidden="true"/>
    <i className="sz-tach-track" aria-hidden="true"/>
    {electric&&<small>动力请求</small>}
    <b className="sz-tach-value"/>
    {!electric&&<small>RPM</small>}
  </div>
}

function Instruments({v,seat,touch,restricted,owned}){
  const ref=useRef(null)
  useLayoutEffect(()=>watchInstruments(ref.current,v,touch,restricted),[v,touch,restricted,seat])
  return <div ref={ref} className="sz-drive-hint sz-drive-meter" data-seat={seat||undefined} data-parked={restricted||undefined}>
    <div className="sz-drive-gauge">
      <div className="sz-drive-cluster">
        <div className="sz-drive-summary">
          <Icon name="car" size={16}/>
          <span>
            <strong role="status" aria-atomic="true"><em>车况 </em><b className="sz-drive-condition"/></strong>
            <i className="sz-drive-repair" title="自动恢复剩余时间"/>
            <i className="sz-drive-kph"><i className="sz-kph-sep"> · </i><b/> km/h</i>
          </span>
          <b className="sz-drive-gear" title="挡位"/>
        </div>
        {!seat&&!restricted&&<Tach electric={v.spec?.electric}/>}
      </div>
      <b className="sz-drive-slip"/>
      <b className="sz-drive-assist" aria-live="polite" aria-atomic="true"/>
    </div>
    <div className="sz-drive-warning" aria-live="polite" aria-atomic="true"/>
    {restricted&&touch&&<button type="button" className="sz-park-exit" data-hud-control="" aria-label="下车"
      onClick={()=>{if(drive.mode==='drive'&&drive.vehicle===v)tap('KeyF')}}>下车</button>}
    {restricted&&!touch&&<div className="sz-drive-keys">F 下车</div>}
    {!restricted&&!touch&&!seat&&<div className="sz-drive-keys">
      {owned?'自有':'试驾'} · {v.kind==='moto'?'V':'C'} 视角 · <span className="sz-drive-cruise">{v.kind!=='moto'&&'空格 手刹 · '}H 喇叭</span>
      <span className="sz-drive-launch">W+S 按满 2 秒，松 S 弹射</span> · F 下车
    </div>}
  </div>
}

export default function DriveHud(){
  const st=useSz(),script=useRT()
  const touch=useSyncExternalStore(subscribeTouchMode,wantsTouch)
  const v=useSyncExternalStore(onDrive,currentVehicle)
  const view=useSyncExternalStore(onDrive,currentView)
  const cycle=useSyncExternalStore(onDrive,cycleState)
  const restricted=!!useLimit(st)
  if(st.panel||st.job||st.task?.until||st.route||st.portrait||script.open||script.report||view==='photo')return null
  if(v)return <>
    <PilotStatus touch={touch}/>
    <Paddles v={v} touch={touch} restricted={restricted}/>
    <Instruments v={v} seat={v.kind==='car'&&view==='seat'} touch={touch}
    restricted={restricted} owned={st.carId===v.id}/>
  </>
  if(cycle&&!st.ride&&st.camMode!=='overlook'){
    if(cycle==='riding')return <RideHud touch={touch}/>
    const {action,title}=boardingHint(sz,touch)
    return <div className="sz-drive-hint sz-boarding sz-ride-board">
      <span>{action}<span className="sz-ride-name"> · {title}</span></span>
    </div>
  }
  // Nearby parked cars already follow the city clock. No dashboard timer on foot.
  if(cycle||restricted||!sz.nearVehicle||touch)return null
  const car=sz.nearVehicleState
  return <div className="sz-drive-hint sz-boarding">
    {car?.condition===0?'检修中 '+repairSeconds(car)+'s':'F · 上车（'+sz.nearVehicle+'）'}
  </div>
}
