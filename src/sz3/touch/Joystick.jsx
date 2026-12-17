import {useLayoutEffect,useRef} from 'react'
import {moveStick,steerTouch,touch,turnButton} from './input.js'
import {placeStick} from './layout.js'
import {watchMotion} from './motion.js'
import {setTouchSettings} from './preferences.js'
import TouchButton from './TouchButton.jsx'

function Stick({layout,driving,riding,settings,stopRunning,photo}){
  const {zone,pad,portrait}=layout
  const stick=useRef(null)
  const owner=useRef(null)
  const horizontal=portrait&&driving
  const fixed=settings.stick==='fixed'
  function drag(e){
    const center=owner.current
    if(!center||center.id!==e.pointerId)return
    const x=(e.clientX-center.x)/center.r
    const y=driving?0:(e.clientY-center.y)/center.r
    const length=Math.max(1,Math.hypot(x,y))
    const el=stick.current
    el.style.setProperty('--dx',x*center.r/length+'px')
    el.style.setProperty('--dy',y*center.r/length+'px')
    moveStick(x,-y,driving,settings.sensitivity)
    if(photo)touch.run=false
    if(touch.run)el.dataset.sprint='1'
    else delete el.dataset.sprint
  }
  function start(e){
    if(owner.current||e.button!==0)return
    e.preventDefault()
    e.stopPropagation()
    if(!driving)stopRunning()
    const el=stick.current,field=e.currentTarget,box=field.getBoundingClientRect()
    const pos=placeStick(zone,pad,e.clientX-box.left,box.bottom-e.clientY,fixed)
    // A thumb right on the edge still starts neutral. Only the artwork is
    // clamped. A fixed pad deliberately measures from its resting centre.
    owner.current={id:e.pointerId,x:fixed?box.left+pos.left+pos.width/2:e.clientX,
      y:fixed?box.bottom-pos.bottom-pos.height/2:e.clientY,r:pad.width*(horizontal ? .36 : .31)}
    try{field.setPointerCapture(e.pointerId)}catch{/* Pointer cancelled. */}
    el.dataset.ptr=String(e.pointerId)
    el.style.left=pos.left+'px'
    el.style.bottom=pos.bottom+'px'
    drag(e)
  }
  function release(e){
    if(!owner.current||owner.current.id!==e.pointerId)return
    owner.current=null
    if(driving)steerTouch(0,false,1,e.type!=='pointerup')
    else moveStick(0,0,false)
    const el=stick.current
    if(!el)return
    el.style.left=pad.left+'px'
    el.style.bottom=pad.bottom+'px'
    el.style.removeProperty('--dx')
    el.style.removeProperty('--dy')
    delete el.dataset.ptr
    delete el.dataset.sprint
  }
  useLayoutEffect(()=>{
    const stop=()=>{
      const id=owner.current?.id
      if(id==null)return
      const field=stick.current?.parentElement
      release({pointerId:id})
      if(field?.hasPointerCapture?.(id))field.releasePointerCapture(id)
    }
    window.addEventListener('sz-npc-opened',stop)
    window.addEventListener('sz-controls-release',stop)
    window.addEventListener('blur',stop)
    return ()=>{
      window.removeEventListener('sz-npc-opened',stop)
      window.removeEventListener('sz-controls-release',stop)
      window.removeEventListener('blur',stop)
      stop()
    }
  },[pad.left,pad.bottom])
  return <div className="sz-touch-zone" style={zone} data-fixed={fixed}
    onPointerDown={start} onPointerMove={drag} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    <div className="sz-touch-stick" style={pad} ref={stick} data-bar={horizontal}
      role="group" aria-label={photo?'拍照挪步摇杆':riding?'骑行摇杆，上推前进，左右转向，下拉退车，推到外圈冲刺':driving?'驾驶方向摇杆':'移动摇杆，推到外圈奔跑'}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M13 45L8 50L13 55M87 45L92 50L87 55"/>
        {!driving&&<path d="M45 87L50 92L55 87M45 12L50 7L55 12M45 17L50 12L55 17"/>}
      </svg>
      {!horizontal&&<span>{photo?'挪步':riding?'骑行':driving?'转向':'奔跑'}</span>}
      <i/>
    </div>
  </div>
}

function Tilt({layout,settings,notify}){
  const sensor=useRef(null)
  useLayoutEffect(()=>{
    const input=watchMotion((v,active)=>steerTouch(v,active,settings.sensitivity),()=>{
      setTouchSettings({steer:'stick'})
      notify('未收到重力感应数据，已切回摇杆转向')
    })
    sensor.current=input
    return ()=>input.dispose()
  },[settings.sensitivity])
  const {zone,pad}=layout
  const rect={width:56,height:56,bottom:pad.bottom,left:zone.left+pad.left+pad.width/2-28}
  return <div className="sz-touch-actions"><TouchButton slot="centre" rect={rect} icon="centre"
    label="回正" description="以当前手机角度校准转向" onTap={()=>{sensor.current?.reset();notify('已将当前角度设为直行')}}/></div>
}

function DirectionKeys({layout,settings}){
  const {assist,turns}=layout
  return <div className={assist?'sz-touch-halves':'sz-touch-actions'}>
    {[-1,1].map(n=>{
      const icon=n===1?'right':'left'
      return <TouchButton key={n} slot={'turn-'+icon} icon={icon} label={n===1?'右转':'左转'}
        description={assist?'点按起步，按住转向。刹停后再点方向继续':undefined}
        rect={turns[icon]} onHold={(held,cancelled)=>turnButton(n,held,settings.sensitivity,cancelled)}/>
    })}
  </div>
}

export default function Joystick(props){
  const {driving,settings,layout}=props
  if(driving&&(layout.assist||settings.steer==='buttons'))return <DirectionKeys {...props}/>
  if(driving&&settings.steer==='tilt')return <Tilt {...props}/>
  return <Stick {...props}/>
}
