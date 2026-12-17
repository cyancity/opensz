import { useEffect, useState } from 'react'
import {useReveal} from '../reveal.js'
import { markPlace } from '../../life/navigation.js'
import { cards, cardFor, markChoice, suggestion } from './cards.js'
import Outing from './Outing.jsx'
import CardArt from './CardArt.jsx'
import './choice.css'

function Remaining({ until, label = '剩余' }) {
  const seconds = () => Math.max(0, Math.ceil((until - Date.now()) / 1000))
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const timer = setInterval(() => {
      const value = seconds()
      setLeft(value)
      if (!value) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  return <span role="timer" aria-label={label + ' ' + left + ' 秒'} className="cc-time">{left} 秒</span>
}

function Picking({ pick }) {
  return <>
    <p>选最想去的一处。点下就锁定，两人选好才翻牌。</p>
    <div className="cc-grid">
      {cards.map(card => <button key={card.id} className="cc-pick"
        data-choice={'pick-' + card.id} onClick={() => pick(card.id)}>
        <CardArt id={card.id}/>
        <b>{card.title}</b><small>{card.hint}</small>
      </button>)}
    </div>
  </>
}

function Waiting({ mine }) {
  return <>
    <div className="cc-grid cc-wait">
      <figure><CardArt id={mine.id}/><figcaption>{mine.title} · 已选</figcaption></figure>
      <figure><CardArt/><figcaption>朋友的卡</figcaption></figure>
    </div>
    <p role="status">你的选择先保密。两张卡会一起翻开。</p>
  </>
}

function Result({ choice, result, roof, mark, stops: saved, actions, act }) {
  const { line, match, stops } = result
  const kept = !match && saved && stops.every((card, i) => card.id === saved[i])
  return <>
    <div className="cc-reading" data-reveal-actions="">
      <p className="cc-title" role="status">{match ? '想到一块儿了' : '一人一站，刚好一程'}</p>
      <div className={'cc-grid cc-reveal' + (match ? ' cc-together' : '')}>
        {stops.map((card, index) => <figure key={card.id}>
          <CardArt id={card.id}/>
          <figcaption>
            <small>{match ? '两个人都选了' : (index ? '第二站' : '第一站') + (card.id === choice.mine ? ' · 你选的' : ' · 朋友选的')}</small>
            <b>{card.title}</b>
            <small>{card.where}</small>
          </figcaption>
        </figure>)}
      </div>
      <div className="cc-row cc-end">
        {!match && (kept ? <span className="cc-saved" role="status">两站已暂留</span> :
          <button className="meet-major" data-choice="keep" onClick={() => act(() => actions.keep(choice))}>
            {saved ? '换成这两站' : '暂留两站'}
          </button>)}
        <button data-choice="stop" onClick={() => actions.stop(choice)}>收起结果</button>
      </div>
      <small>{!match && (kept ? '两站都碰面后可看票根。' : '想稍后再看，先暂留两站。')}收起不影响朋友查看。</small>
      {choice.nextUntil > 0 && <p className="cc-next">
        <span role="status">朋友又发来邀请，收起后可回应。</span>
        <Remaining key={choice.nextUntil} label="新邀请剩余" until={choice.nextUntil}/>
      </p>}
    </div>
    <p className="cc-poem">{line}</p>
    <div className="cc-row">
      {stops.map((card, i) => <button key={card.id} data-choice={'mark-' + card.id}
        className={match ? 'meet-major' : ''} onClick={() => mark(card.id)}
        aria-label={'标记' + card.where}>{match ? '标记碰面点' : i ? '标记第二站' : '标记第一站'}</button>)}
    </div>
    <small>{roof ? '回到街头后可看标记。' : ''}只替换自己的地图标记并停止带路，原委托保留。</small>
    {!match && <small>{stops.some(card=>card.id===1)&&'「天台吹风」也可在公共观景天台碰面。'}清单和碰面进度只在本机，结束私聊或切后台即清除。</small>}
    {!choice.nextUntil && <div className="cc-row">
      <button data-choice="again" onClick={() => act(actions.start)}>再来一局</button>
      <small>收起你的结果。朋友看完后可回应。</small>
    </div>}
  </>
}

export default function Choice({ choice, stops, outing, actions, roof, close, partner, followUp }) {
  const [error, warn] = useState('')
  const { mode, ticket, until } = choice || {}
  const result = suggestion(choice)
  const ref = useReveal(mode,ticket)
  useEffect(() => {warn('')}, [ticket, mode])

  function act(fn) {
    if (!fn()) warn('这次没连上。确认朋友还在，再试一次。')
  }
  function mark(id) {
    if (markChoice(choice, id, markPlace)) close()
    else warn('这局已结束，或标记点暂时不可用。')
  }
  if (!choice) return <>
    {stops && <Outing {...{ stops, outing, actions, roof, close, warn, followUp }}/>}
    <button className="cc-start meet-wide" data-choice="start" onClick={() => act(actions.start)}>
      <CardArt/><span><b>今晚想去哪</b><small>{partner?'和 '+partner+' 一起翻卡':'各选一张，一起翻开'}</small></span>
      <span aria-hidden="true">›</span>
    </button>
    {error && <p role="alert">{error}</p>}
  </>
  const incoming = mode === 'incoming', offer = mode === 'offered'
  return <section className="sz-choice" ref={ref} data-choice={mode} data-match={result?.match}
    aria-label="今晚想去哪">
    <header><strong>今晚想去哪</strong>
      {partner && <small>仅你和 {partner}</small>}
      <Remaining key={until} until={until}/>
    </header>
    {(incoming || offer) && <div className="cc-invite">
      <CardArt/>
      <div><b role="status">{incoming ? '朋友想和你翻一对卡' : '邀请已送出，等朋友回应'}</b>
        <small>各挑一处深圳夜景，选好才互看。翻牌后可在本机暂留两站。</small>
      </div>
    </div>}
    {mode === 'picking' && <Picking pick={id => act(() => actions.pick(id))}/>}
    {mode === 'waiting' && <Waiting mine={cardFor(choice.mine)}/>}
    {result && <Result {...{ choice, result, roof, mark, stops, actions, act }}/>}
    {error && <p role="alert">{error}</p>}
    {!result && <div className="cc-row cc-end" data-reveal-actions={incoming?'':undefined}>
      {incoming && <button className="meet-major" data-choice="accept" onClick={() => act(actions.accept)}>一起选</button>}
      <button data-choice="stop" onClick={() => actions.stop(choice)}>
        {incoming ? '这次不了' : offer ? '取消邀请' : '取消本局'}
      </button>
    </div>}
  </section>
}
