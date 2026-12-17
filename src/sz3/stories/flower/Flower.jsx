import React,{useLayoutEffect,useRef,useState} from 'react'
import {flower,readScene} from './runtime.js'
import {FlowerHint,useFlower,useScene} from './Guidance.jsx'
import {flip,sideLabel,shape,steps,stages,sample,heights,wraps} from './pattern.js'
import Drawing from './Drawing.jsx'
import Folding,{Button} from './Folding.jsx'
import './flower.css'

export {flower,FlowerHint}
const cover={...sample(),turned:false,tried:false,stage:'paper'}
const titles={
  cover:'给换乘的人留一只手',paper:'从一张纸开始',grip:'哪边更顺手？',
  turn:'花和路线都看得见',offer:'还有两站',kept:'手里有花，路也看清了',
}
const lines={
  paper:'好看归好看。你替他试试，另一只手还能看路线吗？',
  grip:'别让提带溜到手背上。提起来，感受一下哪边会歪。',
  turn:'他还得看站名呢。别让这束花比他先看见。',
  offer:'还有两站。刚好够我想想，第一句话怎么说。',
}

function Quote({by='花艺师 · 秦珊',children}){
  return <p className="fl-quote"><small>{by}</small>{children}</p>
}

function Preview({d,cover=false,settled=false,play=false,mirror=false}){
  const paper=d.stage==='paper',map=d.stage==='turn'
  const {cells,held}=shape(d)
  const pass=d.ending==='pass'
  const info=cover?'皇庭广场 · 南门花间':paper?wraps[d.wrap]+' · 已折 '+d.crease.length+' / 2':
    d.stage==='grip'?sideLabel(d.hand)+'手试握 · '+(d.tried?held?'握住了':'还差一点':'对齐虚线'):
    map?sideLabel(d.hand)+'手提花 · '+sideLabel(flip(d.hand))+'手看路线':pass?
      (settled?'提带已交到来客手中':d.shown?'两只手都在提带旁':'提带朝'+(d.out?'外':'内')):
      '自取台 · '+sideLabel(d.slot)+'格'+(d.shown?' · 站口视角':'')
  const detail=paper?'簕杜鹃':wraps[d.wrap]+' · '+heights[d.lift]+'花位'
  const label=info+'，'+detail
  return <figure className="fl-preview">
    <Drawing {...{d,cover,settled,play,label}}/>
    <figcaption>
      <strong>{info}</strong>
      {map&&d.read?<span className="fl-cells">
        {cells.map((cell,i)=><span key={i} data-fit={!cell}>{cell?'×':'✓'} {i?'方向':'站名'}</span>)}
      </span>:<span>{mirror?'镜像试演':detail}</span>}
    </figcaption>
  </figure>
}

function Workshop({d,getPeers,onClose,kept,onFinish}){
  const {spot,peer,blocked}=useScene(d.stage,getPeers)
  const [warn,warning]=useState(false)
  const act=(op,value)=>{
    const ok=flower.act(d,op,value)
    if(!ok){warning(!readScene(d.stage).spot?.ready);return}
    if(op==='finish')onFinish(d)
    else warning(false)
  }
  return <div className="fl-content">
    <Preview d={d}/>
    <div className="fl-details">
      <Quote by={d.stage==='offer'?'故事来客 · 虚构角色':undefined}>{lines[d.stage]}</Quote>
      <div className="fl-route">
        <strong>{spot.name} · {spot.glyph} {spot.label}</strong>
        {!spot.ready&&!blocked&&<p>{spot.tip}</p>}
      </div>
      {spot.ready?<Folding {...{d,act,peer,getPeers,kept}}/>:
        <Button id="walk" primary onClick={onClose}>{blocked?'回到街头':'步行去'+spot.name}</Button>}
      {warn&&spot.ready&&<small role="alert">刚才的位置有变化，请站稳再试。</small>}
      {d.stage!=='paper'&&<Button id="back" act={act}>上一步</Button>}
    </div>
  </div>
}

