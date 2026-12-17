import {useEffect, useRef, useState} from 'react'
import {channels, exercises, tolerance} from '../../../life/exercise/rules.js'
import Studio, {Frame} from './Studio.jsx'
import {jobs} from './jobs.js'
import './studio.css'

export const meta={title:'摄影工作室',place:'深圳 · 商业摄影',introMs:2600}
const titles={catalog:'会展新品图册',retainer:'连锁门店全季视觉'}

function Slate({scene,reduced,result}){
  const job=jobs[scene.id][scene.index]
  return <div className={`st-slate ${!result&&!reduced?'st-open':''}`}>
    <Studio prop={job.prop} progress={result?3:0}/>
    <div>
      <small>{result?'✓ 已交接':scene.step.name}　/　{titles[scene.id]}</small>
      <h2>{result?.title||scene.step.title}</h2>
      <p>{result?.note||job.tasks[0].title}</p>
    </div>
  </div>
}
export function Intro(props){ return <Slate {...props}/> }
export function Outro(props){ return <Slate {...props}/> }

function useSound(){
  const audio=useRef(null)
  useEffect(()=>()=>{audio.current?.close().catch(()=>{})},[])
  return (kind)=>{
    try{
      const ctx=audio.current??=new (window.AudioContext||window.webkitAudioContext)()
      if(ctx.state==='suspended')ctx.resume().catch(()=>{})
      const notes=kind==='wrong'?[210,145]:kind==='done'?[523,659,784]:[585]
      notes.forEach((hz,i)=>{
        const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime+i*.075
        osc.frequency.value=hz
        gain.gain.setValueAtTime(.0001,t)
        gain.gain.exponentialRampToValueAtTime(.036,t+.008)
        gain.gain.exponentialRampToValueAtTime(.0001,t+.14)
        osc.connect(gain).connect(ctx.destination)
        osc.start(t)
        osc.stop(t+.15)
      })
    }catch{ /* 没有音频设备时仍可完成工作单 */ }
  }
}

function Proof({pass,miss,tap}){
  const [values,setValues]=useState({r:0,g:0,b:0})
  const {samples,diff,hint,pass:ready}=exercises['catalog:2'].review(values)
  const swatch=arr=>({backgroundColor:'rgb('+arr.join(',')+')'})
  return <div className="st-proof">
    <div className="st-compare">
      <span style={swatch(samples.map(s=>s.value))}>小样</span>
      <span style={swatch(channels.map(c=>c.target))}>标准</span>
    </div>
    {channels.map(({key,name,target},i)=>{
      const adjust=n=>{
        tap()
        setValues({...values,[key]:values[key]+n})
      }
      return <div className="st-channel" key={key}>
        <b>{name}</b>
        <button aria-label={name+'减十'} disabled={values[key]<=-60} onClick={()=>adjust(-10)}>−</button>
        <strong>{samples[i].value}</strong>
        <button aria-label={name+'加十'} disabled={values[key]>=(key==='b'?120:60)} onClick={()=>adjust(10)}>＋</button>
        <span>目标 {target}</span>
      </div>
    })}
    <button className="st-print" onClick={()=>ready?pass():miss(-1,hint)}>复打小样　·　色差 {diff} / {tolerance}</button>
  </div>
}

function Workbench({scene,job,round,pass,sound,onError,last}){
  const final=round===job.tasks.length
  const task=final?{title:'回复客户',clue:scene.step.brief,items:scene.step.choices,targets:[scene.step.correct],error:job.hint}:job.tasks[round]
  const [picked,setPicked]=useState([])
  const [error,setError]=useState(null)
  const miss=(i,message)=>{
    setError({i,message})
    sound('wrong')
    onError()
  }
  const tap=()=>{setError(null);sound('tap')}
  function pick(i){
    if(task.ordered?task.targets[picked.length]!==i:!task.targets.includes(i))return miss(i,task.error)
    if(picked.length+1===task.targets.length)return pass(task.ok)
    setPicked([...picked,i])
    tap()
  }
  const subtotal=task.amounts&&picked.reduce((sum,i)=>sum+task.amounts[i],0)
  return <section className="st-board">
    <div className="st-tag">{final?'客户确认':task.color?'数码打样':task.ordered?'依次点选':'点选全部符合项'}
      {!final&&!task.color&&<strong>{picked.length} / {task.targets.length}</strong>}
    </div>
    <h3>{task.title}</h3>
    <p>{task.clue}</p>
    {task.color?<Proof pass={()=>pass(task.ok)} miss={miss} tap={tap}/>:
      <div className={final?'st-grid st-answer':'st-grid'}>
        {task.items.map((item,i)=>{
          const [label,detail]=item.split('|')
          const rank=picked.indexOf(i)
          return <button key={i} disabled={rank>=0} data-bad={error?.i===i||undefined} onClick={()=>pick(i)}>
            {task.people&&<Frame person={task.people[i]}/>}
            <span>
              {final&&<b>{'ABC'[i]}</b>}
              {rank>=0&&<b>{task.ordered?rank+1:'✓'}</b>}
              {label}
            </span>
            {detail&&<small>{detail}</small>}
          </button>
        })}
      </div>}
    <div className="st-status" role="status" data-error={!!error}>
      {error?'再看一下 · '+error.message:
        picked.length?task.amounts?'已入账 ¥'+subtotal.toLocaleString('zh-CN'):
          '✓ '+picked.map(i=>task.items[i].split('|')[0]).join(' → '):
          last?'✓ '+last:'按工作单操作，点错可以重试。'}
    </div>
  </section>
}

export function Panel({scene,finish}){
  const job=jobs[scene.id][scene.index]
  const [round,setRound]=useState(0)
  const [last,setLast]=useState('')
  const [clean,setClean]=useState(true)
  const sound=useSound()
  function pass(note){
    sound('done')
    if(round===job.tasks.length){
      finish({title:scene.step.title+' · 完成',note:job.done,bonus:clean?5:0})
      return
    }
    setLast(note)
    setRound(round+1)
  }
  return <div className="st-panel">
    <aside className="st-room">
      <div className="st-heading">
        <small>{titles[scene.id]}　{scene.index+1} / {jobs[scene.id].length}</small>
        <h2>{scene.step.title}</h2>
      </div>
      <Studio prop={job.prop} progress={round}/>
      <div className="st-steps">
        {['现场操作','复核处理','客户确认'].map((title,i)=><span key={i} data-active={i<=round}>
          {i<round?'✓':'0'+(i+1)} {title}
        </span>)}
      </div>
    </aside>
    <Workbench key={round} {...{scene,job,round,pass,sound,last}} onError={()=>setClean(false)}/>
  </div>
}
