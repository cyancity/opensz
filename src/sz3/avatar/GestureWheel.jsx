import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {drive} from '../../drive/store.js'
import {onPhoto,photo} from '../../photoMode.js'
import {sz,getState,set,useSz,toast} from '../store.js'
import {solidAt} from '../collision/world.js'
import {motion} from '../contact.js'
import {hands,phoneLens} from '../hand/state.js'
import {gestureList,gesturePose as pose,itemInMotion,startGesture,stopGesture} from './gestures.js'
import {waveBack} from './crowdMotion.js'
import {seatNear} from './seats.js'
import {getPeers} from '../stories/bridge.js'
import './gestureWheel.css'

const strokes={
  wave:'M7 14 4 8q-1-3 1-3l4 6-2-8q1-2 2 0l3 7V2q2-1 2 1l1 8 2-6q2-1 2 1l-1 9q4-4 4-1l-6 7q-6 2-9-3l-3-4q-1-2 3 0ZM2 4l1-2M20 2l2 3',
  like:'M3 10h4v11H3ZM7 11l5-5 1-4q4 0 2 7h5q2 0 1 4l-2 6q0 2-3 2l-9-1',
  heart:'M12 21 3.6 13Q-1 8 4 4.5 8 2 12 7q4-5 8-2.5Q25 8 20.4 13ZM6 9q0-2 2-2',
  clap:'M7 15 5 8q1-2 2 0l2 4 1-8q2-1 2 1v7l3-6q2-1 2 1l-2 8q3-4 4-2l-4 7q-3 3-8-1l-4-6q0-2 4 2ZM3 4 2 3M17 2l1-1M20 7l2-1',
  selfie:'M4 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM2 22q6-9 12 0M12 19l6-8M15 3l6-1 1 8-6 1ZM18 5h.3',
  dance:'M10 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM2 5l5 5 5-1 4 2 5-7M12 9l-2 6-4 7M10 15l6-1 3 6',
  call:'M4 3h4l2 5-3 2q2 5 7 7l2-3 5 2v4q0 2-3 2Q4 19 2 6q0-3 2-3M15 3q5 1 6 6M15 7l2 2',
  stretch:'M10 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM5 2l2 8 5 2 5-2 2-8M12 12v4l-4 6M12 16l4 6',
  crouch:'M13 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM12 8l-6 7 8 1-6 5h6M11 10l6 3 3-2M4 19h2',
  sit:'M8 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM9 8v7h8v6h3M10 9l4 3h4M4 9v9h9M6 18v4',
}
const list=gestureList.map((clip,i)=>{
  const theta=i*2*Math.PI/gestureList.length
  return {...clip,left:(50+37*Math.sin(theta))+'%',top:(50-37*Math.cos(theta))+'%'}
})
const photoActive=()=>photo.active
const announce=open=>window.dispatchEvent(new CustomEvent('sz-gesture-wheel',{detail:{open}}))

function canOpen(s){
  return drive.mode==='walk'&&!drive.bicycle&&!s.job&&!s.ride&&!s.task?.until&&s.hp!==0&&!motion.air&&!motion.queued&&!motion.stun&&!motion.respawn&&
    (!s.panel||phoneLens.active)&&s.camMode!=='overlook'&&!pose.slide&&!pose.slideJump
}

