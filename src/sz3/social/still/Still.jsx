import {useLayoutEffect,useRef,useState} from 'react'
import {isPaused} from '../../screen/pause.js'
import {reliableTap} from '../../touch/reliableTap.js'
import {bindStill} from './session.js'
import './still.css'

// Bind once per enabled scene. Input and animation callbacks read only the
// last committed props, including the current HUD drawer and walk ref.
export function useStill(enabled,read){
  const latest=useRef(null),session=useRef(null)
  const [place,show]=useState(null)
  useLayoutEffect(()=>{
    latest.current=read
    session.current?.check()
  })
  useLayoutEffect(()=>{
    if(!enabled)return
    const local=bindStill(window,menu=>isPaused()?null:latest.current(menu),(_,here)=>show(here||null))
    session.current=local
    return ()=>{
      session.current=null
      local.dispose()
    }
  },[enabled])
  return {
    active:enabled&&!!place,
    seated:place?.scene==='roof'&&!!place.anchor,
    start:(menu=false)=>session.current?.start(menu),
    stop:()=>session.current?.stop()
  }
}

export function StillButton({scene,active=false,seated=false,onClick,children}){
  const title=active?'恢复界面':'静坐看风景'
  const grid=!active&&scene==='street'
  return <button type="button" ref={reliableTap} className="sz-still-button"
    data-tool={grid?'still':undefined} data-hud-control={grid?undefined:'still'}
    data-sz-still={active?scene:undefined} data-sz-still-seat={seated||undefined} onClick={onClick}
    aria-label={title} aria-keyshortcuts={active?'\\ Escape':'\\'} title={title+'（\\）'}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {active?<path d="M3 5h18v14H3zM3 10h18M9 10v9"/>:<>
        <circle cx="16.5" cy="6.5" r="2.5"/>
        <path d="m2 17 6-10 6 10m-2-3 4-3 6 6M2 20h20"/>
      </>}
    </svg>
    <span>{active?'恢复界面':children}</span>
  </button>
}
