import {useLayoutEffect,useRef,useState} from 'react'
import {createMeeting} from './meeting.js'
import './reunion.css'

export {withReunionGesture} from './gestures.js'

export function Reunion({controls,peers,pass,right,cups,member,onGesture,livePeers,blockedSeat}) {
  const latest = useRef()
  const [meeting] = useState(()=>createMeeting(id=>latest.current.onGesture?.(id)))
  const [view,setView] = useState(null)
  const previous = useRef(null)
  const active = !!peers?.length

  function refresh(command) {
    // Recheck recent arrivals and departures at click time, between the
    // lower-frequency HUD updates. Do not consume a seat from a stale frame.
    const input = latest.current
    const next = meeting.sample(command&&input.livePeers ? {...input,peers:input.livePeers()} : input,command)
    const last = previous.current
    if (next===last || (last && next && Object.keys(next).every(key=>next[key]===last[key]))) return !!next
    previous.current = next
    setView(next)
    return !!next
  }
  useLayoutEffect(()=>{
    latest.current = {controls,peers,pass,right,cups,member,onGesture,livePeers}
    refresh()
  },[controls,peers,pass,right,cups,member,onGesture,livePeers,meeting,active])
  useLayoutEffect(()=>{
    if (!blockedSeat||!active) return
    const suggest = p => p===controls.current?.walk && refresh({action:'blocked'})
    blockedSeat.current=suggest
    return ()=>{if (blockedSeat.current===suggest) blockedSeat.current=null}
  },[blockedSeat,controls,active,meeting])
  useLayoutEffect(()=>{
    if (!active) return
    const tick = setInterval(()=>refresh(),200)
    return ()=>{clearInterval(tick); meeting.reset()}
  },[active,meeting])

  // Include the existing primary action in the party controls while peers
  // are present. Both routes then address the same stand-up button.
  const visible = active && !!view
  useLayoutEffect(()=>{
    if (!visible) return
    const {setTogether} = controls.current
    setTogether?.(true)
    return ()=>setTogether?.(false)
  },[controls,visible])
  if (!visible) return null
  const standing = view.action!=='stand'
  return <div className="rg-reunion-panel rg-glass">
    <div className="rg-reunion-line">
      <strong>{view.count} 人</strong>
      <span title={view.hint}>{view.hint}</span>
    </div>
    <div className="rg-reunion-actions">
      {standing && <>
        <button type="button" onClick={()=>refresh({action:view.friendAction})}>{view.friendLabel}</button>
        <button type="button" onClick={()=>refresh({action:view.action,seat:view.seat,free:view.free})}>{view.seatLabel}</button>
        <button type="button" onClick={()=>refresh({action:'wave'})}>打招呼</button>
      </>}
      <button type="button" onClick={()=>refresh({action:view.toastAction})}>{view.toastLabel}</button>
    </div>
  </div>
}

export default Reunion
