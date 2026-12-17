import {useLayoutEffect,useRef,useState} from 'react'
import {getTouchSettings,subscribeTouchSettings} from '../touch/preferences.js'
import {mountGuide} from './runtime.js'
import './guide.css'

const icons={
  car:'M3 11L6 5H18L21 11V19H18V17H6V19H3ZM3 11H21M6 14H8M16 14H18',
  place:'M12 22Q4 14 4 9A8 8 0 0 1 20 9Q20 14 12 22ZM15 9A3 3 0 1 1 9 9A3 3 0 1 1 15 9',
  seat:'M4 5H20V12H4ZM2 16H22M6 12V20M18 12V20',
  person:'M16 7A4 4 0 1 1 8 7A4 4 0 1 1 16 7M4 21V19Q4 14 12 14T20 19V21'
}

export default function Guide() {
  const root=useRef(null)
  const [tip,setTip]=useState(null)
  useLayoutEffect(()=>mountGuide(root.current,setTip,{getTouchSettings,subscribeTouchSettings}),[])
  return <div className="sz-guide" ref={root}>
    {tip && <div className="sz-guide-tip" data-id={tip.id} role="status" aria-atomic="true">
      {tip.text.match(/[^，。]*[，。]|[^，。]+/g)?.map((part,i)=><span key={i}>{part}</span>)}
    </div>}
    {Object.entries(icons).map(([kind,path])=>
      <div className="sz-guide-marker" data-kind={kind} key={kind} hidden aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d={path}/></svg>
        <svg viewBox="0 0 24 24"><path d="M4 12L12 4L20 12M12 4V21"/></svg>
        <span/>
      </div>)}
  </div>
}
