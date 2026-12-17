import {lazy,Suspense,useEffect,useMemo,useState,useSyncExternalStore} from 'react'
import {pendingInvite,readLink} from './link.js'
import {canShowInbound,createInbox,inboundHint} from './inbound.js'
import {set,getState,toast} from '../store.js'
import {drive} from '../../drive/store.js'

const Room=lazy(()=>import('./Room.jsx'))
const Frames=lazy(()=>import('./Frames.jsx'))
const input=el=>el?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName)
let bootInvite=pendingInvite(readLink(window),Date.now())
let activated=false,connected=false,sessionBusy=false
const event='sz-meet-state'
function open(){
  if(!activated)activated=true
  if(document.pointerLockElement)document.exitPointerLock?.()
  window.dispatchEvent(new Event('sz-controls-release'))
  set({panel:'together'})
  window.dispatchEvent(new Event(event))
}
export function openTogether(){
  const p=getState().panel
  if(!p||p==='phone')open()
}
export function activeTogether(value,busy=value){
  sessionBusy=busy
  if(connected===value)return
  connected=value
  window.dispatchEvent(new Event(event))
}
export function useTogether(checkLive=true){
  const read=()=>checkLive?connected:activated
  const [is,setIs]=useState(read)
  useEffect(()=>{
    const sync=()=>setIs(read())
    window.addEventListener(event,sync)
    sync()
    return ()=>window.removeEventListener(event,sync)
  },[checkLive])
  return is
}

function useInvitation(){
  const [box]=useState(()=>createInbox(bootInvite))
  const draft=useSyncExternalStore(box.subscribe,box.read,box.read)
  const code=draft?.code,until=draft?.until
  const hint=useMemo(()=>inboundHint(draft),[draft])
  const checking=!!code?.startsWith('SZ1_')&&!draft.checked
  useEffect(()=>{
    if(!checking||!globalThis.DecompressionStream)return
    // Decode locally for the sender's expiry. Never create a peer before consent.
    box.check(draft,async value=>(await import('./iceCode.js')).decodeInvite(value))
  },[checking,draft,box])
  useEffect(()=>{
    if(!until)return
    let timer
    function expire(){
      clearTimeout(timer)
      const now=Date.now()
      box.expire(now)
      if(until>now)timer=setTimeout(expire,until-now)
    }
    expire()
    document.addEventListener('visibilitychange',expire)
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',expire)}
  },[until,box])
  useEffect(()=>{
    function offer(value,initial){
      if(!value)return
      if(sessionBusy){toast('已有同行或邀请，请先结束当前连线。');return}
      if(!box.receive(value))return
      const s=getState()
      if(initial&&canShowInbound(s,drive.mode==='walk'&&!drive.bicycle))open()
    }
    function consumeLink(){offer(readLink(window))}
    function clear(){box.cancel()}
    window.addEventListener('hashchange',consumeLink)
    window.addEventListener('pagehide',clear)
    offer(bootInvite?.code||readLink(window),true)
    bootInvite=null
    return ()=>{window.removeEventListener('hashchange',consumeLink);window.removeEventListener('pagehide',clear)}
  },[box])
  return {incoming:code||'',until,problem:draft?.problem,checking,hint,
    remember:box.edit,finishEditing:box.finishEditing,consume:box.cancel,valid:()=>box.valid(draft)}
}

export function SocialHost({roof,switchTo}){
  const enabled=useTogether(false)
  const invitation=useInvitation()
  useEffect(()=>{
    function key(e){
      if(e.repeat||e.defaultPrevented||input(e.target)||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
      const hot=e.shiftKey&&e.code==='KeyK'
      if(!hot&&!(connected&&e.code==='Enter'&&!e.shiftKey&&!e.target?.closest?.('a,button,summary')))return
      if(getState().panel||document.querySelector('dialog[open],.szd,.city-drawer,.szscript-overlay,[aria-modal=true]'))return
      e.stopImmediatePropagation()
      e.preventDefault()
      open()
    }
    window.addEventListener('keydown',key,true)
    return ()=>window.removeEventListener('keydown',key,true)
  },[])
  return enabled||invitation.hint?<Suspense fallback={null}>
    <Room open={openTogether} status={activeTogether} roof={roof} switchTo={switchTo} invitation={invitation}/>
  </Suspense>:null
}
export function FriendsScene(props){
  return useTogether()?<Suspense fallback={null}><Frames {...props}/></Suspense>:null
}