export default function GestureWheel(){
  const state=useSz(),takingPhoto=useSyncExternalStore(onPhoto,photoActive)
  const dialog=useRef(null),drag=useRef(null)
  const [highlight,hover]=useState(-1),[current,select]=useState(null)
  function close(){
    if(!pose.wheelOpen)return
    pose.wheelOpen=false
    drag.current=null
    dialog.current?.close()
    announce(false)
  }
  function open(){
    const s=getState()
    if(pose.wheelOpen)return close()
    if(pose.streetCardOpen||!canOpen(s)||(!phoneLens.active&&document.querySelector('dialog[open]')))return
    if(itemInMotion(hands,performance.now())){toast('等手上的动作完成后再试');return}
    if(document.pointerLockElement)document.exitPointerLock()
    select(pose.auto?null:pose.id);hover(-1)
    dialog.current.showModal()
    pose.wheelOpen=true
    announce(true)
  }
  function choose(id,direct=false,person=null){
    const s=getState()
    if(direct){
      if(!list.some(clip=>clip.id===id)||!canOpen(s)||document.querySelector('dialog[open]:not(.nearby-talk)'))return
    }else if(!pose.wheelOpen)return
    close()
    if(!id||!canOpen(s)){stopGesture();return}
    if(id===pose.id&&!pose.auto&&!person){stopGesture();return}
    if(itemInMotion(hands,performance.now()))return
    const [x,z]=sz.pos
    const sitting=id==='sit'&&!phoneLens.guest
    const seat=sitting?seatNear(x,z,solidAt,getPeers()):null
    if(sitting&&!seat&&seatNear(x,z,solidAt)){
      toast('这里坐满了，往旁边挪一步再试')
      return
    }
    const photoView=phoneLens.active||photo.active||s.portrait
    if(!startGesture(id,{seat,photo:photoView,route:s.route}))return
    if(s.route&&id!=='wave'&&!phoneLens.guest)set({route:null})
    const greeting=id==='wave'&&person&&pose.streetCardOpen
    if(!greeting&&!pose.routeHold&&s.camMode==='first'&&!phoneLens.active&&!s.portrait){
      pose.restoreView=true
      set({camMode:'third'})
    }
    if(id==='wave'&&!phoneLens.guest){
      // A stationary first-person player can look away from their last step.
      // Face only the actual respondent, using its current position.
      const yaw=s.camMode==='first'&&Number.isFinite(sz.viewYaw)?sz.viewYaw+Math.PI:sz.yaw
      waveBack(x,z,yaw,1.6,person,reply=>{
        pose.face=Math.atan2(reply.x-x,reply.z-z)
      })
    }
    window.dispatchEvent(new CustomEvent('sz-gesture-selected',{detail:{id}}))
  }
  useEffect(()=>{
    const play=e=>choose(e.detail?.id,true,e.detail?.person)
    const key=e=>{
      if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.target?.isContentEditable||
        /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return
      if(e.code==='KeyY'){
        if(pose.streetCardOpen||(!pose.wheelOpen&&!canOpen(getState())))return
        e.stopImmediatePropagation();e.preventDefault()
        if(!e.repeat)open()
      }else if(pose.wheelOpen){
        // Leave Tab, Enter and Space with the focused native dialog button.
        e.stopImmediatePropagation()
        if(e.key==='Escape'){e.preventDefault();close()}
        if(!e.repeat&&/^Digit\d$/.test(e.code)){
          e.preventDefault()
          choose(list[(Number(e.code.at(-1))+9)%10].id)
        }
      }
    }
    window.addEventListener('sz-gestures',open)
    window.addEventListener('sz-gesture',play)
    const capture={capture:true}
    window.addEventListener('keydown',key,capture)
    return ()=>{
      window.removeEventListener('sz-gestures',open)
      window.removeEventListener('sz-gesture',play)
      window.removeEventListener('keydown',key,capture)
      close()
      if(pose.routeHold)stopGesture()
    }
  },[])
  useEffect(()=>{
    const s=getState(),available=canOpen(s)
    if(!available)close()
    if(pose.routeHold&&(s.route!==pose.routeHold||takingPhoto||s.portrait||phoneLens.active||!available))stopGesture()
  },[state,takingPhoto])
  function move(e){
    const p=drag.current
    if(!p||e.pointerId!==p.id||Math.hypot(e.clientX-p.x,e.clientY-p.y)<8)return
    const dx=e.clientX-p.cx,dy=e.clientY-p.cy
    const theta=Math.atan2(dx,-dy)/(Math.PI*2)
    p.index=Math.hypot(dx,dy)<p.r*.35?-1:Math.round((theta+1)*list.length)%list.length
    hover(p.index)
  }
  const photoButton=(takingPhoto||state.portrait)&&canOpen(state)&&!phoneLens.active
  return <>
    {photoButton&&<button type="button" className="photo-keep pose-trigger" onClick={open}>动作</button>}
    <dialog ref={dialog} className="photo-keep gesture-wheel" aria-label="动作轮盘"
      onCancel={e=>{e.preventDefault();close()}} onPointerDown={e=>{if(e.target===dialog.current)close()}}>
      <div className="gesture-dial" onPointerDown={e=>{
        if(e.button!==0||drag.current)return
        const r=e.currentTarget.getBoundingClientRect()
        drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,cx:r.left+r.width/2,cy:r.top+r.height/2,r:r.width/2}
      }} onPointerMove={move} onPointerUp={e=>{
        const p=drag.current
        if(!p||p.id!==e.pointerId)return
        drag.current=null
        if(p.index>=0)choose(list[p.index].id)
      }} onPointerCancel={()=>{drag.current=null;hover(-1)}}>
        <button type="button" className="gesture-middle" onClick={close} aria-label="关闭动作轮盘">
          <span aria-hidden="true">×</span>取消
        </button>
        {list.map(({id,label,left,top},i)=><button type="button" key={id} data-gesture={id}
          style={{left,top}} aria-label={label} aria-pressed={current===id} data-hover={highlight===i}
          onClick={()=>choose(id)} onPointerEnter={e=>{if(e.pointerType==='mouse')hover(i)}}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={strokes[id]}/></svg>
          {current===id?(id==='sit'?'起身':'停止'):label}
        </button>)}
      </div>
    </dialog>
  </>
}
