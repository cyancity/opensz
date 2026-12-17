import {useLayoutEffect,useRef,useSyncExternalStore} from 'react'
import {paddleBounds} from '../../drive/paddles.js'
import {bindPaddleNotice} from './paddleNotice.js'
import {drive} from '../../drive/store.js'
import {tap} from '../touch/input.js'
import {reliableTap} from '../touch/reliableTap.js'
import {getTouchSettings,subscribeTouchSettings,vibrateTouch} from '../touch/preferences.js'
import {touchLayout} from '../touch/layout.js'
import DriftCoach from './DriftCoach.jsx'
import './paddles.css'

function Controls({v,touch}){
  const ref=useRef(null)
  const settings=useSyncExternalStore(subscribeTouchSettings,getTouchSettings,getTouchSettings)
  useLayoutEffect(()=>{
    const root=ref.current
    const notice=bindPaddleNotice(root,v,touch)
    const mode=root.querySelector('[data-paddle=mode]')
    const label=mode.querySelector('span')
    let timer,assisted=false
    function draw(){
      const active=drive.vehicle===v&&!v.paused&&v.condition>0&&!drive.photoActive&&!assisted
      if(root.dataset.active!==String(active))root.dataset.active=String(active)
      notice(active)
      if(!active)return
      const name=v.manual?'M'+v.gear:'自动'
      if(label.textContent!==name||!mode.hasAttribute('aria-pressed')){
        label.textContent=name
        mode.setAttribute('aria-pressed',String(!!v.manual))
        mode.setAttribute('aria-label',v.manual?'切换自动换挡':'锁定当前挡位')

      }
    }
    function layout(){
      const w=root.clientWidth,h=root.clientHeight
      if(!w||!h)return
      const keys=touch?touchLayout(w,h,settings,true):null
      assisted=!!keys?.assist
      const pos=paddleBounds(w,h,keys,settings.mirror)
      root.style.setProperty('--paddle-y',pos.y+'px')
      root.style.setProperty('--paddle-left',pos.left+'px')
      root.style.setProperty('--paddle-right',pos.right+'px')
      draw()
    }
    function sync(){
      clearInterval(timer)
      if(document.hidden)return
      draw()
      timer=setInterval(draw,80)
    }
    const observer=new ResizeObserver(layout)
    observer.observe(root)
    layout()
    sync()
    document.addEventListener('visibilitychange',sync)
    return ()=>{
      observer.disconnect()
      clearInterval(timer)
      document.removeEventListener('visibilitychange',sync)
    }
  },[v,touch,settings])
  function button(id,text,code,shortcut,label){
    return <button type="button" ref={touch?reliableTap:undefined} data-paddle={id} data-key={code} data-hud-control=""
      aria-label={label} title={label} aria-keyshortcuts={code==='GearMode'?undefined:code}
      onKeyDown={e=>{if(e.repeat&&(e.code==='Enter'||e.code==='Space'))e.preventDefault()}}
      onClick={e=>{
        if(v!==drive.vehicle||v.paused||drive.photoActive||!v.condition)return
        if(e.detail)e.currentTarget.blur()
        tap(code)
        if(touch)vibrateTouch(12)
      }}>
      <span>{text}</span>
      {!touch&&<kbd>{shortcut}</kbd>}
    </button>
  }
  return <div ref={ref} className="sz-paddles" data-mirror={touch&&settings.mirror||undefined}
    data-touch={touch||undefined} data-electric={v.spec.electric||undefined}>
    <div className="sz-paddle-controls">
      {button('down','−','ArrowDown','↓','降挡 · 一挡时锁定 M1')}
      {button('up','+','ArrowUp','↑','升挡')}
      {button('mode','自动','GearMode','↑↓','点按切换挡位模式 · 同按 ↑↓ 恢复自动')}
    </div>
    <div className="sz-paddle-status" hidden>
      <span role="status" aria-atomic="true"/>
      <div className="sz-paddle-charge" hidden>
        <progress aria-label="弹射蓄力"/>
        <output aria-hidden="true"/>
      </div>
    </div>
  </div>
}

export default function Paddles({v,touch,restricted}){
  if(!v||restricted)return null
  return <><Controls v={v} touch={touch}/><DriftCoach v={v} touch={touch}/></>
}
