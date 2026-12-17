import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {pocket,mainAction} from './state.js'
import {playHandSound} from './sound.js'
import {prepareDesktopAudio} from '../../audio/engine/sharedCtx.js'
import Phone,{Glyph} from './Phone.jsx'
import {drive,onDrive} from '../../drive/store.js'
import {getState,set,toast} from '../store.js'
import {bindStreetCamera} from '../../photoMode.js'
import {inWheel} from '../movement/useFootInput.js'
import {isRestricted} from '../order/law.js'
import {useRT} from '../script/runtime.js'
import {yuan} from '../life/economy.js'
import './hands.css'

const Contacts=lazy(()=>import('../../npc-lab/Lab.jsx'))
const npc=new URLSearchParams(location.search).get('npc')==='1'

function perform(action){
  if(action==='take'){pocket.take();return}
  if(action==='stow'){pocket.stow();return}
  if(action==='shake'?pocket.shakeDrink():pocket.use(action))playHandSound(action)
}
function Receipt({order}){
  return <div key={order.start} className="hand-receipt" role="status">
    <i><Glyph name="check" size={19}/></i>
    <div><strong>已付款 · {order.name}</strong>
      <p>{order.shop.split('·')[0]} · <span>实付 {yuan(order.price)}</span>{order.healed>0&&<span>　生命 +{order.healed}</span>}</p>
      {order.packed&&<p>左手已提满五袋，已收起最早一件</p>}</div>
  </div>
}
const labels={sip:'喝一口',shake:'摇一摇',lift:'提起来',eat:'吃一口',stow:'收起',take:'拿出'}
function Action({action,shortcut,disabled=false}){
  return <button type="button" data-action={action} disabled={disabled}
    aria-keyshortcuts={shortcut} onClick={()=>perform(action)}>
    {labels[action]}{shortcut&&<kbd>{shortcut}</kbd>}
  </button>
}
function Actions({product,display,first}){
  const {duration,start,action}=pocket.pose
  const [busy,lock]=useState(true)
  useLayoutEffect(()=>{
    const remaining=start+duration-performance.now()
    if(remaining<=0){lock(false);return}
    lock(true)
    const timer=setTimeout(()=>lock(false),Math.ceil(remaining)+1)
    return ()=>clearTimeout(timer)
  },[start,duration])
  const bag=product.item==='bag'
  const multi=display&&pocket.bags.length+Number(!!pocket.drink)>1
  return <div className="hand-actions" data-hud-control="" role="group" aria-label={product.name}
    data-first={first} data-side={product.side} data-carry={display} data-using={busy?action:''}
    data-multi={multi||undefined} data-bags={pocket.bags.length}>
    {!multi&&<span title={product.name}><Glyph name={product.item} size={21}/></span>}
    {display?<><Action action={mainAction(product)} disabled={busy} shortcut="R"/>
      {!!pocket.drink&&<Action action="shake" disabled={busy} shortcut="T"/>}
      {multi&&<button type="button" data-action="cycle" disabled={busy}
        aria-label={'切换物品，当前'+product.name+'，左手'+pocket.bags.length+'袋'}
        onClick={()=>pocket.cycle()}>切换<i>{pocket.bags.length}</i></button>}
      <Action action="stow"/></>:
      <Action action="take" shortcut="R"/>}
    {multi&&<small key={start} className="hand-selected" aria-live="polite">
      {bag?'左手':'右手'} · {product.name}</small>}
  </div>
}
export default function PocketHud({state}){
  const script=useRT()
  const [chat,enable]=useState(null)
  const camera=useRef(null)
  const [photo,hide]=useState(()=>document.body.classList.contains('photo-mode'))
  useSyncExternalStore(pocket.subscribe,pocket.snapshot)
  useEffect(prepareDesktopAudio,[])
  const order=pocket.receipt
  const bike=useSyncExternalStore(onDrive,()=>drive.bicycle)
  const parkedByOrder=drive.mode==='drive'&&isRestricted(state)
  const blocked=script.open||script.report||state.ride||state.job||state.task?.until||state.portrait||
    state.camMode==='overlook'||drive.mode==='drive'||bike||photo
  useLayoutEffect(()=>{
    if(state.panel!=='phone')camera.current=null
  },[state.panel])
  useLayoutEffect(()=>bindStreetCamera(clean=>{
    const s=getState(),v=drive.vehicle
    if(s.panel||s.ride||s.job||s.task?.until||script.open||script.report||drive.bicycle||inWheel())return false
    if(v&&Math.max(Math.abs(v.speed),Math.hypot(v.vx,v.vz))>=.02){
      toast('先停稳，再拍照')
      return true
    }
    document.exitPointerLock?.()
    camera.current={clean}
    set({panel:'phone',portrait:false})
    return true
  }),[script.open,script.report])
  useEffect(()=>{
    const observer=new MutationObserver(()=>hide(document.body.classList.contains('photo-mode')))
    observer.observe(document.body,{attributes:true,attributeFilter:['class']})
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    if(!order)return
    const id=setTimeout(()=>pocket.expire(order),Math.max(0,order.start+2700-performance.now()))
    return ()=>clearTimeout(id)
  },[order])
  useEffect(()=>{
    if(blocked&&!parkedByOrder)return
    function meet(e){
      if(!getState().panel||getState().panel==='phone')contact(e.detail?.id)
    }
    function contact(id){
      set({panel:null})
      if(npc||chat)window.dispatchEvent(new CustomEvent('sz-npc-meet',{detail:{id,list:!id}}))
      else enable({id})
    }
    const shortcut=e=>{
      if(e.repeat||e.isComposing||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||
        e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return
      const panel=getState().panel
      if(panel&&panel!=='phone')return
      if(e.code==='KeyK'&&!document.querySelector('dialog[open],.city-drawer')){
        e.preventDefault()
        contact()
      }else if(panel&&e.code==='KeyB'){
        set({panel:null})
      }else if(!panel&&!blocked&&pocket.carried){
        if(e.code==='KeyR')perform(pocket.display?mainAction(pocket.carried):'take')
        if(e.code==='KeyT')perform('shake')
      }
    }
    window.addEventListener('keydown',shortcut)
    window.addEventListener('sz-npc-contacts',meet)
    return ()=>{
      window.removeEventListener('keydown',shortcut)
      window.removeEventListener('sz-npc-contacts',meet)
    }
  },[blocked,parkedByOrder,chat])
  const contact=()=>window.dispatchEvent(new CustomEvent('sz-npc-contacts'))
  const show=!state.panel&&!blocked
  return <>
    {chat&&<Suspense fallback={<div className="hand-receipt" role="status">正在打开通讯录…</div>}>
      <Contacts phoneOnly initialId={chat.id}/></Suspense>}
    {state.panel==='phone'&&<Phone state={state} contact={contact} camera={camera.current}/>}
    {show&&order&&<Receipt order={order}/>}
    {show&&pocket.carried&&<Actions product={pocket.carried} display={pocket.display} first={state.camMode==='first'}/>}
  </>
}
