import React,{useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {useDialogViewport} from '../../feedback/useDialogViewport.js'
import {permit} from './permit.js'
import {refreshPeers} from './watch.js'
import Review from './Review.jsx'

function Consent({p,hide}){
  const incoming=p.phase==='incoming',joined=p.phase==='joined',asking=p.phase==='asking'
  function accept(){
    refreshPeers()
    if(permit.allow(p.ticket))hide()
  }
  const cancel=()=>{permit.cancel(p.ticket);hide()}
  return <div className="mc-card mc-sheet" data-mc-consent={p.phase}>
    <p className="mc-kicker">双人支架　 /　{p.seconds||15} 秒</p>
    <h2>{joined?'已允许这一次':asking?'等朋友确认':incoming?'朋友想和你合影':'一起看镜头？'}</h2>
    {joined?<p>由对方按快门。拍摄前可撤回，离开相机也会撤回。已经拍下的照片无法远程删除。</p>:
      asking?<p>请朋友点天台相机，选择是否同意。等待期间没有人会被拍下。</p>:
        <p>{incoming?'同意后，对方可以拍下你们的游戏角色，下载一张照片的原图和相纸版。':
          '邀请身旁唯一的同伴。对方同意后，你可以拍一张照片，下载原图和相纸版。'}</p>}
    <p>站立角色只在照片中转向镜头。照片不上传，不含昵称和私聊。邀请 15 秒有效，拍完失效。</p>
    {p.phase==='idle'&&!p.eligible&&<p className="mc-warning" role="status">{p.reason}</p>}
    <div className="mc-save">
      {incoming?<button type="button" data-mc-action="accept" onClick={accept} className="mc-yes">同意拍这一张</button>:
        p.phase==='idle'&&<button type="button" data-mc-action="invite" className="mc-yes" disabled={!p.eligible}
          onClick={()=>{refreshPeers();if(permit.invite())hide()}}>邀请合影</button>}
      <button type="button" data-mc-action="decline" onClick={cancel}>
        {incoming?'拒绝':joined?'撤回同意':asking?'取消邀请':'先自己拍'}
      </button>
    </div>
  </div>
}

function Lens({camera,s,p,seated}){
  const [timer,setTimer]=useState(false)
  const drag=useRef(null)
  const ready=s.phase==='ready',pair=s.mode==='pair',count=s.phase==='count'
  const busy=['count','saving','shoot'].includes(s.phase)
  const standby=s.phase==='loading'
  const cooling=pair&&timer&&p.seconds<=3
  function point(e){
    if(!ready||drag.current||e.button!==0)return
    drag.current={id:e.pointerId,x:e.clientX,base:s.angle}
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  function move(e){
    const d=drag.current
    if(d&&d.id===e.pointerId)camera.adjust('angle',d.base+(e.clientX-d.x)*2/Math.max(260,e.currentTarget.clientWidth))
  }
  const info=standby?'正在准备取景…':s.phase==='saving'?'正在冲印…':s.phase==='shoot'?'正在拍摄…':
    pair?'本次已同意 · '+p.seconds+' 秒'+(cooling?' · 请立即拍摄':''):
    s.message||p.notice||(s.mode==='stand'?'支架自拍 · 只拍自己的角色':'当前视角 · 已隐藏其他玩家')
  return <>
    <div className="mc-drag" onPointerDown={point} onPointerMove={move}
      onLostPointerCapture={()=>{drag.current=null}} aria-hidden="true"><i/><i/><i/><i/></div>
    {count?<div className="mc-count" role="timer">{s.count}</div>:
      <div className="mc-label" role="status">{info}</div>}
    <div className="mc-strip">
      {s.phase==='error'?<button type="button" onClick={()=>camera.setup()} className="mc-yes" data-mc-action="retry">回到当前视角</button>:
        count?<button type="button" data-mc-action="cancel" onClick={camera.cancel}>取消倒计时</button>:<>
        {ready&&!seated&&s.mode!=='view'&&<div className="mc-poses" aria-label="只调整自己的拍照姿势">
          {[[null,'自然'],['wave','挥手'],['heart','比心']].map(([key,name])=>
            <button key={name} type="button" data-mc-action={key||'idle'} aria-pressed={key===s.gesture}
              onClick={()=>camera.adjust('gesture',key)}>{name}</button>)}
        </div>}
        <div className="mc-shoot">
          <button type="button" disabled={!ready} onClick={()=>setTimer(v=>!v)} aria-pressed={timer}
            aria-label="3 秒倒计时" data-mc-action="timer">{timer?'3 秒':'即拍'}</button>
          <button type="button" aria-label={timer?'3 秒后拍摄':'拍摄'} className="mc-shutter" data-mc-action="shutter"
            disabled={!ready||cooling} onClick={()=>{refreshPeers();camera.shoot(timer)}}><span/></button>
          <button type="button" disabled={!ready} data-mc-action="reset" onClick={()=>camera.adjust('angle',0)}>回正</button>
        </div>
        {!busy&&<small>左右拖动调整角度 · 只拍游戏画面</small>}
      </>}
    </div>
  </>
}

export default function Viewfinder({camera,controls,close,p}){
  const node=useRef(null)
  useDialogViewport(node)
  const s=useSyncExternalStore(camera.subscribe,camera.getState,camera.getState)
  const [info,setInfo]=useState(false)
  const prompt=info||['incoming','asking','joined'].includes(p.phase)
  const active=p.phase==='ready'
  const locked=['count','saving','shoot'].includes(s.phase)
  useLayoutEffect(()=>{
    const dialog=node.current
    dialog.showModal()
    const timer=setInterval(camera.tick,90)
    function hidden(){
      if(!document.hidden)return
      permit.reset()
      camera.cancel()
      camera.tick()
    }
    document.addEventListener('visibilitychange',hidden)
    return ()=>{
      clearInterval(timer)
      document.removeEventListener('visibilitychange',hidden)
      dialog.close()
    }
  },[camera])
  useLayoutEffect(()=>{
    if(p.phase==='incoming')camera.cancel()
    if(p.phase==='ready'&&camera.getState().phase!=='saving')camera.setup('pair',p.ticket)
  },[p.phase,p.ticket,camera])
  useEffect(()=>{
    if(p.phase==='idle')camera.tick()
  },[p.phase,camera])
  function switchTo(mode){
    if(locked)return
    if(active)permit.cancel(p.ticket)
    camera.setup(mode)
    setInfo(false)
  }
  function friends(){
    if(active){
      permit.cancel(p.ticket)
      camera.setup('view')
    }else setInfo(true)
  }
  return <dialog className="mc-viewport" ref={node} aria-label="天台相机" data-mc-stage={s.phase}
    onCancel={e=>{e.preventDefault();close()}}>
    {s.phase==='result'?<Review photo={s.photo} again={()=>camera.setup()} close={close}/>:<>
      <div className="mc-top">
        {!prompt&&!locked&&<div className="mc-tabs">
          <button type="button" data-mc-action="view" aria-pressed={s.mode==='view'} onClick={()=>switchTo('view')}>当前</button>
          <button type="button" data-mc-action="stand" aria-pressed={s.mode==='stand'} onClick={()=>switchTo('stand')}>自拍支架</button>
          <button type="button" data-mc-action="pair" aria-pressed={active} onClick={friends}>{active?'取消合影':'双人合影'}</button>
        </div>}
        <button type="button" data-mc-action="exit" aria-label="关闭天台相机" onClick={close}>×</button>
      </div>
      {prompt&&!locked?<Consent p={p} hide={()=>setInfo(false)}/>:
        <Lens {...{camera,s,p}} seated={!!controls.current.walk.seat}/>}
    </>}
  </dialog>
}
