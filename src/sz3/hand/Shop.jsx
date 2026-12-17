import {useEffect,useRef,useState} from 'react'
import {catalogue,checkout} from './checkout.js'
import {product,pocket,maxBags} from './state.js'
import {playHandSound} from './sound.js'
import {foodHealing,hasCafePass} from '../store.js'
import {onSceneLink} from '../social/sceneRoute.js'
import {gameLink} from '../life/profiles.js'
import {yuan} from '../life/economy.js'

const glyphs={
  tea:'M5 7h14M7 7l1.7 14h6.6L17 7m-8 7q2-2 4 0t3 0M5 4h14m-6 0 2-3',
  coffee:'M5 7h14L16 21H8Zm-2-3h18m-15 6h12m-11 6h10',
  bag:'M5 8h14l1.5 13h-17L5 8ZM8 10V6a4 4 0 0 1 8 0v4',
  phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 5h4m-3 14h2',
  photo:'M3 7h4l2-3h6l2 3h4v13H3Zm13 6a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z',
  heart:'M4 5a5 5 0 0 1 8 1 5 5 0 0 1 8 6l-8 8-8-8a5 5 0 0 1 0-7Z',
  share:'M13 3h8v8m0-8L10 14M9 5H4v15h15v-5',
  pin:'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13Zm3-13a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
  close:'m6 6 12 12M6 18 18 6',back:'M14 5 7 12l7 7',
  check:'m4 12 5 5L20 6',
  person:'M4 21v-1a8 6 0 0 1 16 0v1M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'
}
export function Glyph({name,size=20}){
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]}/></svg>
}
function effect(g,hp){
  const heal=foodHealing(g,hp)
  return [g.cloth&&'换装',g.satiety&&'饱食 +'+g.satiety,g.stamina&&'体力 +'+g.stamina,
    g.mood&&'心情 +'+g.mood,heal&&'生命 +'+heal].filter(Boolean).map(label=><span key={label}>{label}</span>)
}
export default function Shop({loc,state,close}) {
  const dialog=useRef(null)
  const [failure,failed]=useState('')
  const cafe=loc.type==='cafe'
  const here=state.near===loc.id
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  function pay(item){
    if(!checkout(loc.id,item.id)){failed('这笔订单没有扣款，请核对位置和余额。');return}
    playHandSound('pay')
  }
  return <dialog className="hand-shop" ref={dialog} aria-labelledby="shop-name"
    onCancel={e=>{e.preventDefault();close()}} onPointerDown={e=>{if(e.target===dialog.current)close()}}>
    <div className="hand-sheet">
      <header><div><small>到店选购</small><h2 id="shop-name">{loc.name}</h2></div>
        <button className="hand-x" aria-label="关闭商店" onClick={close}><Glyph name="close"/></button></header>
      <div className="hand-credit"><span>钱包余额</span><b>{yuan(state.money)}</b></div>
      <div className="hand-stock">
        {catalogue(loc).map(g=>{
          const poor=state.money<g.price
          const {item,color}=product(g)
          const label=(poor?'还差 '+yuan(g.price-state.money):'购买 '+yuan(g.price))
          return <div className="hand-row" key={g.id}>
            <i style={{'--swatch':color}}><Glyph name={item} size={24}/></i>
            <div><strong>{g.name}</strong><p>{effect(g,state.hp)}</p></div>
            <button aria-label={label+' '+g.name} disabled={poor||!here}
              onClick={()=>pay(g)}>{label}</button>
          </div>
        })}
      </div>
      {!here&&<p role="alert">请先回到店门口。</p>}
      {failure&&<p role="alert">{failure}</p>}
      {cafe?<><p>{hasCafePass()?'今日咖啡座已开放。':'凭当日咖啡入座，观景和逛展免费。'}</p>
        <a className="hand-link" onClick={onSceneLink} href={gameLink('garage',{arrival:'lift'})}>乘车辆电梯上楼 ↗</a></>:
        <p>{pocket.bags.length===maxBags?'左手已提满五袋，再买一袋会收起最早一件。':'付款后立即生效，可带走手里的物品。'}</p>}
    </div>
  </dialog>
}
