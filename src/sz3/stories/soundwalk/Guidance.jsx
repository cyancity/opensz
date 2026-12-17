import React,{useEffect,useState,useSyncExternalStore} from 'react'
import {postcards} from '../../postcard/runtime.js'
import {soundWalk,readScene} from './runtime.js'
import {sites} from './sites.js'

export const useWalk = () => useSyncExternalStore(soundWalk.subscribe,soundWalk.getState,soundWalk.getState)

export function useScene(stage,getPeers) {
  const [place,refresh] = useState(()=>readScene(stage,getPeers))
  useEffect(()=>{
    if (!stage) return
    const check = () => {
      if (document.hidden) return
      const next = readScene(stage,getPeers)
      refresh(prev=>prev.blocked===next.blocked && prev.peer===next.peer && prev.panel===next.panel &&
        prev.spot?.name===next.spot?.name && prev.spot?.label===next.spot?.label &&
        prev.spot?.glyph===next.spot?.glyph ? prev : next)
    }
    check()
    const timer=setInterval(check, getPeers?280:350)
    return ()=>clearInterval(timer)
  },[stage,getPeers])
  // React may render the next site once before the interval is replaced.
  return place.spot?.name===sites[stage]?.name ? place : readScene(stage,getPeers)
}

function StreetHint({stage,onOpen}) {
  const [mini,fold] = useState(false)
  const {spot,blocked,panel} = useScene(stage)
  if (blocked || panel) return null
  const label = spot ? spot.name+' · '+spot.label : '声音明信片 · 继续剪辑'
  return <div className="soundwalk-hint" data-hud-control="soundwalk" data-mini={mini}>
    <button type="button" className="lens" aria-label={'打开声音明信片 · '+label}
      data-sw-action="open" onClick={onOpen}>
      <span aria-hidden="true">♫</span>
      {!mini&&<span>{label}</span>}<b>{spot?.glyph||'›'}</b>
    </button>
    <button type="button" className="lens" aria-label={mini?'展开声音提示':'收起声音提示'}
      aria-expanded={!mini} onClick={()=>fold(!mini)}>{mini?'+':'−'}</button>
    {!mini&&<button type="button" className="lens" aria-label="暂停声音散步，保留草稿" onClick={soundWalk.pause}>×</button>}
  </div>
}

export function SoundWalkHint({onOpen}) {
  const {active,draft} = useWalk()
  const photos = useSyncExternalStore(postcards.subscribe,postcards.getState,postcards.getState)
  if (!active || !draft || photos.active || !onOpen) return null
  return <StreetHint key={draft.stage} stage={draft.stage} onOpen={onOpen}/>
}
