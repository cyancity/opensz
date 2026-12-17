import {useEffect,useLayoutEffect,useState,useSyncExternalStore} from 'react'
import {createPortal} from 'react-dom'
import {saveNow,getState,useSz,set,sz} from '../store.js'
import {TRANSIT} from '../life/contracts.js'
import {gameLink} from '../life/profiles.js'
import {holdRoute} from './sceneRoute.js'
import {circle,refreshSession} from './runtime.js'
import {CrewIcon,Sheet} from './Sheet.jsx'
import {ContinueLabel,useInboundHint} from './InviteTime.jsx'
import {radio} from '../../audio/radio/index.js'
import {HoldToTalk,visibleMic} from './Talk.jsx'
import Ride from './pair/Ride.jsx'
import './room.css'

// A modal shop makes the street HUD inert. Keep the notice in the shop's
// layout, without overlaying products or switching panels to review requests.
function ShopNotice({panel,pending}){
  const [shop,target]=useState(null)
  useLayoutEffect(()=>{target(document.querySelector('dialog.hand-shop'))},[panel])
  return shop&&createPortal(<div className="meet-shop-note" role="status">
    {pending>0?'有朋友申请加入，关店后打开同行确认。申请发出后 30 秒内有效。':''}
  </div>,shop)
}

export function Capsule({m,open,roof,hint}){
  const chat=m.chat==='live'
  const unread=(m.portrait?.mode==='incoming'||m.portrait?.mode==='ready'?1:0)+(m.choice?.mode==='incoming'?1:0)+(m.duet?.mode==='incoming'?1:0)+(m.voice?.unread||0)+(m.pending.length)+(m.chat==='incoming'?1:0)
  const title=unread?'有 '+unread+' 条新消息':m.duet?.mode==='playing'?'一起听':m.stage==='live'?'同行 '+m.people.filter(p=>p.online).length:
    m.stage==='idle'?'连线结束':m.stage==='reconnecting'?'重连中':'等待朋友'
  const [silence,hide]=useState(false)
  useEffect(()=>{
    hide(false)
    if(m.stage!=='idle')return
    const timer=setTimeout(()=>hide(true),6000)
    return ()=>clearTimeout(timer)
  },[m.stage])
  if(!hint&&(silence||m.stage==='idle'&&!m.error))return null
  return <aside data-hud-control="session" className="meet-beacon social-surface" data-roof={roof} data-inbound={hint?.kind} aria-label="当前同行">
    <button type="button" aria-label={hint?'继续加入同行':'打开同行'} onClick={open}
      title={hint?'继续查看邀请 · Shift + K 打开':title+' · Enter 打开'}>
      <CrewIcon/><span>{hint?<ContinueLabel hint={hint}/>:title}</span>{unread>0&&<i/>}
    </button>
    {chat&&<HoldToTalk voice={m.voice} compact/>}
    {!hint&&(m.note||m.error||m.voice?.active)&&<span role="status">
      {m.voice?.active?(m.pair?.phase==='offered'?'正在说话，松手后可回应兜风邀请':'正在说话'):m.error||m.note}</span>}
  </aside>
}

function followScene(switchTo,requested){
  const next=new URL(requested,location.href)
  if(next.origin!==location.origin||next.pathname!==location.pathname)return false
  const roof=next.searchParams.get('map')==='garage'
  if(!roof&&next.searchParams.get('map')!=='sz')return false
  const landing=TRANSIT.find(p=>p.id===next.searchParams.get('stop'))
  if(landing&&!roof){
    sz.pos=[...landing.pos]
    sz.startYaw=landing.yaw
    sz.startPitch=landing.pitch
    next.searchParams.delete('stop')
  }
  set({panel:null,portrait:false,route:null})
  window.dispatchEvent(new Event('sz-controls-release'))
  if(document.pointerLockElement)document.exitPointerLock?.()
  saveNow()
  for(const key of ['art','qa','t']){
    const value=new URLSearchParams(location.search).get(key)
    if(value)next.searchParams.set(key,value)
  }
  history.replaceState(history.state,'',next.pathname+next.search)
  switchTo(roof)
  return true
}

export default function Room({roof,switchTo,open,status,invitation}){
  const s=useSz()
  const m=useSyncExternalStore(circle.subscribe,circle.read)
  const live=m.stage==='live'
  const visible=s.panel==='together'
  const hint=useInboundHint(s,m.stage,roof,invitation.hint)
  const talking=!!(m.voice?.active||m.voice?.pending)
  const receiving=m.chat==='live'&&!!m.voice?.receiving
  const canTalk=visible||s.panel==='scenic'||!(s.panel||s.portrait||s.ride)
  useLayoutEffect(()=>{
    if(!canTalk)circle.chat.release()
  },[canTalk,visible])
  useEffect(()=>radio.focus('recording',talking),[talking])
  useEffect(()=>radio.focus('voice',receiving),[receiving])
  useLayoutEffect(()=>{
    if(!talking)return
    function check(){if(!visibleMic())circle.chat.release()}
    check()
    const timer=setInterval(check,120)
    return ()=>clearInterval(timer)
  },[talking])
  function close(){set({panel:null})}
  useLayoutEffect(()=>{
    status(live,m.stage!=='idle')
    if(!live)return
    return holdRoute(requested=>followScene(switchTo,requested))
  },[live,switchTo,status,m.stage])
  useEffect(()=>{
    if(m.stage==='idle')return
    const timer=setInterval(()=>refreshSession(roof),400)
    const blur=()=>circle.chat.release()
    const visibility=()=>document.hidden?circle.away():circle.foreground()
    const leave=()=>circle.leave()
    function ptt(e){
      if(e.code!=='Backquote'||e.altKey||e.metaKey||e.ctrlKey||e.isComposing||
        circle.read().chat!=='live'||e.target?.isContentEditable||
        /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName))return
      const {panel,portrait,ride}=getState()
      if(e.defaultPrevented||portrait||ride||panel&&panel!=='together'&&panel!=='scenic'||!visibleMic())return
      e.preventDefault()
      if(!e.repeat)circle.chat.press()
    }
    function release(e){if(e.code==='Backquote')blur()}
    window.addEventListener('keydown',ptt,true)
    window.addEventListener('keyup',release,true)
    window.addEventListener('blur',blur)
    window.addEventListener('pagehide',leave)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      clearInterval(timer)
      window.removeEventListener('keydown',ptt,true)
      window.removeEventListener('keyup',release,true)
      window.removeEventListener('blur',blur)
      window.removeEventListener('pagehide',leave)
      document.removeEventListener('visibilitychange',visibility)
    }
  },[m.stage,roof])
  useEffect(()=>()=>{status(false);circle.leave()},[status])
  if(visible)return <Sheet {...{m,roof,close,invitation}}/>
  if(s.panel&&live&&m.mode==='room'&&m.host===m.id)
    return <ShopNotice panel={s.panel} pending={m.pending.length}/>
  // Keep the very same microphone mounted while it owns a touch pointer.
  // An optional car invitation cannot cancel an ongoing press or start one.
  const trip=!roof&&live&&m.mode==='direct'&&m.chat==='live'
  const holdOffer=!!(talking&&m.pair?.phase==='offered')
  if(trip&&!holdOffer&&(s.panel==='scenic'||!s.panel&&m.pair))return <Ride m={m}/>
  if(s.panel||s.portrait||s.ride)return null
  return <><Capsule key="voice" {...{m,open,roof,hint}}/>{trip&&!holdOffer&&<Ride m={m}/>}</>
}
