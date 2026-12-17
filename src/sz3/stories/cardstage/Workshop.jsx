import React,{useEffect,useState} from 'react'
import {cardStage,readScene} from './runtime.js'
import {sites} from './sites.js'
import {boardNames,faceNames,foldNames,backRow} from './folds.js'
import {lines,directions,orders,captions} from './story.js'
import {useScene} from './Guidance.jsx'
import {suggestion} from './operating.js'
import {PaperView} from './PaperView.jsx'
import {Light,PlayerStep,Dimming,Folding,lightNames} from './Controls.jsx'

const button={
  collect:'领两张旧展板',fold:'从后排看',inspect:'合上纸板',closed:'打开纸景',
  paper:'去东侧试灯',player:'带上最后一格',finish:'拉帘并留下这一版',
}
function canAdvance(d){
  switch(d.stage){
    case 'fold':return d.stairs.clip&&d.roof.clip
    case 'inspect':return backRow(d).ok
    case 'light':return d.low?d.level>=3:d.level===1||d.level===2
    case 'player':return d.step===6
    case 'finish':return !!d.dim
    default:return true
  }
}
function subtitle(d,id,rear){
  switch(d.stage){
    case 'collect':return '会展中心北门 · 展务箱'
    case 'fold':{
      const part=d[id]
      return rear?backRow(d).tip:[boardNames[id],faceNames[part.turn],foldNames[id][part.fold],
        part.clip?'已固定':'未夹好'].join(' · ')
    }
    case 'inspect':return backRow(d).tip
    case 'closed':return '纸城合起 · 打开就能带走'
    case 'paper':return '一线长檐，六级台阶。'
    case 'light':return !d.level&&!d.low?'灯还没亮':d.level>=3?
      (d.low?'檐口亮起':'檐口亮起 · 先锁低档')+' · '+lightNames[d.level]:'台阶亮起 · '+lightNames[d.level||d.low]
    case 'player':return d.direction?directions[d.direction]+' · 已走 '+d.step+' 级':'选一位观众的走向'
    case 'finish':return d.dim?orders[d.dim]+' · 再拉帘收光':captions[d.direction]
    default:return ''
  }
}
function Companion({peer,d,getPeers,show,offer,commit}){
  if(!['fold','light','player','finish'].includes(d.stage)||d.stage==='player'&&d.step)return null
  if(!peer)return null
  const idea=suggestion(d,peer)
  const preview=offer?.source==='peer'&&offer.peer===peer
  const apply=()=>{
    if(readScene(d.stage,getPeers).peer!==peer){show(null);return}
    if(preview)commit(idea.value)
    else show({source:'peer',draft:d,peer,next:idea.next})
  }
  return <div className="cs-companion">
    {idea?<><p>身旁有人{idea.gesture} · 可以试试{idea.label}。</p>
      <div className="cs-row">
        {preview&&<button type="button" onClick={()=>show(null)}>还原</button>}
        <button type="button" data-cs-action={preview?'accept':'peer'} onClick={apply}>
          {preview?'采纳到我的纸景':'预览这个灵感'}
        </button>
      </div></>:<small>同行人就在附近。挥手、鼓掌能给这场戏一点灵感。</small>}
  </div>
}

