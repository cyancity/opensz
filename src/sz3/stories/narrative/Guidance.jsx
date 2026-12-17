import React,{useEffect,useState,useSyncExternalStore} from 'react'
import {afterPlayTime,isPaused,onPauseChange} from '../../screen/pause.js'
import {wantsTouch} from '../../touch/input.js'
import {postcards} from '../../postcard/runtime.js'
import {narrative,scene} from './runtime.js'
import {stops} from './route.js'

const useSnapshot=book=>useSyncExternalStore(book.subscribe,book.getState,book.getState)
export const useBook=()=>useSnapshot(narrative)

// Mounted per stop. Do the geometric work only close to the landmark,
// and always ask the store to read the live scene again on release.
export function useScene(i,getPeers){
  const [place,setPlace]=useState(()=>scene(i,getPeers))
  useEffect(()=>{
    let timer
    function poll(){
      if(!isPaused()){
        const next=scene(i,getPeers)
        setPlace(prev=>Object.keys(next).every(k=>prev[k]===next[k])?prev:next)
        timer=setTimeout(poll,next.here&&!next.panel?240:520)
      }
    }
    timer=setTimeout(poll,300)
    const off=onPauseChange(paused=>{
      clearTimeout(timer)
      if(!paused)poll()
    })
    return ()=>{clearTimeout(timer);off()}
  },[i,getPeers])
  return place
}

function Street({draft,onOpen,recorded,onShot}){
  const i=draft.marks.length,stop=stops[i]
  const {here,reason,panel,label,glyph,ok}=useScene(i)
  const [mini,fold]=useState(false)
  const [miss,setMiss]=useState('')
  const show=!panel&&!reason
  function shoot(){
    if(narrative.shoot(draft))onShot(stop.subject)
    else setMiss(scene(i).label)
  }
  useEffect(()=>{
    if(!show||mini)return
    function key(e){
      if(e.repeat||e.isComposing||e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||e.shiftKey||
        e.target?.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName))return
      if(e.code!=='BracketLeft'&&e.code!=='BracketRight')return
      const now=scene(i)
      if(now.panel||now.reason||narrative.getState().draft!==draft||!narrative.getState().active)return
      if(e.code==='BracketLeft')onOpen()
      else if(now.here)shoot()
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[show,mini,draft,onOpen])
  useEffect(()=>{
    if(miss)return afterPlayTime(()=>setMiss(''),900)
  },[miss])
  if(!show)return null
  const title=recorded?recorded+' ✓ · '+(stop?'下一处 '+stop.name:'整理路书'):
    stop?(here?stop.subject:stop.name)+' · '+(miss||label):'三处已记 · 整理路书'
  const touch=wantsTouch()
  return <div className="nr-hint" data-hud-control="narrative">
    <button type="button" className="lens" onClick={onOpen} aria-label={'打开路书 · '+title}
      aria-keyshortcuts="[">
      <b>{glyph}</b>{!mini&&<span>{title}</span>}
    </button>
    {!mini&&here&&<button type="button" className="lens" data-ready={ok} aria-keyshortcuts="]"
      aria-label={'拍下'+stop.subject} onClick={shoot}>拍照{!touch&&' ]'}</button>}
    <button type="button" className="lens" aria-expanded={!mini} aria-label={mini?'展开路书提示':'收起路书提示'}
      onClick={()=>fold(!mini)}>{mini?'+':'−'}</button>
  </div>
}

export function NarrativeHint({onOpen}){
  const {draft,active}=useBook()
  const photo=useSnapshot(postcards)
  const [recorded,onShot]=useState('')
  useEffect(()=>{
    if(recorded)return afterPlayTime(()=>onShot(''),4000)
  },[recorded])
  if(!active||!draft||!onOpen||photo.active)return null
  return <Street key={draft.marks} {...{draft,onOpen,recorded,onShot}}/>
}
