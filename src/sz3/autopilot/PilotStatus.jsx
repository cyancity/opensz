import {useSyncExternalStore} from 'react'
import {pilot} from './runtime.js'
import './pilot.css'

export default function PilotStatus({touch}){
  const action=useSyncExternalStore(pilot.listen,pilot.snapshot)
  if(!action)return null
  const {turn,remaining,status,cue}=action
  const mode=pilot.getMode()
  const distance=remaining<1000?remaining+' m':(remaining/1000).toFixed(1)+' km'
  return <div className="sz-pilot social-surface" data-hud-control="" data-state={status}>
    <span className="sz-pilot-state" aria-live="polite" aria-atomic="true">
      自动驾驶中{cue&&<small>{cue}</small>}
    </span>
    {!!turn&&<b aria-label={turn<0?'左转':'右转'}>{turn<0?'←':'→'}</b>}
    <span className="sz-pilot-distance">{distance}</span>
    <span className="sz-pilot-mode" role="group" aria-label="驾驶风格">
      <button type="button" aria-pressed={mode==='active'} onClick={()=>pilot.setMode('active')}>积极</button>
      <button type="button" aria-pressed={mode==='comfort'} onClick={()=>pilot.setMode('comfort')}>舒适</button>
    </span>
    <button type="button" onClick={pilot.takeover} aria-label="接管"
      title={touch?'手动接管':'WASD 或拨片可接管'}>接管</button>
  </div>
}
