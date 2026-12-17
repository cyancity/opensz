import {useEffect,useRef,useState} from 'react'
import {getState,sz,toast} from '../store.js'
import {view} from '../guide/camera.js'
import {closestStop,markPlace} from '../life/navigation.js'
import {sweepAt} from '../collision/world.js'
import {hands} from '../hand/state.js'
import {gesturePose,itemInMotion} from './gestures.js'
import {getPedestrians,keepSpeaker,nearestPedestrian} from './crowdMotion.js'
import {directions,pointedPerson,streetLine,isTap} from './streetTalk.js'
import {createEncounters,notebook,hasResidentCard} from '../../npc-lab/friends/book.js'
import StreetCard from '../../npc-lab/friends/StreetCard.jsx'
import {beginPortrait,canTalk,photoPartner,watchPortrait,welcome} from '../../npc-lab/friends/keepsake/runtime.jsx'
import {voicePose} from './ambience/voicePose.js'
import './nearbyTalk.css'

function available(){
  const s=getState()
  return !s.panel&&canTalk(s)&&!gesturePose.wheelOpen&&
    !document.querySelector('dialog[open]:not(.nearby-talk),.city-drawer,.szd-overlay:has(.szd-dialog)')
}

// The opening exchange stays local. Only accepting a game card saves the street
// encounter. A new generation in the same slot must pass keepSpeaker again.
export default function NearbyTalk(){
  const [card,setCard]=useState(null)
  const [encounters]=useState(()=>createEncounters())
  const session=useRef(null),recent=useRef(null)
  function show(data){
    setCard(data?{...data,identity:session.current.identity,voice:session.current.voice}:null)
  }
  function touchSession(){
    return session.current&&keepSpeaker(session.current.person,...sz.pos)
  }
  function dismiss(handoff=false){
    const current=session.current
    if(!current)return
    if(handoff!==true)keepSpeaker(current.person,0,0,0)
    clearInterval(current.watch)
    session.current=null
    gesturePose.streetCardOpen=false
    gesturePose.streetSpeaker=null
    window.dispatchEvent(new Event('sz-controls-release'))
    show(null)
  }
  function live(){
    const current=session.current
    return current&&(!current.identity.friend||encounters.current(current.identity))&&
      available()&&!document.hidden&&touchSession()
  }
  function start(person){
    if(!available())return
    recent.current=null
    dismiss()
    if(!person||!keepSpeaker(person,...sz.pos)){toast('身边没有街坊，走近一些再试');return}
    if(document.pointerLockElement)document.exitPointerLock()
    window.dispatchEvent(new Event('sz-controls-release'))
    window.dispatchEvent(new Event('sz-npc-opened'))
    const identity=encounters.identify(person)
    const watch=setInterval(()=>{if(!live())dismiss()},200)
    session.current={person,identity,watch,voice:voicePose(person.id,person.generation),index:0}
    gesturePose.streetCardOpen=true
    gesturePose.streetSpeaker=person
    show({text:welcome(identity)})
  }
  async function scan(current){
    if(current.pending||card.identity!==current.identity)return
    const attempt={}
    current.pending=attempt
    const active=()=>session.current===current&&current.pending===attempt
    show({...card,pending:true,text:'正在核对本机名片…'})
    try{
      const result=await encounters.confirm(current.identity,()=>active()&&live())
      if(!active())return
      if(result.cancelled)return dismiss()
      current.identity=result.person
      if(result.reconfirm){
        show({stage:'scan',reconfirm:true,text:'原编号已被占用。请核对新名片，确认后才会添加好友。'})
        return
      }
      show({stage:'saved',text:result.saved?'已成为游戏好友。打开手机 → 联系朋友 → 联系街坊，就能找到我。':
        '已成为游戏好友。本机存储不可用，刷新后可能丢失这张名片。'})
    }catch{
      if(active())show({text:'这次未能确认名片，请稍后重试。'})
    }finally{
      if(active())current.pending=null
    }
  }
  function interact(action){
    if(!live())return dismiss()
    const current=session.current
    const {day,minute}=getState()
    const speak=extras=>encounters.speak(current.identity,action,{
      day,minute,x:current.person.x,z:current.person.z,...extras,
    })
    if(action==='close'||(action==='back'&&!card.stage))return dismiss()
    if(action==='back'){
      current.pending=null
      show({text:'好，那再聊两句吧。'})
    }else if(action==='contacts'||action==='open'||(action==='friend'&&current.identity.friend)){
      const detail=current.identity.friend?{id:current.identity.id}:{}
      dismiss()
      window.dispatchEvent(new CustomEvent('sz-npc-contacts',{detail}))
    }else if(action==='friend'){
      show({stage:'scan',text:'好呀，扫一下我的游戏名片，以后就能随时聊了。'})
    }else if(action==='scan'&&card.stage==='scan'){
      scan(current)
    }else if(action==='photo'&&current.identity.friend&&current.identity===card.identity&&
      !current.pending&&(!card.stage||card.stage==='saved')){
      if(itemInMotion(hands,performance.now())){show({text:'等手上的动作完成，再拿手机拍吧。'});return}
      const reason=beginPortrait(current,encounters,()=>dismiss(true),next=>{recent.current=next})
      if(reason)show({text:reason})
    }else if(action==='hello'){
      if(itemInMotion(hands,performance.now())){show({text:'等手上的动作完成，再挥挥手吧。'});return}
      window.dispatchEvent(new CustomEvent('sz-gesture',{detail:{id:'wave',person:current.person}}))
      const text=speak()
      if(text)show({text})
      else dismiss()
    }else if(action==='route'){
      const stop=closestStop(sz.pos)
      const pin=getState().pin||getState().route?'替换地图标记':'标在地图'
      const text=speak({route:directions(sz.pos,stop)})
      if(text)show({text,stop,pin})
      else dismiss()
    }else if(action==='pin'&&card?.stop){
      dismiss()
      if(markPlace(card.stop.pos,card.stop.label))toast('已标记'+card.stop.label+' · 打开地图可选择带路')
    }else if(action==='chat'){
      const turn=current.index++
      const text=speak({turn,fallback:streetLine(current.person,turn)})
      if(text)show({text,canAsk:true})
      else dismiss()
    }
  }
  useEffect(()=>{
    const unwatch=watchPortrait()
    const controller=new AbortController()
    const on=(type,fn)=>window.addEventListener(type,fn,{signal:controller.signal,capture:true})
    // E 由步行控制器独占：它先裁决这次 E 归谁，再把选中的街坊送过来。
    // 这里只接事件，不再自己抢 E，否则地点和街坊会同时被触发。
    function talk(detail){
      if(session.current)return dismiss()
      if(!available())return
      const last=recent.current&&photoPartner(recent.current,sz.pos,performance.now(),encounters,getPedestrians())
      const chosen=detail?.person||(last&&keepSpeaker(last,...sz.pos)?last:nearestPedestrian(...sz.pos))
      start(chosen)
    }
    let pointer=null
    on('sz-npc-talk',talk)
    on('sz-npc-local-friend',e=>{
      const id=e.detail?.id
      if(!hasResidentCard(notebook,id))return
      const person=getPedestrians().find(p=>p.residentId===id)
      if(person)start(person)
    })
    on('sz-friend-ended',e=>{
      if(session.current?.identity.friend&&session.current.identity.id===e.detail?.id)dismiss()
    })
    const unsubscribe=notebook.subscribe(id=>{
      const p=session.current?.identity
      if(p?.friend&&(id===null||p.id===id)&&!encounters.current(p))dismiss()
    })
    on('sz-gesture-wheel',e=>{if(e.detail?.open)dismiss()})
    // A capture listener also receives blur when focus moves between reply
    // buttons. Only a window blur should end the conversation.
    on('blur',event=>{if(event.target===window){pointer=recent.current=null;dismiss()}})
    on('keydown',e=>{
      if(e.repeat||e.isComposing||e.metaKey||e.altKey||e.ctrlKey||e.target?.isContentEditable||
        /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName))return
      // L 只是兼容键，E 已经由步行控制器接管。卡片打开时按键归卡片。
      if(!session.current&&e.code==='KeyL'&&available()){
        e.preventDefault();e.stopImmediatePropagation();talk()
      }
    })
    on('pointerdown',e=>{
      pointer=null
      if(e.target?.closest?.('.nearby-talk,[data-slot=talk]'))return
      dismiss()
      if(e.isPrimary===false||e.button!==0||document.pointerLockElement||e.target!==view.canvas)return
      pointer={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp}
    })
    on('pointermove',e=>{if(pointer&&!isTap(pointer,e))pointer=null})
    on('pointercancel',()=>{pointer=null})
    on('pointerup',e=>{
      const p=pointer
      pointer=null
      if(!isTap(p,e)||!available()||!view.camera||!view.canvas||document.pointerLockElement)return
      const cam=view.camera.position
      const person=pointedPerson(getPedestrians(),sz.pos,view.camera,view.canvas.getBoundingClientRect(),
        e.clientX,e.clientY,n=>sweepAt(cam.x,cam.z,n.x,n.z,.01,cam.y-n.y,.19)>=1)
      if(person)start(person)
    })
    return ()=>{controller.abort();unsubscribe();unwatch();dismiss()}
  },[])
  if(!card)return null
  return <StreetCard card={card} person={card.identity} onAction={interact} touchSession={touchSession}/>
}
