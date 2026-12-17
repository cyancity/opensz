import {useLayoutEffect,useRef} from 'react'
import {reliableTap} from './reliableTap.js'
import {buttonReleases,hold,tap} from './input.js'
import {vibrateTouch} from './preferences.js'
import {beginGasSlide} from './gasSlide.js'

const icons={
  view:'M2 12Q6 5 12 5T22 12Q18 19 12 19T2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
  jump:'M6 9L12 3L18 9M12 3V16M4 18V21H20V18',
  bike:'M9 16A4 4 0 1 1 1 16A4 4 0 1 1 9 16M23 16A4 4 0 1 1 15 16A4 4 0 1 1 23 16M5 16L9 9H16L12 16H5M12 16L8 6H6M8 6H11M19 16L15 5H18',
  lift:'M9 17A3.5 3.5 0 1 1 2 17A3.5 3.5 0 1 1 9 17M22 10A3.5 3.5 0 1 1 15 10A3.5 3.5 0 1 1 22 10M5.5 17L12 13L13 6L18.5 10M12 13L6 10M3 7L7 3L11 7M7 3V7',
  sprint:'M2 7H10M1 12H7M3 17H10M10 8L14 12L10 16M15 5L22 12L15 19',
  car:'M4 10L6 5H18L20 10M4 10H20L22 14V18H2V14ZM6 14H8M16 14H18M5 18V20M19 18V20',
  talk:'M20 4H4Q2 4 2 6V15Q2 17 4 17H7V21L12 17H20Q22 17 22 15V6Q22 4 20 4ZM7 10V11M12 10V11M17 10V11',
  seat:'M4 8H20V13H4ZM3 16H21M6 16V20M18 16V20M7 8V5M17 8V5',
  exit:'M10 4H4V20H10M9 12H22M17 7L22 12L17 17',
  use:'M8 14V5A1.7 1.7 0 0 1 11.4 5V11M11.4 10Q13 8 14.6 10V12M14.6 11Q16 9 17.6 11V13M17.6 12Q21 11 21 15L20 19L18 22H10L4 15Q3 12 6 13L8 15',
  gas:'M5 17L12 10L19 17M5 10L12 3L19 10M6 21H18',
  gasPull:'M4.5 19V5M1 9L4.5 5L8 9M23 12A6.8 6.8 0 1 1 9.4 12A6.8 6.8 0 1 1 23 12M15 15V9H17A2 2 0 0 1 17 13H15',
  brake:'M5 7L12 14L19 7M6 19H18',
  park:'M10 16V8H13A2.5 2.5 0 1 1 13 13H10M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12',
  horn:'M3 9H8L16 4V20L8 15H3ZM19 9Q22 12 19 15M7 15L9 20',
  gesture:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M8 10V9M16 10V9M8 14Q12 19 16 14',
  run:'M15 4A1.6 1.6 0 1 1 18.2 4A1.6 1.6 0 1 1 15 4M5 10L9 7L14 8L17 12H21M13 9L10 14L15 16L14 22M9 16L7 19H3',
  slide:'M13 5A2 2 0 1 1 17 5A2 2 0 1 1 13 5M20 12L15 9L10 15H6L3 18M10 15L15 18H20M3 21H22',
  leanLeft:'M5 13L9 9L13 13M9 9L8 17L14 21M6 5A2 2 0 1 1 10 5A2 2 0 1 1 6 5M18 5V21',
  leanRight:'M19 13L15 9L11 13M15 9L16 17L10 21M18 5A2 2 0 1 1 14 5A2 2 0 1 1 18 5M6 5V21',
  left:'M15 5L8 12L15 19',right:'M9 5L16 12L9 19',
  stop:'M5 5H19V19H5Z',back:'M10 4L3 11L10 18M4 11H14Q20 11 20 18',
  centre:'M5 12A7 7 0 1 1 19 12A7 7 0 1 1 5 12M12 1V7M12 17V23M1 12H7M17 12H23'
}

