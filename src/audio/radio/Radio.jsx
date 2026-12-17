import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {radio} from './index.js'
import './radio.css'

const flags={
  off:'已关闭',loading:'正在载入',waiting:'点按播放',blocked:'点按恢复播放',
  error:'无法播放，点按重试或切歌',unsupported:'当前设备无法控制音量',
  muted:'已静音，请检查总音量和音乐音量',
}
const pauses={recording:'录制时已暂停',transition:'切换场景时已暂停',pause:'已暂停',page:'已暂停'}
const retry=['waiting','blocked','error','unsupported']
function statusText(s){
  if(s.status==='paused')return pauses[s.reason]||'已暂停'
  if(s.status==='playing')return s.ducked?'已降低音量':'正在播放'
  return flags[s.status]||''
}
function Icon({name}){
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {name==='radio'?<>
      <path d="M4 7 19 2M5 7h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM6 11h12M6 15h2m-2 2.5h2"/>
      <circle cx="15.5" cy="16" r="2.4"/>
    </>:name==='stop'?<path d="M8 5v14m8-14v14" strokeWidth="4"/>:
      name==='play'?<path d="m7 4 13 8-13 8Z" fill="currentColor"/>:
      <path d="M18 5v14M5 5l10 7-10 7Z" transform={name==='previous'?'translate(24 0) scale(-1 1)':undefined}/>}
  </svg>
}

export function RadioControls({compact=false}){
  const s=useSyncExternalStore(radio.subscribe,radio.read,radio.read)
  if(!s.count)return null
  const retrying=retry.includes(s.status)
  const stop=s.enabled&&!retrying
  const action=stop?'关闭收音机':s.status==='error'?'重试播放':retrying?'恢复播放':'开启收音机'
  const title=s.song.title+(s.song.artist?' · '+s.song.artist:'')
  return <div role="group" aria-label="收音机" className="sz-radio" data-radio-controls=""
    data-compact={compact||undefined} data-status={s.status}>
    <div className="sz-radio-meta">
      <div><Icon name="radio"/><strong>收音机</strong><span>{s.index+1} / {s.count}</span></div>
      <span title={title}>{title}</span>
      <span role="status">{statusText(s)}</span>
    </div>
    <div className="sz-radio-actions">
      {s.count>1&&<button type="button" aria-label="上一首" title="上一首"
        onClick={radio.previous}><Icon name="previous"/></button>}
      <button type="button" aria-label={action} title={action} aria-pressed={stop}
        onClick={radio.toggle} className="sz-radio-main"><Icon name={stop?'stop':'play'}/></button>
      {s.count>1&&<button type="button" aria-label="下一首" title="下一首"
        onClick={radio.next}><Icon name="next"/></button>}
      {retrying&&<button type="button" aria-label="关闭收音机"
        className="sz-radio-cancel" onClick={()=>radio.setEnabled(false)}>关闭</button>}
    </div>
  </div>
}

// Optional inline hint. The parent HUD chooses the safe placement.
export function RadioHint(){
  const s=useSyncExternalStore(radio.subscribe,radio.read,radio.read)
  const last=useRef(null)
  const [show,display]=useState(false)
  useEffect(()=>{
    if(!s.enabled)last.current=null
    if(s.status!=='playing'||s.song===last.current){
      display(false)
      return
    }
    last.current=s.song
    display(true)
    const timer=setTimeout(()=>display(false),2600)
    return ()=>clearTimeout(timer)
  },[s.enabled,s.status,s.song])
  if(!show||s.status!=='playing'||!s.song)return null
  return <span className="sz-radio-hint" role="status">
    <Icon name="radio"/><span>{s.song.title}{s.song.artist&&' · '+s.song.artist}</span>
  </span>
}

export default RadioControls
