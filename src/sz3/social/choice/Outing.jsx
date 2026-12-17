import {markPlace} from '../../life/navigation.js'
import {cardFor} from './cards.js'
import CardArt from './CardArt.jsx'
import './outing.css'

export function stopHint(item,deck=false) {
  if (item?.status === 'both') {
    if (item.greeted) return '你们接住了彼此的招呼'
    if (item.wave === 2) return deck?'朋友在招手 · 站起后点「打招呼」':'朋友在招手，打开动作回应吧'
    if (item.wave === 1) return '招呼送出，等对方回应'
    if (deck) return item.met?'已碰面 · 可以一起坐着吹风':'在身边停一会儿'
    return item.met ? '打开动作，互相挥手或比心' : '靠在一起停一秒'
  }
  if(!item?.met&&item?.status==='split')return '一个在电梯口，一个在天台 · 约在同一处'
  if(!item?.met&&item?.status==='overlap')return '站在一起了，点「错开一步」'
  if(!item?.met&&item?.status==='roofApart')return '都在天台 · 靠近到 4.5 米内'
  if (item?.status === 'apart') return '都到站了 · 看朋友方位，在同一层碰面'
  if (item?.met) return item.greeted ? '互相打过招呼' : '已碰面'
  if (item?.status === 'self') return '你先到了，等等朋友吧'
  if (item?.status === 'peer') return '朋友到了'
  return ''
}

function Stub({stops,outing}) {
  const hello = outing.items.filter(item => item.greeted).length
  return <figure className="cc-stub" aria-label="今晚的票根">
    <div className="cc-strip" aria-hidden="true">
      {stops.map(id => <CardArt key={id} id={id}/>)}
      <i>见面<br/>留念</i>
    </div>
    <figcaption role="status">
      <b>{hello === 2 ? '两站都等到了你的回应' : '今晚，我们见了两次'}</b>
      <span>{stops.map(id=>cardFor(id).title).join('　·　')}</span>
    </figcaption>
  </figure>
}

export default function Outing({stops,outing,actions,roof,close,warn,followUp}) {
  function choose(card) {
    if (!actions.isCurrent(stops)) return warn('这次同行已结束。')
    if (markPlace([...card.pos],card.where)) close()
    else warn('这处暂时无法标记，稍后再试。')
  }
  return <section className="sz-choice cc-itinerary" aria-label="暂留的两站">
    <header><strong>今晚的两站</strong><button onClick={actions.clearStops}>清除两站</button></header>
    {outing?.count === 2 ? <Stub {...{stops,outing}}/> :
      <p className="cc-progress">碰面 {outing?.count || 0} / 2　·　{stops.includes(1)?
        '「天台吹风」可在一楼电梯口或公共观景天台靠近停留。':'到站后一起下车，靠近站定。先去哪站都行。'}</p>}
    {stops.map((id,i) => {
      const card = cardFor(id), item = outing?.items[i], hint = stopHint(item,roof&&id===1)
      return <button key={id} className="meet-wide cc-hop" onClick={() => choose(card)}
        data-stop={id} data-met={!!item?.met} data-hello={!!item?.greeted}
        aria-label={'标记' + card.where} aria-describedby={hint ? 'cc-status-' + id : undefined}>
        <span aria-hidden="true">{item?.greeted ? '♥' : item?.met ? '✓' : '0'+(i+1)}</span>
        <span><b>{card.title}</b><small>{card.where}</small>
          {hint && <small id={'cc-status-'+id} className="cc-status">{hint}</small>}</span>
        <span>标记</span>
      </button>
    })}
    {followUp}
    <small>{roof && '回到街头看标记。'}标记会停止带路，保留原委托。清单和票根只在本机显示，私聊结束或切后台即清除。</small>
  </section>
}
