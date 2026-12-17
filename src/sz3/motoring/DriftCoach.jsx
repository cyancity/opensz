// 漂移 QTE（音游式）：定圆时排出画八字的四个按键，按对一步爆一下、响一声，按错抖一下并说原因。
import {useEffect,useRef,useState} from 'react'
import {keys} from '../../drive/input.js'
import {createCoach,stepCoach} from './driftCoach.js'
import './driftCoach.css'

const TOUCH={W:'油门',A:'左',D:'右'}
let audio=null
function chime(freqs,type='triangle',gain=.05){
  try{
    audio||=new (globalThis.AudioContext||globalThis.webkitAudioContext)()
    const t=audio.currentTime
    freqs.forEach((f,i)=>{
      const o=audio.createOscillator(),g=audio.createGain()
      o.type=type;o.frequency.value=f
      g.gain.setValueAtTime(0,t+i*.07);g.gain.linearRampToValueAtTime(gain,t+i*.07+.01);g.gain.exponentialRampToValueAtTime(.0001,t+i*.07+.28)
      o.connect(g).connect(audio.destination);o.start(t+i*.07);o.stop(t+i*.07+.3)
    })
  }catch{ /* 没有音频设备时静默 */ }
}
const NOTES=[659,784,988,1319]

export default function DriftCoach({v,touch}){
  const [p,setP]=useState(null)
  const last=useRef({id:'',hits:0,misses:0})
  useEffect(()=>{
    if(!v||v.kind!=='car')return
    const c=createCoach()
    let raf=0,prev=performance.now()
    const loop=now=>{
      const dt=Math.min(.1,(now-prev)/1000);prev=now
      const steer=v.controls?.steer
      const k={gas:keys.throttle||(v.controls?.throttle||0)>.05,left:keys.left||steer>0,right:keys.right||steer<0}
      const next=v.paused?null:stepCoach(c,v,k,dt)
      const L=last.current
      if(next&&next.hits>L.hits)chime(next.done?[784,988,1319,1568]:[NOTES[Math.min(3,next.step-1)]])
      if(next&&next.misses>L.misses)chime([196,147],'square',.035)
      const id=next?[next.step,next.steps[1].key,Math.round(next.progress*12),next.msg,next.done,next.duty==null?'':Math.round(next.duty*20),next.inside].join('|'):''
      if(next){L.hits=next.hits;L.misses=next.misses}
      if(id!==L.id){L.id=id;setP(next)}
      raf=requestAnimationFrame(loop)
    }
    raf=requestAnimationFrame(loop)
    return()=>cancelAnimationFrame(raf)
  },[v])
  if(!p)return null
  const label=key=>touch&&TOUCH[key]||key
  return <div className="drift-qte" data-done={p.done||undefined} aria-live="polite">
    {p.step===0&&<div className="drift-qte-hold">
      {p.inside?<b className="drift-qte-warn">先松开 {label(p.inside)}，前轮会自己反打</b>:<b>定圆中 · W 按得越久圆越大</b>}
      {p.duty!=null&&<div className="drift-qte-duty" data-ok={p.duty>=.45||undefined}><em style={{width:Math.round(p.duty*100)+'%'}}/>
        <span>油门 {Math.round(p.duty*100)}% · {p.duty<.45?'快收回了':p.duty<.6?'小圆':p.duty<.85?'中圆':'大圆'}</span></div>}
    </div>}
    <div className="drift-qte-title">{p.done?'八字换向 · PERFECT':'画八字'}</div>
    <ol className="drift-qte-track">
      {p.steps.map((s,i)=>{
        const state=i<p.step?'hit':i===p.step?'now':'next'
        return <li key={i+s.key+s.act+(state==='hit'?p.hits:'')} data-state={state}
          style={i===p.step&&i===1?{'--p':p.progress}:undefined}>
          <span className="drift-qte-cap">{label(s.key)}{s.act==='松开'&&<s/>}</span>
          <small>{s.act}</small>
          {state==='hit'&&<i className="drift-qte-burst"/>}
        </li>
      })}
    </ol>
    {p.msg&&<div className="drift-qte-msg" key={p.misses}>{p.msg}</div>}
  </div>
}
