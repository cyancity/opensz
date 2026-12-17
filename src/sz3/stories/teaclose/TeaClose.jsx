import React,{useLayoutEffect,useRef,useState} from 'react'
import {teaClose} from './runtime.js'
import {TeaCloseHint, useScene, useTea} from './Guidance.jsx'
import {choices, labels, fields, guests, caption, full, guestIndex} from './orders.js'
import {counter} from './route.js'
import TeaWindow from './TeaWindow.jsx'
import './teaclose.css'

export {teaClose,TeaCloseHint}

const cover = [
  {ice:'full', sugar:'usual', sleeve:'bus'},
  {ice:'none', sugar:'half', sleeve:'bare'},
  {ice:'few', sugar:'none', sleeve:'flower'},
]
function Button({id, primary, children, ...props}) {
  return <button type="button" data-tea-action={id} className={primary?'tc-primary':undefined}
    {...props}>{children}</button>
}

function Location({scene}) {
  return <p className="tc-place"><strong>{scene.glyph} {scene.label}</strong>
    <span>卓悦中心西区 · {counter.name}门外</span></p>
}

function Forget({book}) {
  const [confirm, set] = useState(null)
  if (!book.kept && !book.draft) return null
  if (confirm === book) return <div className="tc-forget">
    <span>清除本角色的茶档进度和留影？</span>
    <div className="tc-actions">
      <Button id="cancel" onClick={()=>set(null)}>保留</Button>
      <Button id="erase" onClick={()=>teaClose.forget(book)}>确认清除</Button>
    </div>
  </div>
  return <Button id="forget" onClick={()=>set(book)}>清除本地茶档记录</Button>
}

function Welcome({book, scene, onClose, start}) {
  const {active, draft} = book
  return <>
    <div className="tc-left">
      <TeaWindow cups={cover}/>
      <p className="tc-quote">卷闸门还没拉下，巷口又亮起几盏车灯。<br/>“还赶得上吗？我就要一杯柠檬茶。”</p>
    </div>
    <div className="tc-right">
      <h3>{draft?'茶和纸套，都替你留着':'帮忙照看最后三杯茶'}</h3>
      <Location scene={scene}/>
      {draft&&<p className="tc-resume">第 {guestIndex(draft)+1} 杯 · {guests[guestIndex(draft)].name}
        {draft.reply?'已接过茶':'还在等这杯茶'}</p>}
      {active?<p>回街头跟随方向提示，走到绿色门牌前，再点茶档提示。远处可在手机「附近商店」找到{counter.name}并标记。无需进店选购。</p>:
        <p>听三位虚构客人说说今天的事，替他们选冰、糖和杯套。没听清可以再问，配错当面改。没有时限，也不花游戏币。</p>}
      {active?<Button id="walk" primary onClick={onClose}>回街头找茶档</Button>:
        <Button id="start" primary onClick={start}>{draft?'接着上次':scene.ready?'接手茶档':'看看怎么走'}</Button>}
      {!active&&<Forget book={book}/>}
    </div>
  </>
}

function Options({draft, id, act}) {
  return <div className="tc-options" role="group" aria-label={labels[id]} data-fix={draft.fix===id}>
    <span>{labels[id]}</span>
    {choices[id].map(([value, name])=><button key={value} type="button"
      data-tea-opt={id} data-tea-value={value} aria-pressed={draft.mix[id]===value}
      onClick={()=>act(id,value)}>{name}</button>)}
  </div>
}

