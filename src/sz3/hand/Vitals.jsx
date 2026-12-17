import { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../CityDock.jsx'
import { LEVELS, levelOf, RANKS, yuan } from '../life/economy.js'
import { fmtTime } from '../store.js'

function Balance({money,hidden}){
  const previous=useRef(money)
  const [change,show]=useState(null)
  const figure=useRef(null)
  useLayoutEffect(()=>{
    const start=previous.current
    previous.current=money
    const diff=money-start
    if(!diff)return
    show({diff,key:performance.now()})
    const hide=setTimeout(()=>show(null),1460)
    return ()=>clearTimeout(hide)
  },[money])
  useLayoutEffect(()=>{
    const node=figure.current
    if(!node||!change||hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    let frame
    const tick=now=>{
      const rest=1-Math.max(0,Math.min(1,(now-change.key)/460))
      node.textContent=yuan(Math.round(money-change.diff*rest**3))
      if(rest>0)frame=requestAnimationFrame(tick)
    }
    tick(performance.now())
    return ()=>{cancelAnimationFrame(frame);node.textContent=yuan(money)}
  },[change,money,hidden])
  if(hidden)return null
  return <>
    <span className="hand-figure" ref={figure}>{yuan(money)}</span>
    {change&&<output key={change.key} className="hand-delta" data-credit={change.diff>0}>
      {change.diff>0?'+':'−'}{yuan(Math.abs(change.diff))}</output>}
  </>
}

// 角色状态条
function Bar({ label, value, color }) {
  const low = value < 25
  return (
    <div className="szhud-bar-row">
      <span className="szhud-bar-label">{label}</span>
      <div className="szhud-bar-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
        <div
          className={'szhud-bar-fill' + (low ? ' szhud-bar-low' : '')}
          style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: low ? '#ff4b3e' : color }}
        />
      </div>
    </div>
  )
}

export default function Vitals({state,menu,hidden,children}){
  const {money,satiety,stamina,mood,day,minute}=state
  const profile=menu.drawer==='vitals'
  const level=levelOf(state.xp)
  return <aside className="city-vitals" hidden={hidden} data-quiet={menu.quiet}>
      <button type="button" ref={menu.touch} data-hud-control="vitals" className="lens city-balance"
        aria-controls={profile?'city-status-panel':undefined} aria-describedby="city-vitals-summary" aria-label={profile?'收起状态':'展开状态'} aria-expanded={profile}
        onClick={()=>menu.toggle('vitals')}>
        <span className="city-health" data-low={state.hp<=25}><Icon name="heart" size={16}/>{Math.round(state.hp)}</span>
        <Balance money={money} hidden={hidden}/><Icon name="down" size={16}/>
      </button>
      <span className="city-sr" id="city-vitals-summary">生命 {Math.round(state.hp)}，余额 {yuan(money)}</span>
      {children}
      {profile&&<div id="city-status-panel" data-hud-control="vitals" className="szhud-status szhud-card lens">
        <div>余额 {yuan(money)}</div>
        <div className="szhud-level">Lv.{level}　{RANKS[level-1]}　{state.xp}{LEVELS[level]?'/'+LEVELS[level]:''} XP</div>

        <Bar label={'生命 '+Math.round(state.hp)} value={state.hp} color="#fc7869" />
        <Bar label="饱食度" value={satiety} color="#e8a23a" />
        <Bar label="体力" value={stamina} color="#52c67a" />
        <Bar label="心情" value={mood} color="#e88ab8" />
        <div className="szhud-time">第{day}天 {fmtTime(minute)}</div>
      </div>}
      </aside>
}
