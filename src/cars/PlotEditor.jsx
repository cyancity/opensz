import { useRef, useState } from 'react'
import { MODULES, SLOTS, STYLES } from './plot/plotData.js'
import PlotTrial from './plot/PlotTrial.jsx'
import { desk, downloadLayout } from './plot/trialSession.js'
import { useSz, act, getState } from '../sz3/store.js'
import { assetById, CARS, KITS, hasHome, levelOf, yuan } from '../sz3/life/economy.js'
import { gameLink, profileName } from '../sz3/life/profiles.js'
import './plotEditor.css'

export function runAction(action,notice){
  const success=act(action)
  notice(getState().toast.text)
  return success
}

export function CarOwnership({state,car}){
  return <p>Lv.{levelOf(state.xp)}　{yuan(state.money)}　·　{state.owned[car.id]?'已拥有':'展车体验'}</p>
}

export function CarOffer({car,notice}){
  const state=useSz(), [confirm,setConfirm]=useState(false)
  const a=assetById(car.id), owned=state.owned[car.id], level=levelOf(state.xp)
  if(a.displayOnly)return <div className="rg-buy rg-glass">
    <small>仅供车库展示，不可上路</small>
    <button disabled>{owned?'已收藏':'不开放购买'}</button>
  </div>
  const locked=level<a.level, short=state.money<a.price
  if(owned)return <button className="rg-glass" aria-pressed={state.carId===car.id} onClick={()=>runAction({type:'park',id:car.id},notice)}>
    {state.carId===car.id?'✓ 我的常用车':'设为常用车'}</button>
  return <div className="rg-buy rg-glass">
    <small>Lv.{a.level}　{yuan(a.price)}</small>
    <button disabled={locked||short} onClick={()=>{
      if(!confirm){setConfirm(true);return}
      runAction({type:'purchase',id:car.id},notice); setConfirm(false)
    }}>{locked?'Lv.'+a.level+' 可购':short?'还差 '+yuan(a.price-state.money):confirm?'确认付款 '+yuan(a.price):'购买车型'}</button>
    {confirm&&<button onClick={()=>setConfirm(false)}>暂不购买</button>}
  </div>
}

export default function PlotEditor({selected,onSelect,notice,focus,toggleFocus,folded,setFolded}){
  const s=useSz(), level=levelOf(s.xp),{layout}=s,entry=layout[selected]
  const roadCars=CARS.filter(t=>s.owned[t.id]&&!t.displayOnly)
  const [confirm,confirmBuy]=useState(null),file=useRef(null)
  const run=a=>{
    const before=getState().layout,ok=runAction(a,notice)
    if(ok&&getState().layout!==before)desk.edited(before)
    return ok
  }
  const save=next=>run({type:'build',layout:next})
  const edit=patch=>save({...layout,[selected]:{...entry,...patch}})
  function place(id){
    const old=SLOTS.find(t=>layout[t.id]?.type===id)?.id
    const value=old?layout[old]:{type:id,style:'cedar',rotation:0}
    const next={...layout}
    if(old)next[old]=entry??null
    next[selected]=value
    save(next)
  }
  function download(){
    try{downloadLayout(layout)}catch{notice('可在朋友试摆中复制布局代码')}
  }
  if(folded)return <button className="rg-expand rg-glass" aria-expanded="false" onClick={()=>setFolded(false)}>
    <span>{selected} 区</span> 展开天台编辑器 ↑</button>
  return <section className="rg-editor rg-glass" aria-label="天台编辑器">
    <div className="rg-editHead rg-title">
      <strong>{profileName}的天台</strong><b>Lv.{level}　{yuan(s.money)}</b>
      <button aria-label="收起天台编辑器" title="收起天台编辑器" aria-expanded="true"
        onClick={()=>{confirmBuy(null);setFolded(true)}}><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75"><path d="M3 6l5 5 5-5"/></svg></button>
    </div>
    {level<2?<div className="rg-locked">
      <h2>从福田站起步</h2><p>达到 Lv.2 后，就能在这四块地上建房、开工作室、停自己的车。完成一单「福田站迎宾」可获得 40 XP。</p>
      <progress value={s.xp} max="40"/><small>{s.xp} / 40 XP</small>
      <a className="rg-action" href={gameLink('sz',{board:'jobs',stop:'avenue'})}>去接第一单 ↗</a>
    </div>:<>
      <div className="rg-slotrow">
        {SLOTS.map(({id,name})=><button key={id} aria-pressed={selected===id} title={name}
          onClick={()=>{onSelect(id);confirmBuy(null)}}><b>{id}</b><small>{layout[id]?assetById(layout[id].type).name:'空地'}</small></button>)}
      </div>
      <PlotTrial {...{s,file,notice}} onOpen={()=>confirmBuy(null)}/>
      <div className="rg-editHead"><span>{selected} 区 · {entry?assetById(entry.type).name:'待建设'}</span>
        <button onClick={toggleFocus} aria-pressed={focus}>{focus?'全景':'近看'}</button>
      </div>
      {entry&&<div className="rg-styles">
        {STYLES.map(t=><button key={t.id} style={{'--sample':t.color}} title={t.name} aria-label={t.name} aria-pressed={entry.style===t.id} onClick={()=>edit({style:t.id})}/>)}
        <button onClick={()=>edit({rotation:(entry.rotation+1)%4})}>↻ 90°</button>
        <button onClick={()=>save({...layout,[selected]:null})}>收起</button>
      </div>}
      <div className="rg-modulelist">{MODULES.map(m=>{
        const k=KITS[m.id], own=s.owned[m.id], active=entry?.type===m.id
        const existing=SLOTS.find(t=>layout[t.id]?.type===m.id)?.id
        const ready=confirm===selected+m.id
        return <div key={m.id}><span>{m.name}<small>{k.desc}</small></span>
          <button disabled={active||level<k.level||(!own&&s.money<k.price)} onClick={()=>{
            if(own){place(m.id);confirmBuy(null);return}
            if(!ready){confirmBuy(selected+m.id);return}
            run({type:'purchase',id:m.id,slot:selected});confirmBuy(null)
          }}>{active?'使用中':own?existing?(entry?'与 ':'移自 ')+existing+(entry?' 交换':' 区'):'放置':level<k.level?'Lv.'+k.level+' · '+yuan(k.price):(ready?'确认购建 ':'')+yuan(k.price)}</button>
        </div>
      })}</div>
      {entry?.type==='parking'&&<div className="rg-editHead">
        <span>常用车</span>{roadCars.length?<select aria-label="选择展车" value={s.carId??''} onChange={e=>run({type:'park',id:e.target.value})}>
          <option value="" disabled>选择常用车</option>
          {roadCars.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select>:<small>在车型展览中购买汽车</small>}</div>}
      <details className="rg-note"><summary>购建与布局说明</summary>
        <p>再次点击确认购建。替换后可免费复用原模块。价格为游戏定价。</p>
      </details>
      <div className="rg-file">
        <button onClick={download}>导出 MOD</button>
        <button onClick={()=>file.current.click()}>导入布局</button>
        {hasHome(s)&&<button onClick={()=>run({type:'rest'})}>回家过夜</button>}
      </div>
    </>}
  </section>
}
