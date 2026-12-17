import React,{useLayoutEffect,useMemo,useRef,useState} from 'react'
import {chapters} from './notebook.js'
import {sites} from './sites.js'
import {readScene,soundWalk} from './runtime.js'
import {getState} from '../../store.js'
import {chapterText,firstDay} from './firstDay.js'
import {useWalk,useScene,SoundWalkHint} from './Guidance.jsx'
import {cutGuide,mixGuide,score,endings} from './score.js'
import {usePreview} from './usePreview.js'
import WaveCard from './WaveCard.jsx'
import './soundwalk.css'

export {soundWalk,SoundWalkHint}
const cover={stage:'finish',street:0,tree:0,cut:37,balance:52,ending:'rest'}
const titles={
  cover:'下一班车来之前', street:'先听一辆车经过', shelter:'找一声树梢的回应',
  cut:'在车尾留一拍', mix:'让两种声音都在', finish:'最后一声，你来选', kept:'下一班车来之前',
}
const names={street:'福田站',shelter:'公交亭',cut:'剪口',mix:'平衡',finish:'结尾'}
const ask={
  street:'我在剪一段片头。车近一点，还是离得远些？',
  shelter:'换到站亭旁，听听车流空隙里有什么。',
  cut:'保留车驶过的声音，再留一点空白。',
  mix:'让鸟声穿过车流，也留一点街上的动静。',
  finish:'你想带走哪一声？',
}
const labels = {street:'留住车流',shelter:'留住鸟鸣',cut:'定下剪口',mix:'完成混音'}
const choices={
  street:[['远处车流','轻一点'],['车从身边过','近一点']],
  shelter:[['檐下一声','一长一短'],['树梢相和','细碎的啁啾']],
  finish:[['等一等','车声后听鸟鸣'],['让车先走','鸟鸣后听车流']],
}

function Choice({draft}) {
  const {stage,street,tree,ending} = draft
  const selected=stage==='finish'?Number(ending==='echo'):stage==='street'?street:tree
  return <div className="soundwalk-pair" role="group" aria-label={names[stage]}>
    {choices[stage].map(([line,note],i)=><button key={line} type="button" aria-pressed={i===selected}
      onClick={()=>soundWalk.edit(stage,stage==='finish'?(i?'echo':'rest'):i)}>
      <strong>{line}</strong><small>{note}</small>
    </button>)}
  </div>
}

function Dial({draft,guide}) {
  const cut=draft.stage==='cut'
  const label=cut?'剪切位置':'鸟鸣占比'
  const value=cut?draft.cut:draft.balance
  const min=cut?12:0,max=cut?54:100
  const show=cut?(value/10).toFixed(1)+' 秒':value+'%'
  const edit=v=>soundWalk.edit(draft.stage,v)
  return <div className="soundwalk-dial">
    <div><strong>{label}</strong><output>{show}</output></div>
    <div className="soundwalk-control">
      <button type="button" aria-label={'减少'+label} disabled={value===min} onClick={()=>edit(value-1)}>−</button>
      <input type="range" aria-label={label} min={min} max={max} step={1} value={value}
        aria-valuetext={show} onChange={e=>edit(e.target.valueAsNumber)}/>
      <button type="button" aria-label={'增加'+label} disabled={value===max} onClick={()=>edit(value+1)}>+</button>
    </div>
    <div className="soundwalk-axis"><span>{cut?'靠近':'车流'}</span><span>{cut?'远去':'鸟鸣'}</span></div>
    <p className="soundwalk-check" role="status" data-valid={!guide}>
      {guide||(cut?'✓ 车已驶远，留白刚好':'✓ 鸟声清亮，街声还在')}
    </p>
  </div>
}

function Companion({peer,getPeers,draft}) {
  const choose=peer==='rest'||peer==='echo'
  return <div className="soundwalk-companion" aria-live="polite">
    {!peer?'独自也能完成。同行人在身旁挥手或鼓掌，能为结尾选节奏。':
      !choose?'同行人就在身边。挥手像一段停顿，鼓掌像车轮声。':
      peer==='rest'?'一个轻轻的动作，适合给鸟声留白。':'这个动作有节奏，适合让车声收尾。'}
    {choose&&<button type="button" onClick={()=>{
      if (readScene('finish',getPeers).peer===peer) soundWalk.edit('finish',peer)
    }} disabled={draft.ending===peer}>
      {draft.ending===peer?'已选':'试试'}「{endings[peer].title}」
    </button>}
  </div>
}