function Serving({draft:d, scene}) {
  const i = guestIndex(d), g = guests[i], cup = d.reply ? d.served[i] : d.mix
  const [plain, explain] = useState(false)
  const act = (op,value) => teaClose.act(d,op,value)
  const ready = full(cup), last = i===guests.length-1
  const peer = scene.peer === 'wave' ? '同行人在挥手' : scene.peer === 'clap' ? '同行人在鼓掌' : ''
  return <>
    <div className="tc-left">
      <TeaWindow cup={cup} index={i} reply={d.reply}/>
      <div className="tc-guest">
        <strong>{g.name} · {g.job}</strong>
        <small>虚构客人</small>
      </div>
      <p className="tc-quote" aria-live="polite">{d.reply?g.answer[cup.sleeve]:plain?g.plain:g.line}</p>
    </div>
    {d.reply?<div className="tc-right tc-reply">
      <h3>{g.name}接过了茶</h3>
      <p>{caption(cup)}</p>
      <p>{last?'收好杯垫，等最后一班巴士驶过。':'纸单往旁边一挪，下一位客人探进头来。'}</p>
      <Button id={last?'close':'next'} primary onClick={()=>act(last?'close':'next')}>{last?'拉下卷帘，收摊':'听下一位说'}</Button>
    </div>:<div className="tc-right tc-mix">
      {fields.map(k=><Options key={k} draft={d} id={k} act={act}/>)}
      <div className="tc-feedback" role="status" data-tea-fix={d.fix}>
        {d.fix?g.fixes[d.fix]:ready?caption(cup):'还要选' + fields.filter(k=>!cup[k]).map(k=>labels[k]).join('、')}
        {!d.fix && peer && <small> · {peer}</small>}
      </div>
      <div className="tc-actions">
        <Button id="ask" aria-pressed={plain} onClick={()=>explain(!plain)}>{plain?'听原话':'再问一句'}</Button>
        <Button id="serve" primary disabled={!ready||!!d.fix} onClick={()=>act('serve')}>递给{g.name}</Button>
      </div>
    </div>}
  </>
}

function Keepsake({book, play, replay, start, onClose}) {
  const [view, select] = useState(0)
  const guest = guests[view]
  const cup = book.kept[view]
  return <>
    <div className="tc-left">
      <TeaWindow key={play} cups={book.kept} closing/>
      <p className="tc-quote">杯底留下三个水印。巷口的巴士拐了个弯，茶档的灯这才熄了。</p>
    </div>
    <div className="tc-right">
      <h3>收摊了，路上见</h3>
      <div className="tc-actions" role="group" aria-label="回看客人的留言">
        {guests.map((g,i)=><Button key={i} id={'guest'+i} aria-pressed={view===i} onClick={()=>select(i)}>{g.name}</Button>)}
      </div>
      <div aria-live="polite" className="tc-letter">
        <small>{caption(cup)}</small><p>{guest.answer[cup.sleeve]}</p>
      </div>
      <div className="tc-actions">
        <Button id="replay" onClick={replay}>重看收摊</Button>
        <Button id="done" primary onClick={onClose}>回到街头</Button>
      </div>
      <div className="tc-actions">
        <Button id="again" onClick={start}>再摆一次</Button>
        <Forget book={book}/>
      </div>
    </div>
  </>
}

export function TeaClose({onClose, onBack, getPeers}) {
  const book = useTea()
  const {active,draft,kept,temporary,conflict} = book
  const scene = useScene(active ? getPeers : null)
  const [play, repeat] = useState(0)
  const stage = active ? (!scene.ready?'route':draft.reply?'reply':'mix') : !draft && kept?'kept':'cover'
  const i = draft ? guestIndex(draft) : -1
  const el = useRef(null)
  const start = () => teaClose.start()
  useLayoutEffect(()=>{ el.current.scrollTop=0 },[stage,i])
  return <section ref={el} className="tc-story" aria-label="茶档收摊前" data-tea-stage={stage} data-tea-guest={i}>
    <div className="tc-heading">
      <div>
        <small>{active?'卓悦中心 · 第 '+(i+1)+' 杯 / 3':stage==='kept'?'福田 · 本机留影':'福田 · 虚构小故事'}</small>
        <h2>茶档收摊前</h2>
      </div>
      {active&&<Button id="pause" onClick={teaClose.pause}>暂存</Button>}
      {onBack&&<Button id="back" onClick={onBack}>漫游</Button>}
      <Button id="exit" onClick={onClose} aria-label="回到街头">×</Button>
    </div>
    {(conflict||temporary)&&<p className="tc-alert" role="status">
      {conflict?'另一页改过茶档，已显示最新进度。':book.protected?'旧版茶档记录已保留，本次只在本页有效。':'本机存储不可用，本次只在本页有效。'}
    </p>}
    <div className="tc-body">
      {stage==='kept'?<Keepsake {...{book,play,start,onClose}} replay={()=>repeat(n=>n+1)}/>:
        stage==='cover'||stage==='route'?<Welcome {...{book,scene,onClose,start}}/>:
          <Serving key={i} draft={draft} scene={scene}/>}
    </div>
  </section>
}
export default TeaClose
