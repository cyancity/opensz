import {useState} from 'react'
import {openTogether} from '../social/Bridge.jsx'
import {Glyph} from './Shop.jsx'
import {set,sz,toast} from '../store.js'
import {closestStop,distanceText,markPlace} from '../life/navigation.js'
import {stepDistance} from '../life/contracts.js'
import {yuan} from '../life/economy.js'
import {LOCS} from '../locations.js'

export const stores=LOCS.filter(l=>l.type==='shop'||l.type==='cafe')
const close=()=>set({panel:null})
export function Places({near}){
  const sorted=stores.map(l=>({...l,d:stepDistance(l,sz.pos)})).sort((a,b)=>a.d-b.d)
  function choose(l){
    if(l.id===near)return set({panel:near})
    if(markPlace(l.pos,l.name)){
      close()
      toast('已标记 '+l.name+' · 可从出行菜单前往')
    }
  }
  return <>
    <p>到店后可以直接选购，其他店铺可标在地图上。</p>
    {sorted.map(l=><button key={l.id} onClick={()=>choose(l)} className="phone-line">
      <span>{l.name}<small>{distanceText(l.d)}</small></span>
      <b>{l.id===near?'选购':'标记'}</b>
    </button>)}
  </>
}
export function Friends({contact}){
  const [message,report]=useState(''),[manual,useManual]=useState(false)
  const stop=closestStop(sz.pos)
  // Only a named public station. Never include the save slot or precise position.
  const link=new URL(location.pathname,location.origin)
  link.searchParams.set('map','sz')
  link.searchParams.set('stop',stop.id)
  async function share(){
    if(navigator.share)try{
      await navigator.share({title:'来了就是深圳人',text:'一起看看深圳的'+stop.label,url:link.href})
      return
    }catch(e){if(e.name==='AbortError')return}
    try{await navigator.clipboard.writeText(link.href);report('地点链接已复制，发给想邀请的朋友吧。')}
    catch{useManual(true)}
  }
  return <div className="phone-friends">
    <button className="phone-line" onClick={openTogether} aria-label="一起逛深圳 和真人朋友连线 · 见面、私聊、合影">
      <Glyph name="heart"/><span>一起逛深圳<small>真人玩家 · 邀请朋友或加入同行</small></span>
    </button>
    <button className="phone-line" onClick={contact} aria-label="联系街坊 游戏好友 · 回忆保存在本机">
      <Glyph name="person"/><span>联系街坊<small>游戏角色 · 回忆保存在本机</small></span>
    </button>
    <button className="phone-line" onClick={share}><Glyph name="share"/><span>分享「{stop.label}」<small>发送附近地标的试玩链接</small></span></button>
    <p>分享地标只发位置。要看见彼此，请选择「一起逛深圳」。</p>
    {message&&<p role="status">{message}</p>}
    {manual&&<input aria-label="地标链接" readOnly onFocus={e=>e.target.select()} value={link.href}/>}
  </div>
}
export function Wallet({state}){
  return <><div className="phone-money"><span>余额</span><b>{yuan(state.money)}</b></div>
    <p>最近收支 · 游戏币</p>
    {state.ledger.length?state.ledger.map((l,i)=><div className="phone-line" key={i}>
      <span>{l.label}<small>第 {l.day} 天</small></span>
      <b data-credit={l.amount>0}>{l.amount>0?'+':'−'}{yuan(Math.abs(l.amount))}</b>
    </div>):<p>还没有交易。</p>}</>
}
