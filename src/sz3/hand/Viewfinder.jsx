import {useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {makePitchGuard} from '../../perf/look.js'
import {pocket,phoneLens as lens,photoKeys,turnLens} from './state.js'
import {bindViewfinder} from '../../photoMode.js'
import {drive} from '../../drive/store.js'
import {lockRun,subscribeTouchMode,wantsTouch} from '../touch/input.js'
import {getTouchSettings} from '../touch/preferences.js'
import Joystick from '../touch/Joystick.jsx'
import {PostcardFrame} from '../postcard/Postcard.jsx'
import {Glyph} from './Shop.jsx'

// Measure on layout changes only. Include notch and safe-area offsets in
// game coordinates so changing DPR or turning a phone cannot move a shot.
function observeControls(node,pair){
  if(!node||!pair?.viewport)return
  const controls=node.querySelector('.frame-controls')
  const note=node.querySelector('.frame-note')
  function layout(){
    const area=node.getBoundingClientRect(),bar=controls.getBoundingClientRect()
    const side=bar.height>bar.width
    const square=pair.viewport({width:area.width,height:area.height,landmark:!!node.querySelector('.pc-frame'),
      top:note.getBoundingClientRect().bottom-area.top,
      right:side?area.right-bar.left:0,bottom:side?0:area.bottom-bar.top})
    node.dataset.square=String(!!square)
  }
  layout()
  const size=typeof ResizeObserver==='function'?new ResizeObserver(layout):null
  for(const el of [node,note,controls])size?.observe(el)
  window.addEventListener('resize',layout)
  return ()=>{size?.disconnect();window.removeEventListener('resize',layout)}
}

function PhotoStick(){
  const settings=getTouchSettings()
  const size=Math.round(94*settings.stickSize)
  const zone={bottom:0,left:0,width:size+40,height:size+40}
  const pad={left:20,bottom:20,width:size,height:size}
  return <div className="sz-touch frame-stick" style={{'--touch-alpha':.75}}>
    <Joystick photo layout={{zone,pad}} settings={settings} stopRunning={()=>lockRun(false)}/>
  </div>
}

export default function Viewfinder({snap,back,close,toggleHud,busy,error,atStore,children}){
  const frame=useRef(null)
  const drag=useRef(null)
  const shot=useRef(null)
  const touch=useSyncExternalStore(subscribeTouchMode,wantsTouch)
  const driving=drive.mode==='drive'
  const pending=useRef({x:0,y:0,id:0})
  function release(){
    drag.current=shot.current=null
    cancelAnimationFrame(pending.current.id)
    pending.current={x:0,y:0,id:0}
    lockRun(false)
  }
  function finger(e){
    if(shot.current||busy||e.pointerType==='mouse')return
    e.currentTarget.setPointerCapture(e.pointerId)
    shot.current={id:e.pointerId,x:e.clientX,y:e.clientY}
  }
  function shutter(e){
    const p=shot.current
    if(!p||p.id!==e.pointerId)return
    shot.current=null
    if(!busy&&Math.hypot(p.x-e.clientX,p.y-e.clientY)<14)snap()
  }
  const [selfie,face]=useState(!!(lens.guest||lens.pair))
  const [bust,crop]=useState(false)
  const [left,count]=useState(null),[hint,advise]=useState('')
  useLayoutEffect(()=>{
    // 快捷键直达时，子组件比手机外壳先挂载。
    if(pocket.pose.item!=='phone')pocket.use('phone')
    pocket.use('photo')
    pocket.hide(true)
    lens.active=true
    const detachKeys=bindViewfinder({keys:photoKeys,snap,close,toggleHud,release})
    const pair=lens.pair
    const detach=observeControls(frame.current,pair)
    if(pair)pair.started=true
    const timer=pair&&setInterval(()=>{
      count(pair.valid()?Math.ceil((pair.until-Date.now())/1000):0)
      advise(lens.selfie?pair.hint?.()||'':'')
    },200)
    lens.selfie=!!(lens.guest||pair)
    lens.pitch=atStore&&!driving&&!lens.selfie?.19:0
    lens.yaw=0
    function showPose(){
      if(lens.selfie||driving)return
      lens.selfie=true
      lens.pitch=lens.yaw=0
      face(true)
    }
    window.addEventListener('sz-gesture-selected',showPose)
    return ()=>{
      detach?.()
      detachKeys()
      window.removeEventListener('sz-gesture-selected',showPose)
      if(pair){
        clearInterval(timer)
        pair.cancel()
        if(pair===lens.pair)lens.pair=null
      }
      lens.active=false
      lens.selfie=false
      lens.pitch=lens.yaw=0
      lens.zoom=1
      pocket.hide(false)
    }
  },[])
  function start(e){
    if(busy||e.button!==0||drag.current||e.target.closest('button,a,.sz-touch'))return
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,guard:makePitchGuard(window)}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function smooth(){
    const p=pending.current
    const blend=Math.abs(p.x)+Math.abs(p.y)<.001?1:.65
    turnLens(lens,p.x*blend,p.y*blend)
    p.x*=1-blend;p.y*=1-blend
    p.id=blend===1?0:requestAnimationFrame(smooth)
  }
  function move(e){
    const p=drag.current
    if(!p||p.id!==e.pointerId||busy)return
    const scale=1.65/Math.max(320,e.currentTarget.clientHeight)
    const next=pending.current
    next.x+=(p.x-e.clientX)*scale
    next.y+=p.guard(p.y-e.clientY,false,scale)*scale
    if(!next.id)next.id=requestAnimationFrame(smooth)
    p.x=e.clientX;p.y=e.clientY
  }
  function end(e){if(drag.current?.id===e.pointerId)drag.current=null}
  function zoom(e){
    if(busy||lens.pair||lens.guest||e.ctrlKey)return
    const delta=e.deltaY*(e.deltaMode?16:1)
    lens.zoom=Math.max(.35,Math.min(1.2,lens.zoom*Math.exp(delta*.001)))
  }
  function flip(){
    if(busy)return
    if(lens.pair?.toggleCrop){
      if(lens.pair.valid())crop(lens.pair.toggleCrop())
      return
    }
    lens.selfie=!selfie
    lens.zoom=1
    lens.pitch=lens.selfie?0:atStore?.19:0
    lens.yaw=0
    face(lens.selfie)
  }
  return <section ref={frame} className="phone-frame" data-close={bust} aria-label="相机取景" onPointerDown={start}
    onPointerMove={move} onLostPointerCapture={end} onPointerCancel={end} onPointerUp={end} onWheel={zoom}>
    {!error&&(lens.guest?lens.guest.frame():<PostcardFrame/>)}
    <div className="frame-guide" aria-hidden="true"/>
    <div className="frame-note" role="status">{error||(lens.pair?(left===0?'合影已结束 · 返回同行重新邀请':(hint||'街头合影')+' · '+(left?left+' 秒':'仅限一张')):
      touch?(driving?'停车取景':'摇杆挪步')+' · 拖动取景':(driving?'停车取景':'方向键挪步')+' · 左键拖动 · 空格拍照 · G 隐藏界面 · Esc 退出')}</div>
    {!driving&&<button className="frame-gesture" disabled={busy}
      onClick={()=>window.dispatchEvent(new Event('sz-gestures'))}>动作</button>}
    {touch&&!driving&&<PhotoStick/>}
    {children}
    <div className="frame-controls">
      <button className="frame-secondary" disabled={busy} onClick={back}>返回</button>
      <button autoFocus className="frame-shutter" aria-label="按下快门" disabled={busy}
        onPointerDown={finger} onPointerUp={shutter} onPointerCancel={()=>{shot.current=null}}
        onClick={e=>{if(!e.detail||!['touch','pen'].includes(e.nativeEvent.pointerType))snap()}}><Glyph name="photo" size={26}/></button>
      {!driving&&<button className="frame-secondary" disabled={busy||left===0} onClick={flip}>
        {lens.pair?.toggleCrop?(bust?'全身':'近景'):(selfie?'街景':'自拍')}
      </button>}
    </div>
  </section>
}
