import {useEffect,useRef,useState} from 'react'
import {askOnce,subjects} from './topic.js'
import {npcSpeech} from '../speech.js'

// A generation lives only as long as this topic card. It never enters
// the acquaintance book, stored memories, or the community archive.
export default function Topic({person,offline,done,voice}){
  const [selected,pick]=useState(null)
  const [phase,setPhase]=useState('choose')
  const [answer,show]=useState('')
  const pending=useRef(null)
  const box=useRef(null)
  useEffect(()=>()=>{
    pending.current?.abort()
    npcSpeech.stop()
  },[])
  useEffect(()=>{
    box.current.querySelector('button:enabled')?.focus({preventScroll:true})
  },[phase])
  async function ask(){
    if(pending.current||phase!=='confirm')return
    const flight=new AbortController()
    pending.current=flight
    setPhase('sending')
    const speak=npcSpeech.begin(person,undefined,voice)
    const text=await askOnce({role:person.role,intent:selected[0],consent:true,signal:flight.signal})
    if(flight.signal.aborted)return
    pending.current=null
    setPhase(text?'reply':'offline')
    show(text||offline)
    if(text)speak(text)
    else npcSpeech.stop()
  }
  return <div ref={box} className="nearby-topic">
    <p id="nearby-line" role="status">
      {phase==='choose'&&'想多聊聊什么？'}
      {phase==='sending'&&'正在等街坊回复…'}
      {phase==='confirm'&&<>同意将职业「{person.role}」和话题「{selected[1]}」发给本站和配置的 AI 服务？不发送原话、联系人或存档。地标话题可能复用公共回复。</>}
      {phase==='offline'&&<small>暂时连不上，保留本地回答。</small>}
      {phase==='reply'&&<small>AI 回复，地点以游戏地图为准。</small>}
      {answer}
    </p>
    {phase==='choose'&&<div className="nearby-choices">{subjects.map(([id,text])=>
      <button key={id} data-nearby={id} type="button" onClick={()=>{pick([id,text]);setPhase('confirm')}}>{text}</button>)}</div>}
    <div className="nearby-confirm">
      <button type="button" data-nearby="back" onClick={done}>
        {phase==='sending'?'取消等待':phase==='confirm'?'不同意，返回':'返回交谈'}
      </button>
      {phase==='confirm'&&<button type="button" data-nearby="ask" onClick={ask}>仅发送这一次</button>}
      {phase==='reply'&&<button type="button" data-nearby="again" onClick={()=>{show('');setPhase('choose')}}>换个话题</button>}
    </div>
  </div>
}
