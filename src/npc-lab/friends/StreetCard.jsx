import React,{useLayoutEffect,useRef,useState} from 'react'
import {npcSpeech} from '../speech.js'
import {supports,available} from './topic.js'
import Topic from './Topic.jsx'
import {actions,bindStreetKeys} from './keys.js'
import FriendScene from './scene/FriendScene.jsx'
import {playing,prefersReducedMotion,sceneGate,settleScene} from './scene/scene.js'
import {primeChime} from './scene/chime.js'

// Decorative in-game pass. There is no QR payload, camera or scanner.
function GamePass({name}){
  return <div className="nearby-pass">
    <svg viewBox="0 0 56 56" width="56" height="56" fill="none" aria-hidden="true">
      <rect width="56" height="56" rx="11" fill="#d8fff4"/>
      <path stroke="#164d46" strokeWidth="3" d="M9 19V9h10m18 0h10v10M9 37v10h10m18 0h10V37"/>
      <path fill="#164d46" d="M13 13h5v5h-5zm25 0h5v5h-5zM13 38h5v5h-5zm25 0h5v5h-5z"/>
      <text x="28" y="36" textAnchor="middle" fontSize="22" fontWeight="700" fill="#164d46">{name[0]}</text>
      <path className="nearby-scanline" stroke="#12ae91" strokeWidth="2" d="M5 28h46"/>
    </svg>
    <span><strong>交换游戏名片</strong>模拟扫码，不开启相机。<br/>只保存在当前角色的本机通讯录。</span>
  </div>
}

export default function StreetCard({card,person,onAction,touchSession}){
  const ref=useRef(null)
  const [topic,select]=useState(null)
  const [scene,play]=useState(null)
  const sceneRef=useRef(null)
  sceneRef.current=scene
  const editing=available&&topic===card
  const stage=editing?'topic':card.stage||'talk'
  const cutscene=playing(scene)
  function handle(action){
    // 过场期间卡片上的动作一律不转交；「模拟扫码」按下即开场，保存照旧立即发起一次。
    const gate=sceneGate(sceneRef.current,action,card,performance.now(),prefersReducedMotion())
    if(!gate.forward)return
    if(gate.scene!==sceneRef.current){
      primeChime()
      sceneRef.current=gate.scene
      play(gate.scene)
    }
    if(editing&&action==='back')select(null)
    else if(action==='topic'){npcSpeech.stop();select(card)}
    else {if(topic)select(null);onAction(action)}
  }
  useLayoutEffect(()=>{
    if(playing(sceneRef.current))play(s=>settleScene(s,card,performance.now()))
  },[card])
  useLayoutEffect(()=>{
    function say({detail}){
      if(detail?.id===person.id)npcSpeech.begin(detail,undefined,card.voice)(detail.text)
    }
    window.addEventListener('sz-citizen-line',say)
    return ()=>{
      window.removeEventListener('sz-citizen-line',say)
      npcSpeech.stop()
    }
  },[person.id,card.voice])
  useLayoutEffect(()=>{
    if(cutscene)return
    const first=ref.current.querySelector(card.reconfirm?'[data-nearby="back"]':'[data-nearby]')
    first?.focus({preventScroll:true})
  },[stage,person.id,card.reconfirm,cutscene])
  useLayoutEffect(()=>{
    // 过场自己占用键盘，结束后卡片重新接管。
    if(cutscene)return
    return bindStreetKeys(window,ref.current,stage,handle,touchSession)
  },[onAction,stage,touchSession,cutscene])

  const action=(id,label,shortcut)=> <button key={id} type="button" data-nearby={id}
    disabled={id==='scan'&&card.pending}
    className={id==='pin'?'nearby-place':undefined}
    aria-keyshortcuts={shortcut} onClick={()=>handle(id)}>
    {shortcut&&<kbd aria-hidden="true">{shortcut}</kbd>}{label}
  </button>
  return <dialog ref={ref} open className="nearby-talk" data-stage={stage} aria-label="与街坊交谈"
    data-scene={cutscene?scene.phase:undefined} aria-describedby="nearby-line" onPointerDown={touchSession}>
    {cutscene&&<FriendScene scene={scene} person={person} update={play} touchSession={touchSession}/>}
    <header>
      <strong>{person.name}</strong>
      <small>{person.role} · {editing?'话题聊天':person.friend?'游戏好友':'本地'}</small>
      <button className="nearby-close" type="button" aria-label="结束交谈" onClick={()=>onAction('close')}>×</button>
    </header>
    {editing?<Topic person={person} voice={card.voice} offline={card.text} done={()=>handle('back')}/>:<>
    <p id="nearby-line" role="status">{card.text}</p>
    {stage==='scan'&&<GamePass name={person.name}/>}
    {stage==='talk'?<>
      <div className="nearby-choices">
        {actions.map(([id,label],i)=>action(id,id==='friend'&&person.friend?'发消息':label,String(i+1)))}
      </div>
      {card.stop&&action('pin',card.pin+' · '+card.stop.label)}
      {available&&card.canAsk&&supports(person.role)&&action('topic','再聊一句 · 选 AI 话题')}
    </>:<div className="nearby-confirm">
      {stage==='scan'?action('scan',card.reconfirm?'确认新名片':'模拟扫码'):action('open','打开聊天')}
      {action('back',stage==='scan'?'先不了':'继续交谈')}
    </div>}
    {person.friend&&(stage==='talk'||stage==='saved')&&action('photo','在这里合影')}
    </>}
    <small className="nearby-keys">{stage==='saved'?'K 联系街坊 · ':''}方向键选择 · Enter 确认 · Esc {stage==='talk'?'结束':'返回'}</small>
  </dialog>
}
