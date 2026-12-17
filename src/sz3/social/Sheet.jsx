import {useLayoutEffect,useRef,useState} from 'react'
import {getState} from '../store.js'
import {drive} from '../../drive/store.js'
import {gameLink} from '../life/profiles.js'
import {changeScene} from './sceneRoute.js'
import {circle} from './runtime.js'
import {label} from './presence.js'
import {Lobby} from './Invite.jsx'
import Company from './Company.jsx'
import {useDialogViewport} from '../../feedback/useDialogViewport.js'

export function CrewIcon(){
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 19v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M17 13a5 5 0 0 1 5 5v1M16 4a3.5 3.5 0 1 1 0 7"/>
    <circle cx="8" cy="7.5" r="3.5"/>
  </svg>
}

export function Sheet({m,roof,close,invitation}){
  const el=useRef(null)
  const [warning,warn]=useState('')
  const live=m.stage==='live'
  useLayoutEffect(()=>{
    const node=el.current
    node.showModal()
    return ()=>{node.close();circle.chat.release()}
  },[])
  useLayoutEffect(()=>{el.current.scrollTop=0},[m.stage])
  useDialogViewport(el)
  function go(){
    const s=getState()
    if(!roof&&(drive.mode!=='walk'||s.job||s.delivery||s.task?.until||s.ride)){
      warn(drive.mode!=='walk'?'请先停稳下车。':'请先完成这段行程或现场工作。')
      return
    }
    close()
    changeScene(roof?gameLink('sz'):gameLink('garage',{view:'walk'}))
  }
  const mine=m.people.find(p=>p.id===m.id)
  return <dialog ref={el} aria-label="一起逛深圳" className="meet-sheet social-surface" data-stage={m.stage}
    onKeyDown={e=>e.stopPropagation()}
    onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===el.current)close()}}>
    <div className="meet-body">
      <header>
        <i><CrewIcon/></i><div><h2>{live?m.mode==='room'?'好友房':'双人同行':'一起逛深圳'}</h2>
        <small>{mine?'我 · '+label(mine):roof?'观景天台':'福田街头'}　{live?'已连线':'朋友限定'}</small></div>
        <button autoFocus type="button" onClick={close} aria-label="收起同行面板">×</button>
      </header>
      {live&&<div className="meet-note" role="status">{m.note}</div>}
      {(m.error||warning)&&<p role="alert">{warning||m.error}</p>}
      {live?<Company {...{m,roof,go,close}}/>:<Lobby m={m} roof={roof} {...invitation}/>}
      <small className="meet-keys">{live?'Enter 打开同行':'Shift + K 打开同行'}{m.chat==='live'?' · 按住 ` 说话':''}　Esc 收起</small>
    </div>
  </dialog>
}
