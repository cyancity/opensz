import React,{useEffect,useState,useSyncExternalStore} from 'react'
import {postcards} from '../../postcard/runtime.js'
import {soundWalk} from '../soundwalk/runtime.js'
import {flower,readScene} from './runtime.js'

const useSnapshot=book=>useSyncExternalStore(book.subscribe,book.getState,book.getState)
export const useFlower=()=>useSnapshot(flower)

export function useScene(stage,getPeers){
  const [place,refresh]=useState(()=>readScene(stage,getPeers))
  useEffect(()=>{
    if(!stage)return
    const update=()=>{
      if(document.hidden)return
      const next=readScene(stage,getPeers)
      refresh(prev=>prev.stage===next.stage&&prev.panel===next.panel&&prev.blocked===next.blocked&&
        prev.peer===next.peer&&prev.spot?.label===next.spot?.label&&prev.spot?.glyph===next.spot?.glyph?prev:next)
    }
    update()
    const timer=setInterval(update,getPeers?280:350)
    return ()=>clearInterval(timer)
  },[stage,getPeers])
  return place.stage===stage?place:readScene(stage,getPeers)
}

function StreetHint({onOpen,stage}){
  const [mini,fold]=useState(false)
  const {spot,panel,blocked}=useScene(stage)
  if(blocked||panel||!spot)return null
  const label=spot.name+' · '+(spot.ready?'继续试包':spot.label)
  return <div className="flower-hint" data-hud-control="flower" data-mini={mini}>
    <button type="button" className="lens" data-fl-action="open" onClick={onOpen} aria-label={'打开试包 · '+label}>
      <span aria-hidden="true">✿</span>{!mini&&<span>{label}</span>}<b>{spot.glyph}</b>
    </button>
    <button type="button" className="lens" aria-label={mini?'展开试包提示':'收起试包提示'}
      aria-expanded={!mini} onClick={()=>fold(!mini)}>{mini?'+':'−'}</button>
    {!mini&&<button type="button" className="lens" aria-label="暂停试包，保留草稿" onClick={flower.pause}>×</button>}
  </div>
}

export function FlowerHint({onOpen}){
  const {active,draft}=useFlower()
  const photo=useSnapshot(postcards)
  const audio=useSnapshot(soundWalk)
  if(!active||!draft||photo.active||audio.active||!onOpen)return null
  return <StreetHint key={draft.stage} stage={draft.stage} onOpen={onOpen}/>
}