function Work({draft,deck,onClose,getPeers,kept}) {
  const stage=draft.stage
  const {spot,peer,blocked} = useScene(stage,getPeers)
  const where=sites[stage]
  const guide = stage==='cut'?cutGuide(draft.cut):stage==='mix'?mixGuide(draft.balance):''
  const [warning,warn] = useState('')
  const preview = !!where || stage==='finish'
  const ready = !blocked && (!where || spot?.ready)
  function advance() {
    if (readScene(stage).blocked) return
    const ok = stage==='finish'?soundWalk.finish(deck.played&&draft):soundWalk.advance(draft)
    if (!ok) warn('位置有变化，回到人行道再试。')
  }
  return <>
    <p className="soundwalk-quote"><small>江安宁的留言</small>{ask[stage]}</p>
    {where&&<div className="soundwalk-site">
      <strong>{spot?.name} · {spot?.glyph} {spot?.label}</strong>
      <p>{where.tip}</p>
    </div>}
    {ready&&<>
      {choices[stage]?<Choice draft={draft}/>:<Dial draft={draft} guide={guide}/>}
      {stage==='finish'&&<Companion peer={peer} getPeers={getPeers} draft={draft}/>}
      {preview&&<p className="soundwalk-note" role="status">{deck.played?
        stage==='finish'?(kept?'保存将替换本机的上一版。':'这一版只保留在本机。'):'已试听，可以收下这段声音。':
        '点波形下的试听，静音也能看字幕。'}</p>}
    </>}
    {!where&&blocked&&<p role="status">{blocked}</p>}
    {warning&&<p role="alert">{warning}</p>}
    <div className="soundwalk-actions">
      {stage!=='street'&&<button type="button" onClick={()=>soundWalk.back(draft)}>上一步</button>}
      {!ready?<button type="button" className="sw-primary" data-sw-action="walk" onClick={onClose}>
        {blocked?'回到街头':'步行去取样'}
      </button>:<button type="button" className="sw-primary" data-sw-action={stage==='finish'?'finish':'advance'}
        disabled={!!guide||preview&&!deck.played} onClick={advance}>
        {labels[stage]||'留下这一版'}
      </button>}
    </div>
  </>
}

function Shelf({stage,kept,draft,temporary,onClose}) {
  const chapter=chapterText(kept,getState(),temporary)
  const [removing,remove]=useState(null)
  const kind=draft?'draft':'kept'
  return <>
    {stage==='kept'?<>
      <span className="soundwalk-kicker">成品 · {endings[kept.ending].title}</span>
      <p className="soundwalk-title-card">{endings[kept.ending].story}</p>
      {chapter?<p data-first-day="kept" className="soundwalk-quote"><small>{firstDay} · 回信</small>{chapter}</p>:
        <p>这张明信片随时可以再听。新版本保存前会保留这一版。</p>}
    </>:<>
      {chapter?<p data-first-day="cover" className="soundwalk-quote"><small>{firstDay} · 福田站</small>{chapter}</p>:
        <p className="soundwalk-quote"><small>播客编辑 · 江安宁</small>车从站口开走以后，你还听见了什么？帮我剪十二秒片头吧。</p>}
      <p>先在福田站南侧听车流，再沿人行道走约 35 米到公交亭找鸟鸣。剪出一段留白，选自己的结尾。</p>
    </>}
    {draft&&<p className="soundwalk-note">接上次 · {titles[draft.stage]}</p>}
    <div className="soundwalk-actions">
      {kept&&<button type="button" onClick={onClose}>回到街头</button>}
      <button type="button" data-sw-action="start" className="sw-primary" onClick={soundWalk.start}>
        {draft?'继续散步':kept?'再剪一版':'开始散步'}
      </button>
    </div>
    {(kept||draft)&&<div className="soundwalk-remove">
      {removing===kind?<><button type="button" onClick={()=>remove(null)}>保留</button>
        <button type="button" onClick={()=>{soundWalk.erase(kind,draft||kept);remove(null)}}>确认删除{draft?'草稿':'成品'}</button></>:
        <button type="button" onClick={()=>remove(kind)}>删除本机{draft?'草稿':'成品'}</button>}
    </div>}
  </>
}

export function SoundWalk({onClose,onBack,getPeers}) {
  const {active,draft,kept,temporary}=useWalk()
  const stage=active?draft.stage:kept?'kept':'cover'
  const take=active?draft:kept||cover
  const plan=useMemo(()=>score(take),[take])
  const deck=usePreview(plan)
  const section=useRef(null)
  useLayoutEffect(()=>{section.current.scrollTop=0},[stage])
  return <section ref={section} className="soundwalk" data-sw-stage={stage} aria-label="福田声音明信片">
    <div className="soundwalk-header">
      <div>
        <span className="soundwalk-kicker">福田声音明信片 · {active?(chapters.indexOf(stage)+1)+' / 5':kept?'本机回放':'约 2–5 分钟'}</span>
        <h2>{titles[stage]}</h2>
      </div>
      {onBack&&<button type="button" className="sw-back" onClick={onBack}>漫游</button>}
      <button type="button" className="sw-close" onClick={onClose} aria-label="回到街头">×</button>
    </div>
    {active&&<div className="soundwalk-steps">{chapters.map((id,i)=><span key={id}
      data-lit={i<=chapters.indexOf(stage)} aria-current={id===stage?'step':undefined}>{names[id]}</span>)}</div>}
    <div className="soundwalk-content" data-editing={active}>
      <WaveCard draft={take} plan={plan} deck={deck} cover={!active}/>
      <div className="soundwalk-details">
        {active?<Work key={stage} draft={draft} deck={deck} onClose={onClose} getPeers={getPeers} kept={kept}/>:
          <Shelf stage={stage} draft={draft} kept={kept} temporary={temporary} onClose={onClose}/>}
      </div>
      <div className="soundwalk-foot">
        <small>{temporary?'存储不可用，仅本页保留。':active?'草稿按角色留在本机。':'只用游戏音轨，不开启麦克风。'}
          {!active&&!kept&&'静音可玩，不影响原委托。'}</small>
        {active&&<button type="button" data-sw-action="pause" onClick={soundWalk.pause}>暂存退出</button>}
      </div>
    </div>
  </section>
}
export default SoundWalk