// One owning pointer per button. A hold finishes on capture loss as well as up.
// Actions opening dialogs wait for click to avoid tapping through the backdrop.
export default function TouchButton({label,icon,code,slot,rect,accent,place,disabled,pressed,
  description,holdKey,onHold,onTap,onLong,pulse,main,gasSlide}){
  const timeout=useRef(0),pointer=useRef(null),element=useRef(null)
  const touchEnd=useRef(false)
  const held=onHold||holdKey
  useLayoutEffect(()=>{
    if(held)return
    const el=element.current
    // reliableTap calls click() synchronously with detail 0, just like AT.
    // Bracket its listener on the button itself, independent of bubbling.
    const begin=()=>{touchEnd.current=true}
    const finish=()=>{touchEnd.current=false}
    el.addEventListener('touchend',begin,{passive:true})
    const detach=reliableTap(el)
    el.addEventListener('touchend',finish,{passive:true})
    return ()=>{
      el.removeEventListener('touchend',begin)
      detach()
      el.removeEventListener('touchend',finish)
      finish()
    }
  },[!!held])
  const send=(down,cancelled)=>onHold?onHold(down,cancelled):hold(code,slot,down,cancelled)
  const press=()=>onTap?onTap():tap(code)
  const down=e=>{
    const el=e.currentTarget
    if(e.button!==0||el.dataset.ptr||disabled)return
    if(!held)pointer.current={id:e.pointerId,long:false,ready:false}
    e.stopPropagation()
    if(held)e.preventDefault()
    try{el.setPointerCapture(e.pointerId)}catch{/* Synthetic events have no capture. */}
    el.dataset.ptr=String(e.pointerId)
    if(held){
      if(gasSlide)pointer.current=beginGasSlide(e,rect.width,gasSlide,cancel)
      send(true)
    }
    if(onLong)timeout.current=setTimeout(()=>{
      if(pointer.current)pointer.current.long=true
      onLong()
      vibrateTouch(18)
    },420)
  }
  const move=e=>pointer.current?.move?.(e)
  const releases=buttonReleases(cancelled=>{
    clearTimeout(timeout.current)
    if(held){
      pointer.current?.end?.(cancelled)
      pointer.current=null
      send(false,cancelled)
    }
    else if(pointer.current)pointer.current.ready=!cancelled&&!pointer.current.long
  })
  const {onPointerUp:up,onPointerCancel:cancel}=releases
  useLayoutEffect(()=>{
    const el=element.current
    return ()=>{
      clearTimeout(timeout.current)
      if(el?.dataset.ptr)cancel({currentTarget:el,pointerId:el.dataset.ptr})
      pointer.current=null
    }
  },[code,slot])
  function keyboard(e){
    if(e.code!=='Enter'&&e.code!=='Space')return
    if(!held)return
    e.preventDefault()
    e.stopPropagation()
    if(e.repeat)return
    if(e.type==='keydown'&&!e.currentTarget.dataset.ptr){
      e.currentTarget.dataset.ptr='keyboard'
      send(true)
    }else if(e.type==='keyup')up({currentTarget:e.currentTarget,pointerId:'keyboard'})
  }
  function click(e){
    if(disabled)return
    if(!held){
      const owner=pointer.current
      if(owner&&(touchEnd.current||e.detail>0)){
        const id=touchEnd.current?undefined:e.nativeEvent?.pointerId
        if(!owner.ready||(id>0&&id!==owner.id))return
        owner.ready=false
      }
      press()
    }else if(e.detail===0&&!e.currentTarget.dataset.ptr){
      const el=e.currentTarget
      el.dataset.ptr='access'
      send(true)
      timeout.current=setTimeout(()=>up({currentTarget:el,pointerId:'access'}),130)
    }
  }
  return <button ref={element} type="button" aria-label={label} aria-description={description||place}
    aria-pressed={pressed} data-place={place} data-key={code} data-slot={slot} data-accent={accent||undefined}
    data-main={main||undefined} data-pulse={pulse||undefined} data-long={!!onLong||undefined}
    data-gas-slide={gasSlide?'ready':undefined}
    onPointerMove={gasSlide?move:undefined}
    disabled={disabled} style={rect} onPointerDown={down} {...releases}
    onClick={click} onKeyDown={keyboard} onKeyUp={keyboard}
    onBlur={e=>cancel({currentTarget:e.currentTarget,pointerId:'keyboard'})}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[gasSlide?'gasPull':icon]}/></svg>
    <span>{place||label}</span>
  </button>
}
