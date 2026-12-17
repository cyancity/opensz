import React,{useEffect,useLayoutEffect,useRef} from 'react'
import {Vector3} from 'three'
import {gesturePose} from '../../../sz3/avatar/gestures.js'
import {hands,pocket} from '../../../sz3/hand/state.js'
import {view} from '../../../sz3/guide/camera.js'
import {bindSceneKeys,overlaySide,sceneWake,skipScene,stepScene} from './scene.js'
import {scanChime} from './chime.js'
import './friendScene.css'

// 装饰性过场：没有真实二维码、相机或网络。名片码只是游戏里的图案。
function PassCode({name}){
  return <svg viewBox="0 0 56 56" fill="none" aria-hidden="true">
    <rect width="56" height="56" rx="9" fill="#f4fffb"/>
    <path stroke="#164d46" strokeWidth="2.6" strokeLinecap="round" d="M8 17V8h9m22 0h9v9M8 39v9h9m22 0h9v-9"/>
    <path fill="#164d46" d="M12 12h6v6h-6zm26 0h6v6h-6zM12 38h6v6h-6zm28 2h4v4h-4zm-6-2h3v3h-3z"/>
    <text x="28" y="36" textAnchor="middle" fontSize="21" fontWeight="800" fill="#164d46">{name[0]}</text>
  </svg>
}

const sparks=[0,45,90,135,180,225,270,315]
function speakerSide(camera,person){
  if(!camera||!person)return 'left'
  const head=new Vector3(person.x,person.y+person.height*.85,person.z).project(camera)
  return head.z<1?overlaySide(head.x):'left'
}
const lines={
  scan:name=>`正在扫描${name}的游戏名片`,
  stamp:()=>'已交换游戏名片，存入本机通讯录',
  friend:name=>`${name}成为你的游戏好友`,
}
const captions={scan:'模拟扫码 · 不开启相机',stamp:'名片存入本机通讯录',friend:'成为游戏好友'}

export default function FriendScene({scene,person,update,touchSession}){
  const root=useRef(null),screen=useRef(null),target=useRef(null),flight=useRef(null)
  const {phase,reduced}=scene
  const skip=()=>update(s=>skipScene(s,performance.now()))

  // 顶层渲染：卡片 dialog 有 translate 和毛玻璃，会把 fixed 子元素困在卡片里。
  // 留在 dialog 的 DOM 里，点画面跳过时不会被交谈当成「点了外面」而结束。
  useLayoutEffect(()=>{
    const el=root.current
    el.dataset.side=speakerSide(view.camera,gesturePose.streetSpeaker)
    try{el.showPopover?.()}catch{/* Already open or unsupported: stays inline. */}
    return ()=>{try{el.hidePopover?.()}catch{/* Removed with the card. */}}
  },[])

  // 声明占用：镜头推近、玩家抬手机，已按住的移动键全部松开。
  useEffect(()=>{
    gesturePose.cutscene=true
    window.dispatchEvent(new Event('sz-controls-release'))
    const raised=!hands.item&&!hands.hidden&&pocket.use('phone')
    return ()=>{
      gesturePose.cutscene=false
      if(raised&&hands.item==='phone')pocket.closePhone()
    }
  },[])

  useEffect(()=>bindSceneKeys(window,skip,touchSession),[])

  useEffect(()=>{
    const wait=sceneWake(scene,performance.now())
    if(wait===null)return
    const id=setTimeout(()=>update(s=>stepScene(s,performance.now())),wait)
    return ()=>clearTimeout(id)
  },[scene])

  useLayoutEffect(()=>{
    if(phase==='stamp'){
      scanChime()
      // 名片从手机屏幕飞向右上角的通讯录。
      const from=screen.current?.getBoundingClientRect(),to=target.current?.getBoundingClientRect()
      if(from&&to&&flight.current){
        flight.current.style.setProperty('--fx',`${to.left+to.width/2-(from.left+from.width/2)}px`)
        flight.current.style.setProperty('--fy',`${to.top+to.height/2-(from.top+from.height/2)}px`)
      }
    }else if(phase==='friend'){
      if(hands.item==='phone')pocket.closePhone()
      const speaker=gesturePose.streetSpeaker
      // 复用「打招呼」的挥手：玩家挥手，街坊回挥。
      if(speaker)window.dispatchEvent(new CustomEvent('sz-gesture',{detail:{id:'wave',person:speaker}}))
    }
  },[phase])

  const name=person.name||'街坊'
  return <div ref={root} popover="manual" className="friend-scene" data-phase={phase}
    data-reduced={reduced||undefined} onClick={skip}>
    <div className="fs-bar fs-top">
      <span className="fs-contacts" ref={target}>
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path fill="currentColor"
          d="M5 2h9a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zm4.5 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6.5 14h6a3 3 0 0 0-6 0zM17 5h1.5v2H17zm0 4h1.5v2H17z"/></svg>
        通讯录<b>+1</b>
      </span>
    </div>
    <div className="fs-stage">
      <div className="fs-phone">
        <div className="fs-screen" ref={screen}>
          <small>游戏名片</small>
          <div className="fs-code"><PassCode name={name}/><i className="fs-scanline"/><i className="fs-ok"/></div>
          <strong>{name}</strong>
          <span>{person.role}</span>
          <i className="fs-flash"/>
        </div>
      </div>
      {phase==='stamp'&&!reduced&&<div className="fs-flight" ref={flight}><div className="fs-card">
        <b>{name[0]}</b><span><strong>{name}</strong>{person.role}</span>
      </div></div>}
      {phase!=='scan'&&<div className="fs-seal" aria-hidden="true"><span>已交换</span><span>游戏名片</span></div>}
      {phase==='friend'&&<div className="fs-friend">
        <div className="fs-badge">
          <b>{name[0]}</b>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ff7a8a" stroke="#fff" strokeWidth="2"
            d="M12 20.5s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7.5 2.4c0 5.5-7.5 10.1-7.5 10.1z"/></svg>
          {!reduced&&sparks.map(a=><i key={a} style={{'--a':a+'deg'}}/>)}
        </div>
        <p><em>{name}</em> 成为你的游戏好友</p>
        <small>已存入本机通讯录 · 随时在手机里联系</small>
      </div>}
    </div>
    <div className="fs-bar fs-bottom">
      <span className="fs-caption">{captions[phase]}</span>
      <span className="fs-skip"><span className="fs-skip-keys">Esc / Enter / 空格 跳过</span>
        <span className="fs-skip-touch">轻点画面跳过</span></span>
    </div>
    <p className="fs-status" role="status">{lines[phase]?.(name)}</p>
  </div>
}
