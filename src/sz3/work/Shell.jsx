// 场景外壳：开场过场 → 动手干活 → 收工结算，三段统一节奏。
// 开场可点击或按空格 / 回车跳过（前 250ms 防误触），减少动态效果时缩短时长。
import {useEffect,useRef,useState} from 'react'

const reducedMotion=()=>!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const INTRO_MS=2800,OUTRO_MS=1900,GUARD_MS=250

export default function Shell({mod,scene,onDone,onQuit}){
  const reduced=useRef(reducedMotion()).current
  const [phase,setPhase]=useState('intro')
  const [result,setResult]=useState(null)
  const born=useRef(performance.now())
  const meta=mod.meta||{}
  const skip=()=>{if(performance.now()-born.current>GUARD_MS)setPhase(p=>p==='intro'?'work':p)}

  useEffect(()=>{
    if(phase==='intro'){
      const t=setTimeout(()=>setPhase('work'),reduced?900:(meta.introMs||INTRO_MS))
      const key=e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();skip()}}
      addEventListener('keydown',key)
      return()=>{clearTimeout(t);removeEventListener('keydown',key)}
    }
    if(phase==='outro'){
      const t=setTimeout(()=>onDone(result),reduced?700:(meta.outroMs||OUTRO_MS))
      return()=>clearTimeout(t)
    }
  },[phase])

  const finish=(r={})=>{if(phase==='work'){setResult(r);setPhase('outro')}}
  const Intro=mod.Intro,Outro=mod.Outro,Panel=mod.Panel
  return <div className="work-stage" data-phase={phase} data-reduced={reduced||undefined} role="dialog" aria-label={meta.title||'任务'}>
    {phase==='intro'&&<div className="work-intro" onClick={skip}>
      {Intro?<Intro scene={scene} reduced={reduced}/>:<div className="work-card">
        <small>{meta.place}</small><h2>{meta.title}</h2>{(meta.intro||[]).map(l=><p key={l}>{l}</p>)}
      </div>}
      <span className="work-skip">点击或按空格跳过</span>
    </div>}
    {phase==='work'&&<div className="work-body">
      <header className="work-head"><b>{meta.title}</b><span>{meta.place}</span>
        <button onClick={onQuit} aria-label="先不做了">先不做了</button></header>
      <Panel scene={scene} finish={finish} reduced={reduced}/>
    </div>}
    {phase==='outro'&&<div className="work-outro">
      {Outro?<Outro scene={scene} result={result} reduced={reduced}/>:<div className="work-card">
        <h2>{result?.title||meta.done||'完成'}</h2>{result?.note&&<p>{result.note}</p>}
      </div>}
    </div>}
  </div>
}
