import React,{useCallback,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {createPortal} from 'react-dom'
import {getState,set,useSz} from '../../sz3/store.js'
import {useTogether} from '../../sz3/social/Bridge.jsx'
import {permit} from './permit.js'
import {closeCamera,openCamera,panelId} from './session.js'
import {trackPermits,refreshPeers} from './watch.js'
import Viewfinder from './Viewfinder.jsx'
import './memento.css'

export {MementoFrame} from './Frame.jsx'
export function MementoButton({controls}){
  const connected=useTogether()
  const {panel}=useSz()
  const p=useSyncExternalStore(permit.subscribe,permit.getState,permit.getState)
  const current=useRef(null)
  const [camera,mount]=useState(null)
  const incoming=p.phase==='incoming'
  useEffect(()=>{
    if(!connected){permit.reset();return}
    let off,alive=true
    import('../../sz3/social/runtime.js').then(({circle})=>{
      if(alive)off=trackPermits(circle,controls)
    }).catch(()=>{if(alive)permit.reset()})
    return ()=>{alive=false;off?.()}
  },[connected,controls])
  const release=useCallback(()=>{
    if(!current.current)return
    closeCamera(current.current)
    current.current=null
    controls.current.walk.keys.clear()
    if(getState().panel===panelId)set({panel:null})
  },[controls])
  const close=useCallback(()=>{release();mount(null)},[release])
  useLayoutEffect(()=>release,[release])
  useLayoutEffect(()=>{
    if(camera&&panel!==panelId)close()
  },[camera,panel,close])
  function open(){
    if(getState().panel||current.current||document.hidden||document.querySelector('dialog[open],.sz-entry:not([hidden])'))return
    if(document.pointerLockElement)document.exitPointerLock?.()
    controls.current.walk.keys.clear()
    refreshPeers()
    current.current=openCamera()
    set({panel:panelId})
    mount(current.current)
  }
  return <>
    <button type="button" className="rg-memory rg-glass" aria-label="天台相机" title="天台相机"
      data-mc-action="open" disabled={!!panel} onClick={open}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.75"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 9a2 2 0 0 1 2-2h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/>
        <circle cx="12" cy="13" r="4"/><path d="M18.5 10h.1"/>
      </svg>
    </button>
    {incoming&&!panel&&<button type="button" className="rg-memory-ask rg-glass" onClick={open}
      data-mc-action="respond">合影邀请 · {p.seconds} 秒</button>}
    {camera&&panel===panelId&&createPortal(<Viewfinder {...{camera,p,close,controls}}/>,document.body)}
  </>
}
