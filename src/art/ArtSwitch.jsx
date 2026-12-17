import {useState} from 'react'
import {ART,ART_LIST,TIMES,artName,artTime} from './preset.js'
import {artClock} from './ArtDirector.jsx'
import {set} from '../sz3/store.js'
import './skins.css'

// demo 专用。画风切换要换整套材质和着色器，仍整页重载；
// 时段切换不刷新：改目标时刻，昼夜混合在下一帧接上。
const href=(patch)=>{
  const p=new URLSearchParams(location.search)
  for(const [k,v] of Object.entries(patch)){if(v)p.set(k,v);else p.delete(k)}
  return '?'+p.toString()
}
export default function ArtSwitch(){
  const [time,setTime]=useState(artTime.id)
  const pick=t=>{
    ART.minute=t.minute
    artClock.ff=null
    if(t.minute!=null)set({minute:t.minute})
    history.replaceState(history.state,'',href({t:t.id}))
    setTime(t.id)
  }
  return <div className="art-dock">
    <nav className="art-switch" aria-label="美术方案">
      {ART_LIST.map(a=><a key={a.id} href={href({art:a.id,t:a.id==='bc'?time:''})} aria-current={(artName||'')===a.id}><b className="art-full">{a.label}</b><b className="art-short">{a.short}</b><small>{a.sub}</small></a>)}
    </nav>
    {artName==='bc'&&<nav className="art-switch art-times" aria-label="时段">
      {TIMES.map(t=><button type="button" key={t.id} aria-pressed={time===t.id} onClick={()=>pick(t)}>{t.label}</button>)}
    </nav>}
  </div>
}
