import React,{useLayoutEffect,useRef,useState} from 'react'
import {wantsTouch} from '../../touch/input.js'
import {narrative} from './runtime.js'
import {NarrativeHint,useBook,useScene} from './Guidance.jsx'
import {stops} from './route.js'
import Ticket from './Ticket.jsx'
import './narrative.css'

export {narrative,NarrativeHint}

function Action({id,primary=false,...props}){
  return <button type="button" data-nr-action={id} data-primary={primary} {...props}/>
}

function Walk({draft,kept,getPeers,onClose}){
  const i=draft.marks.length,stop=stops[i]
  const {label,glyph,here,reason,nearby}=useScene(i,getPeers)
  const [reply,say]=useState('')
  function verify(j){
    if(!narrative.answer(draft,j))say(j!==stop.correct?stop.retry:'位置有变化，站稳再核验。')
  }
  function choose(place){
    if(!narrative.finish(draft,place))say(place==='exitD'?'请站稳再交给她。':
      '她在站牌下等，展馆只是出发的地方。再看一眼路书的最后一行。')
  }
  if(!stop)return <>
    <blockquote>“电话终于通了。她说看见我卷的海报了！我跟她说，在哪儿等？”</blockquote>
    <p>把路书递给游客，圈出她们约好的地方。</p>
    <p className="nr-note">班次和进站情况要看现场信息，别让她们赶着跑。</p>
    {reason?<Action primary id="street" onClick={onClose}>{reason} · 回街头</Action>:<>
      <Action id="gate" onClick={()=>choose('expo')}>回展馆，在北门台阶等</Action>
      <Action id="meet" onClick={()=>choose('exitD')}>在会展中心站 D 口碰面</Action>
      {kept&&<small>交出后，这张小票会替换上一次留念。</small>}
      <p role="status">{reply}</p>
    </>}
  </>
  return <>
    <blockquote>“{stop.line}”</blockquote>
    <strong className="nr-note">{stop.name}　{glyph} {label}</strong>
    <p>{here?stop.aim:stop.cue}</p>
    <Action primary id="street" onClick={onClose}>{here?'回街头拍照':'回到街头'}</Action>
    {here?<div className="nr-check">
      <small>也可用文字核验 · 两种方式任选其一</small>
      <strong>{stop.question}</strong>
      {stop.answers.map((answer,j)=><Action id={'answer-'+j} key={answer} onClick={()=>verify(j)}>{answer}</Action>)}
      <p role="status">{reply}</p>
    </div>:<small>方位和距离按直线估算，请自行选路。到达后也可打开路书用文字核验。</small>}
    {nearby&&<small>身旁有人同行。可以一起猜，答案由你来选。</small>}
    <small>{wantsTouch()?'拖动街景找地标，点「拍照」。点提示条翻开路书。':
      '转动街景镜头，按 ] 拍照，按 [ 翻开路书。'}</small>
  </>
}

function Cover({draft,kept,onClose}){
  const [confirm,setConfirm]=useState(false)
  const kind=draft?'草稿':'小票'
  return <>
    {kept?<><blockquote>“她也把海报举起来了。两卷纸，隔着人群点了个头。”</blockquote>
      <p>两个第一次来深圳的人，终于站到同一块牌子下。她们把纸条夹进画册，打算一起去看站内公告。</p>
    </>:<>
      <blockquote>“今天最后一班车，还赶得上吗？我跟姐姐走散了。她只发来一句，‘会展中心，D 字底下见。’”</blockquote>
      <p>先帮抱着海报的游客认路。会展北广场、皇庭南门、站口立牌，给她记下三个能抬头认出来的路标。</p>
      <p className="nr-note">每处到场后拍下地标，或用文字辨方向。一个人就能完成，好友可以旁观。</p>
      <small>虚构故事，无倒计时。仅用游戏镜头判断构图，不留照片。站口按游戏场景绘制，不提供实际班次或导航。</small>
    </>}
    {draft&&<strong>已记 {draft.marks.length} 处 · {stops[draft.marks.length]?.name||'选见面处'}</strong>}
    <Action primary id="start" onClick={narrative.start}>{draft?'接着记':kept?'再走一次':'接过展会手册'}</Action>
    {kept&&<Action id="street" onClick={onClose}>回到街头</Action>}
    {(draft||kept)&&(confirm?<div className="nr-row">
      <Action id="cancel" onClick={()=>setConfirm(false)}>保留</Action>
      <Action id="erase" onClick={()=>{
        narrative.erase(draft?'draft':'kept',draft||kept)
        setConfirm(false)
      }}>确认删除{kind}</Action>
    </div>:<Action id="remove" onClick={()=>setConfirm(true)}>删除本机{kind}</Action>)}
  </>
}

export function Narrative({onBack,onClose,getPeers}){
  const {active,draft,kept,temporary,changed}=useBook()
  const i=active?draft.marks.length:-1
  const title=active?(stops[i]?.subject??'圈出见面处'):kept?'两卷海报':'会展散场最后一班车'
  const panel=useRef(null),heading=useRef(null)
  useLayoutEffect(()=>{
    panel.current.scrollTop=0
    heading.current.focus({preventScroll:true})
  },[title])
  return <section className="nr-book" ref={panel} aria-label="会展散场最后一班车" data-nr-step={i}>
    <div className="nr-row">
      <div><small>{active?'临时路书 · '+(i+1)+' / 4':'福田 · 散场手记'}</small>
        <h2 tabIndex={-1} ref={heading}>{title}</h2></div>
      {onBack&&<Action id="back" onClick={onBack}>漫游</Action>}
      <Action id="close" aria-label="回到街头" onClick={onClose}>×</Action>
    </div>
    {changed&&<p role="status">另一页已改动路书，已读入最新一份。</p>}
    <div className="nr-content">
      <Ticket marks={(active?draft:kept||draft)?.marks} sealed={!active&&!!kept}/>
      <div className="nr-copy">
        {active?<Walk key={i} {...{draft,kept,getPeers,onClose}}/>:
          <Cover key={draft?'draft':kept?'kept':'new'} {...{draft,kept,onClose}}/>}
      </div>
    </div>
    <div className="nr-row">
      <small>{temporary?'无法存档，仅本页保留。':'仅保存在本机当前角色。'}</small>
      {active&&<Action id="pause" onClick={narrative.pause}>暂存退出</Action>}
    </div>
  </section>
}
export default Narrative
