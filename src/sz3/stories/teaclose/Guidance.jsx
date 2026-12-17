import React,{useEffect,useState,useSyncExternalStore} from 'react'
import {teaClose, readScene} from './runtime.js'

export const useTea = () => useSyncExternalStore(teaClose.subscribe, teaClose.getState, teaClose.getState)

export function useScene(getPeers) {
  const [snapshot, refresh] = useState(() => readScene(getPeers))
  useEffect(() => {
    function update() {
      if (document.hidden) return
      const next = readScene(getPeers)
      refresh(prev => prev.label === next.label && prev.ready === next.ready && prev.peer === next.peer &&
        prev.hidden === next.hidden && prev.glyph === next.glyph && prev.reason === next.reason ? prev : next)
    }
    update()
    document.addEventListener('visibilitychange',update)
    const timer = setInterval(update,350)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange',update)
    }
  },[getPeers])
  return snapshot
}

function Hint({onOpen}) {
  const {ready, hidden, label, glyph} = useScene()
  const [small, fold] = useState(false)
  if (hidden) return null
  const text = ready ? '到茶档了 · 继续配茶' : '卓悦茶档 · ' + label
  return <div className="tc-hint" data-hud-control="teaclose" data-tea-ready={ready}>
    <button className="lens" type="button" aria-label={'打开茶档 · '+text} data-tea-action="open" onClick={onOpen}>
      <b aria-hidden="true">◒</b>{!small&&<span>{text}</span>}<b aria-hidden="true">{glyph}</b>
    </button>
    <button className="lens" type="button" aria-label={small?'展开茶档提示':'收起茶档提示'}
      aria-expanded={!small} data-tea-action="fold" onClick={()=>fold(!small)}>{small?'+':'−'}</button>
    {!small&&<button className="lens" type="button" aria-label="暂停茶档，保留进度"
      data-tea-action="hide" onClick={teaClose.pause}>×</button>}
  </div>
}

// FieldHint already reserves the display slot for photography when a postcard
// session is active, and selects one current story through the shared shelf.
export function TeaCloseHint({onOpen}) {
  const {active, draft} = useTea()
  return active && draft && onOpen ? <Hint onOpen={onOpen}/> : null
}
