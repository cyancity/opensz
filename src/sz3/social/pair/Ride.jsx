import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {circle} from '../runtime.js'
import {names} from '../presence.js'
import {HoldToTalk} from '../Talk.jsx'
import {isBuffering,watchStream} from './street.js'
import './ride.css'

function reachable(container,action){
  const button=container?.querySelector('[data-ride="'+action+'"]')
  if(!button||button.disabled||document.hidden||!button.getClientRects().length)return false
  const r=button.getBoundingClientRect()
  return button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
}

function Car(){
  return <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none"
    strokeWidth="1.8" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <path d="m4 11 2-5c.2-.6.8-1 1.5-1h9c.7 0 1.3.4 1.5 1l2 5M4 11h16l1 2v5H3v-5zM2 10l2 1m16 0 2-1M5 18v2m14-2v2M6 14.5h2m8 0h2"/>
  </svg>
}

function Clock({until}){
  const [seconds,show]=useState(()=>Math.ceil((until-Date.now())/1000))
  useEffect(()=>{
    const timer=setInterval(()=>show(Math.ceil((until-Date.now())/1000)),200)
    return ()=>clearInterval(timer)
  },[until])
  return <small>{Math.max(0,seconds)} 秒</small>
}

export default function Ride({m}){
  const root=useRef(null), status=useRef(null)
  const card=m.pair
  const phase=card?.phase
  const stalled=useSyncExternalStore(watchStream,isBuffering,isBuffering)
  const [offer,show]=useState(false)
  const boarding=phase==='offered',onboard=phase==='riding'
  const shared=onboard||phase==='driving'
  const name=names[m.people.find(p=>p.id===m.partner)?.name]||'朋友'
  const ui=circle.pair
  const song=shared&&m.duet&&m.duet.mode!=='incoming'
  function endSong(){
    // Move keyboard focus to a non-action before the button unmounts.
    status.current?.focus({preventScroll:true})
    circle.listen.stop()
  }
  useLayoutEffect(()=>{
    if(card){show(false);return}
    const timer=setInterval(()=>show(ui.canInvite()),200)
    return ()=>clearInterval(timer)
  },[card,ui])
  useLayoutEffect(()=>{
    // These are optional prompts. Do not capture somebody's text or replace
    // ordinary interaction keys. A guest always has an immediate way back.
    if(!card&&!offer)return
    function press(e){
      if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing||e.keyCode===229||
          (e.defaultPrevented&&!(onboard&&e.code==='KeyF'))||
          e.target?.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName))return
      const end=card&&(e.code==='Escape'||onboard&&e.code==='KeyF')
      const start=e.code==='KeyI'&&(boarding||!card&&offer)
      if(!end&&!start)return
      if(!reachable(root.current,end?'stop':boarding?'accept':'ask'))return
      e.preventDefault()
      e.stopImmediatePropagation()
      if(!e.repeat){
        if(end)ui.stop(card)
        else if(boarding)ui.accept(card)
        else ui.ask()
      }
    }
    window.addEventListener('keydown',press,true)
    return ()=>window.removeEventListener('keydown',press,true)
  },[card,ui,boarding,offer,onboard])
  if(!card&&!offer)return null
  const phaseText=boarding?name+' 邀你一起兜风':phase==='asking'?'等'+name+'上车':
    phase==='driving'?name+' 在副驾':onboard?(stalled?'等候画面恢复':name+' 开车'):'正在上车'
  const stop=phase==='driving'?'结束同游':onboard?'下车':boarding?'婉拒':'取消'
  return <aside ref={root} className={'meet-trip'+(onboard?' meet-passenger':'')} data-hud-control="session"
    data-voyage={phase||'available'} aria-label="同车看景" onContextMenu={e=>e.preventDefault()}>
    <div className="meet-trip-glass">
      {!card?<button type="button" className="trip-primary" data-ride="ask"
        aria-keyshortcuts="I" onClick={()=>ui.ask()}><Car/><span>邀坐副驾<small>同意后共享镜头，可随时结束</small></span><kbd>I</kbd></button>:<>
        <div className="trip-line" ref={status} tabIndex={-1}>
          <Car/><strong role="status">{phaseText}</strong>
          {card.until&&<Clock until={card.until}/>}
        </div>
        {boarding&&<p>跟随司机视角看风景，随时下车回到这里。</p>}
        <div className="trip-cmd">
          {song&&<button type="button" className="trip-track" data-ride="end-song"
            aria-label="结束同听，继续同车" title="结束同听，继续同车" onClick={endSong}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 17V5l11-2v10M17 16l5 5m0-5-5 5"/><ellipse cx="5.5" cy="17.5" rx="3.5" ry="2.5"/>
            </svg><span>结束同听</span>
          </button>}
          {shared&&<HoldToTalk voice={m.voice} compact/>}
          <button type="button" data-ride="stop" aria-keyshortcuts={onboard?'F Escape':'Escape'}
            onClick={()=>ui.stop(card)}>{stop}{onboard&&<kbd>F</kbd>}</button>
          {boarding&&<button className="trip-primary" type="button" aria-keyshortcuts="I"
            data-ride="accept" onClick={()=>ui.accept(card)}>上车<kbd>I</kbd></button>}
        </div>
        {shared&&(m.voice.active||m.voice.pending||m.voice.micError)&&<span role="status" className="trip-speaking">
          {m.voice.active?'正在说话':m.voice.pending?'正在请求麦克风权限':'麦克风未开启，检查权限后按住重试'}
        </span>}
      </>}
    </div>
  </aside>
}