function Shelf({draft,kept,onClose,start,sequence,play}){
  const [removing,remove]=useState(null)
  const kind=draft?'draft':'kept'
  const flipHand=kept&&sequence.mirror
  const d=flipHand?{...kept,hand:flip(kept.hand),strap:flip(kept.strap)}:kept||cover
  const pass=kept?.ending==='pass'
  return <div className="fl-content">
    <Preview key={sequence.key} d={d} cover={!kept} settled={!!kept} play={!!kept&&sequence.key>0} mirror={flipHand}/>
    <div className="fl-details">
      {kept?<><Quote by={pass?'故事来客 · 手递':'故事来客 · 自取'}>
        {pass?'这只手空出来了，谢啦。':'我看见那道弧线了。就放这儿吧。'}
      </Quote>
        <p>{pass?'他把换乘路线又看了一遍，悄悄在嘴里试了一句。':'两道弧线隔着前庭相遇。来客一抬头，就认出了这束花。'}</p>
        <strong className="fl-last">“好久不见。花是给你的。”</strong>
        <div className="fl-fold">
          <Button id="replay" onClick={()=>play(sequence.mirror)}>再看一遍</Button>
          {pass&&<Button id="mirror" onClick={()=>play(!sequence.mirror)}>
            {flipHand?'原来的手':'试试另一只手'}
          </Button>}
        </div>
        {flipHand&&<small>仅在这里试演，保存的那一束不变。</small>}
      </>:<>
        <Quote>有位赶着换乘的客人想带束花。他还得腾出一只手看路线。帮我试包一束簕杜鹃，好吗？</Quote>
        <p>到皇庭南门旁的花店，折好纸套，提着花转个身。最后亲手递给故事里的来客，或放到取花台。</p>
        <p>这里用的是练习样品，不扣钱，也不占背包。独自就能完成。</p>
      </>}
      {draft&&<p className="fl-resume">接上次 · {titles[draft.stage]}</p>}
      <Button id="start" primary onClick={start}>{draft?'继续试包':kept?'再包一束':'开始试包'}</Button>
      {kept&&<Button id="close" onClick={onClose}>回到街头</Button>}
      {(kept||draft)&&<div className="fl-remove">
        {removing===kind?<><Button id="cancel" onClick={()=>remove(null)}>保留</Button>
          <Button id="erase" onClick={()=>{flower.erase(kind,draft||kept);remove(null)}}>
            确认删除{draft?'草稿':'成品'}
          </Button></>:<Button id="remove" onClick={()=>remove(kind)}>删除本机{draft?'草稿':'成品'}</Button>}
      </div>}
    </div>
  </div>
}

export function Flower({onClose,onBack,getPeers}){
  const {draft,kept,active,temporary}=useFlower()
  const stage=active?draft.stage:kept?'kept':'cover'
  const section=useRef(null)
  const [sequence,setSequence]=useState({key:0,mirror:false})
  const play=mirror=>setSequence(prev=>({key:prev.key+1,mirror}))
  const start=()=>{setSequence({key:0,mirror:false});flower.start()}
  const idx=steps.indexOf(stage)
  useLayoutEffect(()=>{section.current.scrollTop=0},[stage])
  return <section ref={section} className="florist" data-fl-stage={stage} aria-label="给换乘的人留一只手">
    <div className="fl-header">
      <div>
        <span>皇庭花间 · {active?(idx+1)+' / 4':kept?'本机留念':'到店后约 3–6 分钟'}</span>
        <h2>{titles[stage]}</h2>
      </div>
      {onBack&&<Button id="list" onClick={onBack}>漫游</Button>}
      <Button id="exit" aria-label="回到街头" onClick={onClose}>×</Button>
    </div>
    {active&&<div className="fl-steps">{stages.map((name,i)=>
      <span key={name} data-lit={i<=idx} aria-current={idx===i?'step':undefined}>{name}</span>
    )}</div>}
    {active?<Workshop key={stage} d={draft} {...{getPeers,onClose,kept}} onFinish={()=>play(false)}/>:
      <Shelf key={stage} {...{draft,kept,onClose,start,sequence,play}}/>}
    <div className="fl-foot">
      <small>{temporary?'存储不可用，仅在本页保留。':active?'本机暂存，不影响原委托。':'包装只留在本机，不会送给真实玩家。'}</small>
      {active&&<Button id="pause" onClick={flower.pause}>暂存退出</Button>}
    </div>
  </section>
}
export default Flower
