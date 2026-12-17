import {useEffect,useSyncExternalStore} from 'react'
import {getState,set,sz,toast,useSz,afterPlayTime,isPaused,onPauseChange} from '../store.js'
import {motion} from '../contact.js'
import {drive} from '../../drive/store.js'
import AppearanceEditor from '../avatar/AppearanceEditor.jsx'
import RideScene from './RideScene.jsx'
import {arrive,cancelRide} from './travel.js'
import {navigate,stopWalking,targetOf} from './navigation.js'
import {rt,useRT} from '../script/runtime.js'
import {LifeBoard} from '../hud/LifeBoard.jsx'
import {StreetDock} from '../hud/StreetDock.jsx'
import {isRestricted} from '../order/law.js'

const open=panel=>set({panel})
const close=()=>open(null)
function browseMapView(){
  if(drive.mode==='drive'){
    toast('请下车后再切换街景视角')
    return
  }
  set({camMode:getState().camMode==='overlook'?'third':'overlook'})
}
function callCar(id,action='call'){
  const s=getState()
  const switchNow=action==='switch'
  if(isRestricted(s)||sz.requestCar||s.job||s.task?.until||(!switchNow&&drive.mode==='drive')||drive.bicycle||s.ride||motion.air||motion.respawn)return
  rt.pause()
  sz.requestCar=switchNow?{id,switchNow:true}:id
  const view=action!=='call'?{portrait:false,camMode:s.camMode==='overlook'?'third':s.camMode}:{}
  set({route:null,panel:null,...view})
}
const callPorsche=()=>callCar('gpt-992-gt3','trial')
function Ride({plan}){
  const paused=useSyncExternalStore(onPauseChange,isPaused)
  return <>
    {paused&&<style>{'.ride-root * { animation-play-state: paused !important }'}</style>}
    <RideScene plan={plan} onSkip={()=>!isPaused()&&arrive(plan)} onCancel={cancelRide}/>
  </>
}
export function LifeHud({mapOpen,menu}){
  const s=useSz(), script=useRT(), {panel}=s
  useEffect(()=>{
    const q=new URL(location.href)
    if(q.searchParams.get('board')==='jobs'){
      open('jobs')
      q.searchParams.delete('board')
      history.replaceState(null,'',q)
    }
    function key(e){
      if(isPaused())return
      if(getState().ride){
        if(e.key==='Escape')cancelRide()
        else if(!e.repeat&&(e.code==='Space'||e.code==='Enter'))arrive(getState().ride)
        return
      }
      if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName)||e.target?.isContentEditable||script.open||script.report||mapOpen)return
      const st=getState()
      if(e.key==='Escape'&&st.panel)close()
      else if(e.code==='KeyJ')open(st.panel==='jobs'?null:'jobs')
      else if(!st.panel&&e.code==='KeyG')browseMapView()
      else if(!st.panel&&e.code==='KeyH'&&drive.mode==='walk')callPorsche()
      else if(!st.panel&&e.code==='KeyN'&&targetOf(st))st.route?stopWalking():navigate()
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[script.open,script.report,mapOpen])
  useEffect(()=>{
    if(s.ride&&s.panel==='ride'){
      return afterPlayTime(()=>arrive(s.ride),s.ride.duration)
    }else if(s.ride)cancelRide()
  },[s.ride,s.panel])
  if(s.ride&&panel==='ride')return <Ride plan={s.ride}/>
  if(mapOpen||script.open||script.report)return null
  if(panel==='appearance')return <AppearanceEditor player={s} onClose={()=>open('profile')}/>
  return <>
    {motion.flash>0&&<div className="life-impact" style={{opacity:motion.flash}}/>}
    {motion.respawn>0&&<div className="life-mask"><div className="life-panel life-step" role="status">
      <h2>救援人员正在赶来</h2>
      <p>{Math.ceil(motion.respawn)} 秒后在福田站恢复。个人资产和委托进度保留。</p>
    </div></div>}
    {s.saveError&&<div className="life-error">浏览器无法存档，请检查存储空间</div>}
    {!panel&&s.portrait&&<div className="life-ui portrait-ui">
      <button onClick={()=>set({portrait:false})}>退出特写 <kbd>Esc</kbd></button></div>}
    {!panel&&!s.portrait&&<StreetDock {...{s,menu,browseMapView,callPorsche}}/>}
    <LifeBoard {...{s,callPorsche,callCar}}/>
  </>
}