export function Workshop({draft:d,onClose,getPeers,kept,sceneCard,onKept}){
  const {stage}=d
  const {spot,peer,blocked}=useScene(stage,getPeers)
  const [id,pick]=useState('roof'),[view,switchView]=useState(false)
  const [sample,show]=useState(null),[dial,setDial]=useState(null),[error,warn]=useState(null)
  useEffect(()=>{
    if(sample&&(sample.draft!==d||sample.source==='peer'&&sample.peer!==peer))show(null)
  },[d,peer,sample])
  const offer=sample?.draft===d&&(sample.source!=='peer'||sample.peer===peer)?sample:null
  const level=dial?.draft===d?dial.level:d.level
  const take=offer?.next||(d.level!==level?{...d,level}:d)
  const valid=canAdvance(d),ready=(!blocked&&spot?.ready)
  const rear=stage==='inspect'||stage==='fold'&&view
  const feedback=subtitle(take,id,rear)
  const selected=offer?.source==='peer'&&stage==='fold'?(offer.peer==='wave'?'roof':'stairs'):id
  const goBack=['inspect','closed','paper','player','finish'].includes(stage)||stage==='light'&&!!d.low
  function select(board){pick(board);show(null)}
  function confirm(success){warn(success?null:d);return success}
  function commit(value){
    show(null)
    if(cardStage.edit(stage,value,d)){
      warn(null)
      if(stage==='fold'&&value.field==='clip'&&value.value){
        const other=value.id==='roof'?'stairs':'roof'
        if(!d[other].clip)pick(other)
      }
    }
  }
  function advance(){
    if(stage==='finish'){
      if(confirm(cardStage.finish(d)))onKept(d)
    }else confirm(cardStage.advance(d))
  }
  const buttonText=stage==='light'?d.low?'锁住檐口的光':'锁住台阶的光':button[stage]
  const hintsVisible=ready||stage==='paper'&&!blocked
  return <>
    <PaperView draft={d} take={take} selected={selected} select={select} commit={commit}
      enabled={ready} rear={rear} label={offer?'预览 · '+feedback:feedback}/>
    <div className="cs-detail" key={stage}>
      <div className="cs-quote"><small>罗佩珊的留言</small>
        <p>{stage==='inspect'&&!valid?backRow(d).help:lines[stage]}</p>
      </div>
      {(stage!=='paper'||blocked)&&(!ready||spot?.fallback)&&<div className="cs-site">
        <strong>{spot?.glyph} {spot?.name} · {spot?.label}</strong>
        <p>{sites[stage].tip}</p>
        {spot?.fallback&&<button type="button" data-cs-action="walk" onClick={onClose}>步行去服务台</button>}
      </div>}
      {ready&&<>
        {stage==='fold'&&<>
          <Folding id={id} d={d} select={select} commit={commit} rear={rear} offer={offer} show={show}
            turnView={()=>{switchView(!rear);show(null)}}/>
          <small>{valid?'两块都夹住了，去后排看一眼。':rear?'后排也可以点按调整。':'横拖底座移槽，上拉折起。也能点按，夹好两块再看。'}</small>
        </>}
        {stage==='light'&&<Light d={d} commit={commit} level={level}
          changeLevel={next=>{show(null);setDial(next==null?null:{draft:d,level:next})}}/>}
        {stage==='player'&&<PlayerStep d={d} commit={commit}/>}
        {stage==='finish'&&<>
          <Dimming d={d} commit={commit}/>
          <small>{kept?'拉帘将替换本机上一场演出。':'拉帘后可随时在手机重演。'}{spot?.fallback&&'这里也能拉帘。'}</small>
        </>}
        {stage==='closed'&&sceneCard&&<small>打开后会替换上次留下的静态纸景。</small>}
        <Companion peer={peer} d={d} getPeers={getPeers} show={show} offer={offer} commit={commit}/>
      </>}
      {stage==='paper'&&<p className="cs-note">静态纸景已留下。可以先收好，稍后从这里接着演。</p>}
      {error===d&&<p className="cs-advice" role="alert">位置有变化。站到箱前的平地再试。</p>}
      <div className="cs-actions cs-row">
        {ready&&goBack&&<button type="button" data-cs-action="back"
          onClick={()=>{switchView(false);confirm(cardStage.back(d))}}>
          {['inspect','closed','paper'].includes(stage)?'再调纸板':'上一步'}
        </button>}
        {!hintsVisible?<button type="button" className="cs-primary" data-cs-action="walk" onClick={onClose}>
          {blocked?'回到街头':'步行去现场'}
        </button>:!(stage==='inspect'&&!valid)&&
          <button type="button" className="cs-primary" data-cs-action={stage==='finish'?'finish':'advance'}
            disabled={!valid||!!offer||dial?.draft===d} onClick={advance}>{buttonText}</button>}
      </div>
    </div>
  </>
}
