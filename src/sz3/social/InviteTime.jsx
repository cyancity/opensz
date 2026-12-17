import {useEffect,useLayoutEffect,useState,useSyncExternalStore} from 'react'
import {drive,onDrive} from '../../drive/store.js'
import {canShowInbound} from './inbound.js'

export function Clock({expiry}){
  const [time,change]=useState(Date.now)
  useEffect(()=>{
    const tick=()=>change(Date.now())
    const timer=setInterval(tick,1000)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[expiry])
  const n=Math.max(0,Math.ceil((expiry-time)/1000))
  return <time className="meet-time" dateTime={'PT'+n+'S'}>{Math.floor(n/60)}:{String(n%60).padStart(2,'0')}</time>
}

export function ContinueLabel({hint}){
  return <>继续加入{hint.kind==='direct'?<> <Clock expiry={hint.until}/></>:' · 暂存'}</>
}

// The public terrace already has an invitation button. Update only its label
// while the draft is valid instead of adding a second floating control.
let roofHint=null
const listeners=new Set()
const subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
function show(hint){
  if(hint===roofHint)return
  roofHint=hint
  for(const fn of listeners)fn()
}
const read=()=>roofHint
const empty=()=>null
export function useRoofHint(){
  return useSyncExternalStore(subscribe,read,empty)
}

const walking=()=>drive.mode==='walk'&&!drive.bicycle
const ignore=()=>()=>{}
export function useInboundHint(state,stage,roof,hint){
  const onFoot=useSyncExternalStore(hint?onDrive:ignore,walking,walking)
  const ready=hint&&stage==='idle'&&canShowInbound(state,roof||onFoot)?hint:null
  useLayoutEffect(()=>{
    if(!roof||!ready)return
    show(ready)
    return ()=>show(null)
  },[roof,ready])
  return roof?null:ready
}
