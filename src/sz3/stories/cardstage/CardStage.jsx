import React,{useLayoutEffect,useRef,useState} from 'react'
import {cardStage} from './runtime.js'
import {usePaper,CardStageHint} from './Guidance.jsx'
import {Movie,Thumbnail} from './PaperView.jsx'
import {Workshop} from './Workshop.jsx'
import {titles,chapters,titleOf,progress,captions,example} from './story.js'
import './cardstage.css'

export {cardStage,CardStageHint}
const stepNames=['领件','折纸','后排','合拢','纸景','灯位','纸人','收光']
const labels={draft:'草稿',kept:'演出',sceneCard:'纸景'}
function Remove({memo,kind}){
  const [selected,ask]=useState(null)
  const name=labels[kind]
  return memo&&(selected===memo?
    <div className="cs-row cs-safe">
      <button type="button" onClick={()=>ask(null)}>保留{name}</button>
      <button type="button" data-cs-delete={kind} onClick={()=>{cardStage.erase(kind,memo);ask(null)}}>确认删除{name}</button>
    </div>:<button type="button" data-cs-remove={kind} onClick={()=>ask(memo)}>删除{name}</button>)
}

function Shelf({state,autoTail,onStart,onClose}){
  const {kept,draft,sceneCard,conflict}=state
  return <>
    <Movie take={kept||example} autoTail={!!kept&&autoTail===kept}/>
    <div className="cs-detail">
      {kept?<div className="cs-quote">
        <small>{kept.origin==='sample'?'展馆纸样':'我的纸景'} · {titleOf(kept)}</small>
        <p>{captions[kept.direction]}</p>
      </div>:<>
        <div className="cs-quote">
          <small>会务组 · 罗佩珊的留言</small>
          <p>展会散了。能用两张旧展板，给最后一批观众演一场吗？</p>
        </div>
        <p>从会展中心北门出发，在台阶前搭景，向东试灯。带走一场 15 秒的纸上小戏。</p>
        <small>画面为示例 · 可以单人完成，同伴的动作能给你灵感。</small>
      </>}
      {sceneCard&&<div className="cs-stored">
        <Thumbnail take={sceneCard}/>
        <p>我的纸景<small>{sceneCard.roof.slot?'右檐 · 左阶':'左檐 · 右阶'} · 已留下</small></p>
      </div>}
      {conflict?<div className="cs-advice">
        <p>同角色的另一页更新了纸剧场，这里先只预览。确认后接着用最新版。</p>
        <button type="button" data-cs-action="refresh" onClick={cardStage.refresh}>查看最新版</button>
      </div>:<>
        {draft&&<div className="cs-site">
          <strong>接上次 · {titles[draft.stage]}</strong><p>{progress(draft)}</p>
        </div>}
        <div className="cs-row cs-actions">
          {kept&&<button type="button" onClick={onClose}>回到街头</button>}
          <button type="button" data-cs-action="start" className="cs-primary"
            onClick={()=>onStart('collect')}>{draft?'继续这一场':kept?'重新折一场':'从领展板开始'}</button>
        </div>
        {!draft&&<div className="cs-controls">
          {sceneCard&&<button type="button" data-cs-action="own" onClick={()=>onStart('own')}>用我的纸景试灯</button>}
          <button type="button" data-cs-action="sample" onClick={()=>onStart('sample')}>用示例纸样试灯 · 约 2–4 分钟</button>
        </div>}
        {(draft||kept||sceneCard)&&<div className="cs-row cs-quiet cs-remove">
          {Object.keys(labels).map(key=><Remove memo={state[key]} key={key} kind={key}/>)}
        </div>}
      </>}
    </div>
  </>
}

export function CardStage({onClose,onBack,getPeers}){
  const state=usePaper()
  const {active,draft,kept,sceneCard,temporary}=state
  const stage=active?draft.stage:kept?'kept':'cover'
  const [autoTail,after]=useState(null)
  const section=useRef(null),body=useRef(null)
  useLayoutEffect(()=>{
    if(section.current)section.current.scrollTop=0
    if(body.current)body.current.scrollTop=0
  },[stage])
  const index=chapters.indexOf(stage)
  const part=index<5?'折城':'灯影'
  return <section ref={section} className="cardstage" data-cs-stage={stage} aria-label="会展中心纸剧场">
    <div className="cs-header">
      <div>
        <span className="cs-tag">福田纸剧场 · {active?part+' / '+stepNames[index]:kept?'本机回放':'约 4–8 分钟'}</span>
        <h2>{titles[stage]}</h2>
      </div>
      {onBack&&<button type="button" className="cs-back" onClick={onBack}>漫游</button>}
      <button type="button" className="cs-close" onClick={onClose} aria-label="回到街头">×</button>
    </div>
    {active&&<div className="cs-chapters">
      {chapters.map((key,i)=><span key={key} data-lit={i<=index&&(draft.origin!=='sample'||i>=5)}
        aria-current={stage===key?'step':undefined}>{stepNames[i]}</span>)}
    </div>}
    <div ref={body} className="cs-body">
      {active?<Workshop key={draft.attempt} draft={draft} kept={kept} sceneCard={sceneCard}
        getPeers={getPeers} onKept={after} onClose={onClose}/>:
        <Shelf state={state} autoTail={autoTail} onStart={source=>{after(null);cardStage.start(source)}} onClose={onClose}/>}
    </div>
    <footer className="cs-foot">
      <small role="status">{temporary?'存储不可用，仅本页保留。':active?
        (draft.origin==='sample'?'示例纸样 · 只记录灯影段':'每一步按角色留在本机。'):'只在本机留存 · 静音可玩'}</small>
      {active&&<button type="button" data-cs-action="pause" onClick={cardStage.pause}>先收好</button>}
    </footer>
  </section>
}
export default CardStage
