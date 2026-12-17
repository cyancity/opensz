import {useLayoutEffect,useRef,useSyncExternalStore} from 'react'
import {getTouchSettings,subscribeTouchSettings} from '../touch/preferences.js'
import {watchRide} from '../quick/riding.js'
import {rider} from './session.js'

// This meter is exclusive to a checked-out bike. In particular it does
// not mount any gear controls, car alerts or car dashboard subscriptions.
export default function RideHud({touch}){
  const ref=useRef(null)
  const {contextTips}=useSyncExternalStore(subscribeTouchSettings,getTouchSettings,getTouchSettings)
  useLayoutEffect(()=>watchRide(ref.current,rider),[])
  return <div ref={ref} className="sz-drive-hint sz-ride-hud" data-touch={touch||undefined}>
    <div className="sz-ride-gauge" role="group" aria-label="本次骑行">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="5" cy="15" r="4"/><circle cx="19" cy="15" r="4"/>
        <path d="M5 15L9 8L12 15H5M12 15L16 8H9L8 6M6 6H10M19 15L15 5H19"/>
      </svg>
      <span className="sz-ride-kph"><b>0</b> km/h</span>
      <span aria-hidden="true">·</span>
      <span className="sz-ride-distance">0 米</span>
      <b className="sz-ride-state"/>
    </div>
    {!touch&&contextTips&&<div className="sz-drive-keys sz-ride-keys">
      <span>W 前进 · S 推车 · A/D 转向 · Shift 冲刺 · 按住空格刹车</span>
      <span className="sz-ride-extra">按住 C 翘头 · V 视角 · F 下车</span>
    </div>}
  </div>
}
