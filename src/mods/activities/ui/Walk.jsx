import React,{useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react'
import {walk} from './runtime.js'
import {action,title} from './guide.js'
import {routeIssue} from './route.js'
import './walk.css'

export {walk}
const useWalk=()=>useSyncExternalStore(walk.subscribe,walk.getState,walk.getState)

function Peers({getPeers}) {
  const [present,set]=useState(false)
  useEffect(()=>{
    function check() {
      try {
        const rows=getPeers?.()
        set(Array.isArray(rows) && rows.some(r=>r?.id!=null && r.online!==false &&
          r.state?.scene==='street' && Number.isFinite(r.state.x) && Number.isFinite(r.state.z)))
      } catch { set(false) }
    }
    check()
    if (!getPeers) return
    const timer=setInterval(check,800)
    return ()=>clearInterval(timer)
  },[getPeers])
  return <p role="status">{present?'有同伴在街头。面向站立的同伴，间隔 0.8 至 2 米按交互。':
    '街头暂无同伴。'}也可以独自打开动作轮盘，做出本站的单人动作。</p>
}

function Itinerary({work,mission,cursor,getPeers}) {
  const steps=work.missions[mission].steps
  const bindings=work.activities.filter(b=>b.mission===mission)
  const b=bindings.find(b=>b.step===cursor)
  return <>
    <div className="aw-stop">
      <div className="aw-kicker">第 {cursor+1} 站 / 共 {steps.length} 站</div>
      <h3>{action(b)}</h3>
      <p>{steps[cursor].text}</p>
      {b?.template==='companion' && <Peers getPeers={getPeers}/>}
      {b?.template==='photo' && <p>到站后打开手机的「拍照」，拍下一张新照片。自拍动作不算快门。</p>}
    </div>
    <ol aria-label="沿途站点">
      {steps.map((point,i)=><li key={i} aria-current={i===cursor?'step':undefined}>
        <span>{i<cursor?'✓':i+1}</span>
        <div><strong>{action(bindings.find(row=>row.step===i))}</strong>
          {i!==cursor && <p>{point.text}</p>}</div>
      </li>)}
    </ol>
  </>
}

export function Walk({onClose,onBack,getPeers,chosen}) {
  const {works,draft,kept,active,notice,saveWarning}=useWalk()
  const [choice,select]=useState(()=>chosen?{id:chosen,mission:0}:null)
  const [confirm,ask]=useState(null)
  const [error,fail]=useState('')
  const body=useRef(null)
  const work=draft?.work || works.find(w=>w.id===choice?.id) || works[0]
  const mission=draft?.mission ?? (work?.id===choice?.id && work.missions[choice.mission]?choice.mission:0)
  const issue=useMemo(()=>work?routeIssue(work,mission):'请先在工坊安装漫游卡',[work,mission])
  const cursor=draft?.completed.length||0
  useEffect(()=>{
    body.current.scrollTop=0
    ask(null)
    fail('')
  },[work,mission,draft,active])
  function start() {
    if (walk.start(work,mission,getPeers)) onClose()
    else fail('漫游卡已变更，请重新选择。')
  }
  return <section className="aw-page" aria-label="工坊漫游">
    <div className="aw-top">
      {onBack && <button type="button" onClick={onBack}>‹ 漫游</button>}
      <h2>工坊漫游</h2>
      <button type="button" aria-label="回到街头" onClick={onClose}>×</button>
    </div>
    <div className="aw-body" ref={body}>
      {chosen&&draft&&draft.work.id!==chosen&&<p role="status">上次的路线还没走完。完成或放弃后，可开始新路线。</p>}
      {notice && <p role="status">{notice}</p>}
      {kept && !active && <p className="aw-kept">✓ 上次走完 · {title(kept.work.missions[kept.mission].title)}</p>}
      {draft?<div className="aw-card">
        <small>{active?'正在漫游':'进度已暂存'} · {title(work.title)}</small>
        <h3>{title(work.missions[mission].title)}</h3>
      </div>:work && <div className="aw-picker">
        <label>漫游卡<select value={work.id} onChange={e=>select({id:e.target.value,mission:0})}>
          {works.map((w,i)=><option key={w.id} value={w.id}>{i+1} · {title(w.title)}</option>)}
        </select></label>
        <label>路线<select value={mission} onChange={e=>select({id:work.id,mission:Number(e.target.value)})}>
          {work.missions.map((m,i)=><option key={i} value={i}>{i+1} · {title(m.title)}</option>)}
        </select></label>
      </div>}
      {issue && <p role="alert">{issue}</p>}
      {work && <Itinerary {...{work,mission,cursor,getPeers}}/>}
      <p>以福田站为起点，跟随街头箭头步行。开始或继续即允许本次读取游戏中的位置、动作、快门结果和同伴姿态。</p>
      <p>按角色保留一条进度与最近完成的路线。卸载对应卡片会清除记录。不保存照片或同伴信息。</p>
      {draft && !active && (confirm===draft?<div className="aw-row">
        <button type="button" onClick={()=>ask(null)}>保留进度</button>
        <button type="button" onClick={()=>walk.discard(draft)}>确认放弃进度</button>
      </div>:<button type="button" onClick={()=>ask(draft)}>放弃进度，换条路线</button>)}
    </div>
    <div className="aw-bottom">
      {(saveWarning || error) && <small role="alert">{error || saveWarning}</small>}
      <div className="aw-row">
        {active && <button type="button" onClick={walk.pause}>暂存退出</button>}
        <button type="button" className="aw-go" disabled={!!issue && !active} onClick={active?onClose:start}>
          {active?'回到街头':draft?'继续漫游':'开始漫游'}
        </button>
      </div>
    </div>
  </section>
}

export function WalkHint({onOpen}) {
  const {hint,draft,active}=useWalk()
  if (!active || !hint || !draft || !onOpen) return null
  const progress=(draft.completed.length+1)+'/'+draft.work.missions[draft.mission].steps.length
  return <button type="button" className="lens aw-hint" data-hud-control="walk"
    aria-label={'打开工坊漫游 · '+progress+' · '+hint.label} onClick={onOpen}>
    <b>{progress}</b><span>{hint.label}</span><strong>{hint.glyph}</strong>
  </button>
}
