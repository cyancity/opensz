import React,{useLayoutEffect,useRef,useSyncExternalStore} from 'react'
import {where} from './places.js'
import './portrait.css'

function usePortrait(session){
  return useSyncExternalStore(session.subscribe,session.read,session.read)
}
export function PairFrame({session}){
  const {stage,line,ready}=usePortrait(session)
  useLayoutEffect(()=>{session.backToLens()},[session])
  if(stage!=='framing')return null
  return <div className="npc-pair-frame" data-ready={ready} role="status">{line}</div>
}

export function PairResult({session,image}){
  const box=useRef(null)
  const {stage,line}=usePortrait(session)
  useLayoutEffect(()=>{
    if(stage!=='decoding')return
    const picture=box.current?.previousElementSibling
    if(!picture?.matches('img.phone-shot')||picture.complete){session.verify(image,picture);return}
    const done=()=>session.verify(image,picture)
    picture.addEventListener('load',done)
    picture.addEventListener('error',done)
    return ()=>{
      picture.removeEventListener('load',done)
      picture.removeEventListener('error',done)
    }
  },[stage,image,session])
  if(stage==='ended'||stage==='framing')return null
  return <section ref={box} className="npc-pair-result" data-stage={stage} aria-label="街坊合影">
    {stage==='preview'?<>
      <p>下次见面，要我记得我们在{where(session.place)}合影吗？</p>
      <small>只在本机记住最近一次的地点，照片由你自行下载。</small>
      {line&&<small role="alert">{line}</small>}
      <div>
        <button type="button" data-portrait="remember" onClick={()=>session.save(image)}>记住地点</button>
        <button type="button" data-portrait="skip" onClick={session.skip}>这次不记</button>
      </div>
    </>:<>
      <p role="status">{line}</p>
      {stage==='missed'&&<small>这张按普通照片处理，未记录合影地点。</small>}
    </>}
  </section>
}
