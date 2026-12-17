import {useLayoutEffect,useRef,useState} from 'react'
import {gesturePose} from '../../avatar/gestures.js'
import {visitPedestriansIn} from '../../avatar/crowdMotion.js'
import {getPeers} from '../../stories/bridge.js'
import {getTouchSettings} from '../../touch/preferences.js'
import {reliableTap} from '../../touch/reliableTap.js'
import {benchPair,clearAngle,benchPrompt,roomToStack} from './benchPair.js'
import {benchView,watchBenchInput} from './benchView.js'
import './bench.css'

const busy='.sz-guide-tip,.szhud-toast:not([hidden]),.sz-quick-pinned,.sz-quick-projecting,dialog[open],[aria-modal="true"]'

function canStack(){
  const pad=document.querySelector('.sz-touch[data-mode="walk"][data-portrait="true"] .sz-touch-actions')
  const seat=pad?.querySelector('[data-slot="seat"]')
  return !!seat&&roomToStack(seat.offsetTop,seat.offsetHeight,!!pad.querySelector('[data-slot="car"]'))
}

export function BenchCue({active,free,enter,quiet}){
  const [display,show]=useState(0)
  const [stack,setStack]=useState(false)
  const latest=useRef(),refresh=useRef(),prompt=useRef()
  if(!prompt.current)prompt.current=benchPrompt()
  useLayoutEffect(()=>{
    latest.current={active,free,quiet}
    refresh.current?.()
  },[active,quiet])
  useLayoutEffect(()=>{
    let timer,unwatch,wasActive=false
    function poll(){
      window.clearTimeout(timer)
      if(gesturePose.id!=='sit'||gesturePose.seat?.kind!=='bench'){
        unwatch?.();unwatch=null
        benchView.shot=null
        wasActive=false
        prompt.current.update(0,false)
        show(0)
        return
      }
      // No standing/walking timer, global keyboard binding or peer history.
      unwatch??=watchBenchInput(window)
      timer=window.setTimeout(poll,160)
      const current=latest.current
      const pair=!document.hidden&&current.free()?benchPair(gesturePose,getPeers()):null
      if(!pair||!current.active)benchView.shot=null
      else if(!wasActive){
        const angle=clearAngle(pair,visitPedestriansIn)
        benchView.shot={...pair,angle}
      }else if(benchView.shot&&benchView.shot.seat===pair.seat){
        // Leave a stable angle in place, even when pedestrians cross later.
        Object.assign(benchView.shot,pair)
      }
      wasActive=current.active
      const settings=getTouchSettings()
      const ready=pair&&!current.active&&!current.quiet&&!benchView.manual&&
        settings.onboarding&&settings.contextTips&&!document.querySelector(busy)
      const hint=prompt.current.update(performance.now(),ready)
      setStack(!!pair&&canStack())
      show(hint?2:pair?1:0)
    }
    refresh.current=poll
    window.addEventListener('sz-gesture-selected',poll)
    poll()
    return ()=>{
      refresh.current=null
      window.clearTimeout(timer)
      window.removeEventListener('sz-gesture-selected',poll)
      unwatch?.()
      benchView.shot=null
    }
  },[])
  function dismiss(){
    prompt.current.dismiss()
    refresh.current?.()
  }
  if(!display)return null
  return <>
    <span hidden data-bench-pair="true" data-bench-stack={stack||undefined}/>
    {display===2&&!active&&!quiet&&<div className="sz-bench-cue" data-hud-control="bench">
      <button type="button" ref={reliableTap} data-bench-enter="" onClick={()=>{
        if(free()&&benchPair(gesturePose,getPeers())&&!benchView.manual)enter()
        dismiss()
      }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <path d="M2 8V4h5m10 0h5v4M2 16v4h5m10 0h5v-4M5 16c.5-4 5-4 6-2m1 2c.5-4 6.5-4 7 0"/>
          <circle cx="8.5" cy="9.5" r="2"/><circle cx="15.5" cy="9.5" r="2"/>
        </svg>
        并排看风景
      </button>
      <button type="button" ref={reliableTap} aria-label="关闭同坐提示" onClick={dismiss}>×</button>
    </div>}
  </>
}
