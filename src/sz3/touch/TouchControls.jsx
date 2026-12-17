import {useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {drive,onDrive} from '../../drive/store.js'
import {atStep,getState,sz,toast,useSz} from '../store.js'
import {useRT} from '../script/runtime.js'
import {isRestricted} from '../order/law.js'
import {lockRun,resetTouch,steering,tap,wantsTouch,subscribeTouchMode,isHudDrawerOpen,subscribeHudDrawer} from './input.js'
import {getTouchSettings,subscribeTouchSettings} from './preferences.js'
import {bikeKeys,motorMode,touchMode,vehicleAvailable} from './bicycle.js'
import {liveLayout} from './custom/layout.js'
import {layouts} from './custom/storage.js'
import {interactionPlace,nearbyActions,personNearby,seatAction} from './nearby.js'
import TouchButton from './TouchButton.jsx'
import Joystick from './Joystick.jsx'
import './touch.css'

const mode=()=>touchMode(drive)
const context=previous=>nearbyActions(sz,atStep(),previous)

function ContextKeys({keys,around,run}){
  const {seconds,seat,person,bicycle}=around
  const vehicle=vehicleAvailable(around,isRestricted(getState()))
  const slots=[keys.car,keys.near2,keys.near3]
  function talk(){
    run(false)
    if(!personNearby(sz.pos))return toast('街坊走远了，靠近后再打招呼')
    window.dispatchEvent(new Event('sz-npc-talk'))
  }
  function sit(){
    run(false)
    if(seatAction(sz.pos)!==seat)return
    window.dispatchEvent(new CustomEvent('sz-gesture',{detail:{id:'sit'}}))
  }
  return <>
    {!!vehicle&&<TouchButton label={bicycle?'骑车':seconds?'上车，检修中 '+seconds+' 秒':'上车'}
      icon={bicycle?'bike':'car'} description={bicycle?'骑上身边的共享单车':undefined} slot="car" code="KeyF"
      rect={slots[0]} disabled={!!seconds} place={seconds?'检修中 '+seconds+'s':undefined}
      accent={!seconds} pulse={!seconds}/>}
    {!!seat&&<TouchButton label={seat} icon="seat" slot="seat" rect={slots[vehicle?1:0]} onTap={sit} accent pulse/>}
    {!!person&&<TouchButton label="对话" icon="talk" slot="talk" place={around.talkPlace}
      rect={slots[Number(vehicle)+Number(!!seat)]} onTap={talk} accent pulse/>}
  </>
}

function WalkKeys({near,layout,running,run}){
  const [around,refresh]=useState(context)
  const [more,expand]=useState(false)
  const {step}=around
  useLayoutEffect(()=>{
    const timer=setInterval(()=>refresh(context),200)
    return ()=>clearInterval(timer)
  },[])
  const keys=layout.buttons
  function interact(){
    if(!getState().near&&!atStep()&&!around.stamp&&!around.person)toast('走近地点、街坊或任务点后，再点交互')
    run(false)
    tap('KeyE')
  }
  function gestures(){
    if(more){expand(false);return}
    run(false)
    window.dispatchEvent(new Event('sz-gestures'))
  }
  return <>
    <TouchButton label="交互" icon="use" slot="left" code="KeyE" main rect={keys.left} onTap={interact}
      accent={!!near||!!step||around.stamp||around.person} place={interactionPlace(near,around,getState().task)}/>
    <TouchButton label={more?'返回':'动作'} icon={more?'back':'gesture'} slot="gesture" rect={keys.gesture}
      description={more?'返回跳跃与视角按键':'点按打开轮盘，长按切换滑铲和左右歪头'} pressed={more}
      onTap={gestures} onLong={more?undefined:()=>expand(true)}/>
    {more?<>
      <TouchButton label="滑铲" icon="slide" slot="right" code="KeyC" rect={keys.right}/>
      <TouchButton label="左歪头" icon="leanLeft" slot="view" code="KeyZ" rect={keys.view} holdKey/>
      <TouchButton label="右歪头" icon="leanRight" slot="run" code="KeyX" rect={keys.run} holdKey/>
    </>:<>
      <TouchButton label="跳跃" icon="jump" slot="right" code="Space" rect={keys.right}/>
      <TouchButton label="视角" icon="view" slot="view" code="KeyV" rect={keys.view}/>
      <TouchButton label="锁定奔跑" icon={running?'stop':'run'} slot="run" rect={keys.run}
        pressed={running} place={running?'急停':'锁跑'} onTap={()=>run(!running)}/>
    </>}
    <ContextKeys keys={keys} around={around} run={run}/>
  </>
}

function allowGasSlide(){
  const state=getState()
  return !isHudDrawerOpen()&&!state.panel&&!state.ride&&!state.job&&!state.task?.until&&!isRestricted(state)
}

function DriveKeys({layout,kind}){
  const keys=layout.buttons
  return <>
    {!layout.assist&&<TouchButton label="油门" icon="gas" slot="right" code="KeyW" rect={keys.right} main holdKey accent
      gasSlide={kind==='car'?allowGasSlide:undefined}
      description={kind==='car'?'按住给油，上滑拉手刹，滑回只松手刹，抬指收油':undefined}/>}
    <TouchButton label="刹车" icon="brake" slot="left" code="KeyS" rect={keys.left}
      description={layout.assist?'按住刹停，再点方向起步。倒车请切换到双拇指模式':'按住刹车，停稳后可倒车'} main={layout.assist} holdKey/>
    {!layout.assist&&<TouchButton label="手刹" icon="park" slot="park" code="Space" rect={keys.park} holdKey/>}
    <TouchButton label="喇叭" icon="horn" slot="horn" code="KeyH" rect={keys.horn}/>
    <TouchButton label="下车" icon="exit" slot="car" code="KeyF" rect={keys.car}/>
    <TouchButton label="视角" icon="view" slot="view" code={kind==='car'?'KeyC':'KeyV'} rect={keys.view}/>
  </>
}

function Panel({kind,near,layout,settings}){
  const driving=motorMode(kind)
  const riding=kind==='bicycle'
  const [running,setRunning]=useState(false)
  function run(value){lockRun(value);setRunning(value)}
  useLayoutEffect(()=>{
    steering.assist=layout.assist
    const html=document.documentElement
    html.style.setProperty('--touch-hand-x',layout.handX+'px')
    html.style.setProperty('--touch-hand-bottom',layout.handBottom+'px')
    return ()=>{
      html.style.removeProperty('--touch-hand-x')
      html.style.removeProperty('--touch-hand-bottom')
      resetTouch()
    }
  },[layout])
  useLayoutEffect(()=>{
    if(!running)return
    const cancel=e=>{if(/^(Key[WASDFE]|Arrow\w+|Escape)$/.test(e.code))run(false)}
    const talk=()=>run(false)
    window.addEventListener('keydown',cancel)
    window.addEventListener('sz-npc-opened',talk)
    return ()=>{
      window.removeEventListener('keydown',cancel)
      window.removeEventListener('sz-npc-opened',talk)
    }
  },[running])
  return <>
    <Joystick layout={layout} driving={driving} riding={riding} settings={settings} stopRunning={()=>run(false)} notify={toast}/>
    <div className="sz-touch-actions">
      {riding?bikeKeys.map(key=><TouchButton key={key.code} {...key} rect={layout.buttons[key.slot]}/>):
        driving?<DriveKeys layout={layout} kind={kind}/>:<WalkKeys layout={layout} near={near} running={running} run={run}/>}
    </div>
  </>
}

function Controls({kind,near}){
  const root=useRef(null)
  const settings=useSyncExternalStore(subscribeTouchSettings,getTouchSettings)
  const profile=useSyncExternalStore(layouts.subscribe,layouts.get)
  const [layout,change]=useState(null)
  const [revision,newPanel]=useState(0)
  useLayoutEffect(()=>{
    const viewport=window.visualViewport,el=root.current
    let width=0,height=0
    function resize(){
      el.style.setProperty('--touch-w',(viewport?.width||innerWidth)+'px')
      el.style.setProperty('--touch-h',(viewport?.height||innerHeight)+'px')
      const w=el.clientWidth,h=el.clientHeight
      if((w===width&&h===height)||!w||!h)return
      width=w;height=h
      change(liveLayout(w,h,settings,kind,profile))
      newPanel(n=>n+1)
    }
    resize()
    const observer=new ResizeObserver(resize)
    observer.observe(el)
    viewport?.addEventListener('resize',resize)
    return ()=>{observer.disconnect();viewport?.removeEventListener('resize',resize)}
  },[settings,kind,profile])
  useLayoutEffect(()=>{
    // A drawer, lost focus or an interrupted gesture can swallow pointerup.
    // Cancel the owning pointers as well as every generated key edge.
    const release=()=>{resetTouch();newPanel(n=>n+1)}
    const hud=e=>{if(e.target.closest?.('.city-tools,.city-task,.city-balance'))release()}
    window.addEventListener('orientationchange',release)
    document.addEventListener('pointerdown',hud,true)
    return ()=>{
      window.removeEventListener('orientationchange',release)
      document.removeEventListener('pointerdown',hud,true)
    }
  },[])
  return <div className="sz-touch" ref={root} data-mode={kind} data-portrait={layout?.portrait}
    data-assist={layout?.assist} data-mirror={settings.mirror} data-compact={layout?.compact}
    onContextMenu={e=>e.preventDefault()}
    style={{'--touch-alpha':.3+settings.opacity*.538}}>
    {layout&&<Panel key={revision} settings={settings} layout={layout} near={near} kind={kind}/>}
  </div>
}

function StreetTouch(){
  const st=useSz()
  const script=useRT()
  const drawer=useSyncExternalStore(subscribeHudDrawer,isHudDrawerOpen)
  const kind=useSyncExternalStore(onDrive,mode)
  const [idle,suspend]=useState(document.hidden)
  const [wheel,setWheel]=useState(false)
  const [tick,check]=useState(0)
  const restricted=isRestricted(st)
  useLayoutEffect(()=>{
    if(!restricted)return
    const remaining=st.law.lockedUntil-Date.now()
    const timer=setTimeout(()=>check(n=>n+1),Math.min(3600000,Math.max(40,remaining+10)))
    return ()=>clearTimeout(timer)
  },[restricted,st.law?.lockedUntil,tick])
  useLayoutEffect(()=>{
    const pause=()=>{resetTouch();suspend(true)}
    const restore=()=>suspend(!!document.hidden)
    const gesture=e=>{if(e.detail?.open)resetTouch();setWheel(!!e.detail?.open)}
    const events={blur:pause,pagehide:pause,focus:restore,pageshow:restore,'sz-gesture-wheel':gesture}
    for(const [name,fn] of Object.entries(events))window.addEventListener(name,fn)
    document.addEventListener('visibilitychange',restore)
    return ()=>{
      for(const [name,fn] of Object.entries(events))window.removeEventListener(name,fn)
      document.removeEventListener('visibilitychange',restore)
    }
  },[])
  if((motorMode(kind)&&restricted)||idle||wheel||drawer||st.panel||st.job||st.task?.until||st.ride||st.portrait||script.open||script.report)return null
  return <Controls key={kind} kind={kind} near={st.near}/>
}
export default function TouchControls(){
  const enabled=useSyncExternalStore(subscribeTouchMode,wantsTouch)
  return enabled?<StreetTouch/>:null
}
