import React,{useEffect,useState,useSyncExternalStore} from 'react'
import {postcards} from '../../postcard/runtime.js'
import {cardStage,readScene} from './runtime.js'
import {sites} from './sites.js'
import {Thumbnail} from './PaperView.jsx'

export const usePaper=()=>useSyncExternalStore(cardStage.subscribe,cardStage.getState,cardStage.getState)

export function useScene(stage,getPeers){
  const [scene,update]=useState(()=>readScene(stage,getPeers))
  useEffect(()=>{
    const refresh=()=>{
      if(document.hidden)return
      const next=readScene(stage,getPeers)
      update(prev=>prev.blocked===next.blocked&&prev.peer===next.peer&&prev.panel===next.panel&&
        prev.occupied===next.occupied&&prev.spot?.name===next.spot?.name&&prev.spot?.label===next.spot?.label&&
        prev.spot?.glyph===next.spot?.glyph&&prev.spot?.ready===next.spot?.ready&&
        prev.spot?.fallback===next.spot?.fallback?prev:next)
    }
    refresh()
    const id=setInterval(refresh,getPeers?280:350)
    return ()=>clearInterval(id)
  },[stage,getPeers])
  return scene.spot?.name===sites[stage]?.name?scene:readScene(stage,getPeers)
}

function StreetHint({draft,onOpen}){
  const [mini,fold]=useState(false)
  const {blocked,panel,occupied,spot}=useScene(draft.stage)
  if(blocked||panel||occupied||!spot)return null
  const label=spot.ready&&!spot.fallback?spot.name+' · '+(draft.stage==='collect'?'开箱':'继续'):spot.name+' · '+spot.label
  return <div className="cardstage-hint" data-hud-control="cardstage" data-mini={mini}>
    <button type="button" className="lens" data-cs-action="open" onClick={onOpen} aria-label={'打开纸剧场 · '+label}>
      {!mini&&draft.stage==='finish'?<Thumbnail take={draft}/>:<b aria-hidden="true">✦</b>}
      {!mini&&<span>{label}</span>}<b aria-hidden="true">{spot.glyph}</b>
    </button>
    <button type="button" className="lens" aria-expanded={!mini} aria-label={mini?'展开纸剧场提示':'收起纸剧场提示'}
      onClick={()=>fold(!mini)}>{mini?'+':'−'}</button>
    {!mini&&<button type="button" className="lens" aria-label="暂存纸剧场草稿" onClick={cardStage.pause}>×</button>}
  </div>
}

export function CardStageHint({onOpen}){
  const {active,draft}=usePaper()
  const photo=useSyncExternalStore(postcards.subscribe,postcards.getState,postcards.getState)
  if(!active||!draft||photo.active||!onOpen)return null
  return <StreetHint key={draft.attempt} draft={draft} onOpen={onOpen}/>
}
