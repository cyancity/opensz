import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {isPaused,onPauseChange} from '../../screen/pause.js'
import {createPlayer} from './player.js'

const blank = {phase:'idle',time:0,mode:'',played:false}
export function usePreview(plan) {
  const device = useMemo(()=>createPlayer(),[])
  const [state,update] = useState(blank)
  const timer = useRef(), run = useRef(0)
  const stop = () => {
    run.current++
    clearInterval(timer.current)
    device.stop()
  }
  const pause = () => {
    stop()
    update(s=>s.phase==='loading' || s.phase==='playing' ? {...s,phase:'paused'} : s)
  }
  useLayoutEffect(()=>{
    update(blank)
    return stop
  },[plan])
  useEffect(()=>{
    const off=onPauseChange(hidden=>{if(hidden)pause()})
    return ()=>{off();device.dispose()}
  },[device])
  async function toggle() {
    if (isPaused()) return
    if (state.phase === 'playing' || state.phase === 'loading') return pause()
    stop()
    const seq = run.current
    const time = state.phase === 'paused' ? state.time : 0
    update(prev=>({...prev,time,phase:'loading'}))
    const mode = await device.play(plan,time)
    if (run.current !== seq || isPaused() || mode === 'stopped') return
    const started = performance.now()
    update({phase:'playing',time,mode,played:true})
    const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    timer.current = setInterval(()=>{
      if (seq !== run.current) return
      const t = time + (performance.now()-started)/1000
      if (t >= plan.duration) {
        stop()
        update({phase:'done',time:plan.duration,mode,played:true})
      } else update({phase:'playing',time:t,mode,played:true})
    },reduce?225:80)
  }
  return {...state,toggle}
}
