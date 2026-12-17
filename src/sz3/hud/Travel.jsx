import {changeScene} from '../social/sceneRoute.js'
import {useState} from 'react'
import {saveNow, set, sz, toast, getState} from '../store.js'
import {LOCS} from '../locations.js'
import {drive} from '../../drive/store.js'
import {TRANSIT,stepDistance} from '../life/contracts.js'
import {ASSETS,LEVELS,RANKS,levelOf,roadCarId,switchableCars,yuan} from '../life/economy.js'
import {cleanName,gameLink,knownProfiles,profileName,slot} from '../life/profiles.js'
import {quote} from '../life/fares.js'
import {boardRide} from '../life/travel.js'
import {closestStop,distanceText,navigate,targetOf} from '../life/navigation.js'
import {rt} from '../script/runtime.js'
import {boardingHint,isRestricted} from '../order/InlineLimit.jsx'

const open=panel=>set({panel})
const canLeave=s=>!s.job&&!s.delivery&&!s.task?.until&&drive.mode!=='drive'
const canCall=s=>!isRestricted(s)&&!s.job&&!s.task?.until&&drive.mode!=='drive'
function leaveHint(s){
  if(drive.mode!=='drive')return '请先结束配送或现场工作'
  return isRestricted(s)?'请先下车':'请先靠边停车并下车'
}
export function garage(view){
  const s=getState()
  if(!canLeave(s)){toast(leaveHint(s));return}
  saveNow()
  changeScene(gameLink('garage',{view}))
}
function CarPicker({s,callCar}){
  const cars=switchableCars(s)
  if(!cars.length)return null
  const locked=isRestricted(s)||!!s.job||!!s.task?.until||drive.bicycle
  return <div className="life-banner">
    <h3>换车</h3>
    <p>{drive.vehicle?'选择车型后原地停车换车。':'选车后在附近空位直接上车。'}试驾不影响个人资产。</p>
    <div className="life-actions">{cars.map(({id,name})=>{
      const current=drive.vehicle?.spec?.id===id
      return <button key={id} disabled={locked||current} aria-pressed={current}
        onClick={()=>callCar(id,'switch')}>{name}{current?' · 驾驶中':''}</button>
    })}</div>
  </div>
}
export function Metro({s,callPorsche,callCar}){
  const goal=targetOf(s)
  const closest=goal?closestStop(goal.pos):null
  const restricted=isRestricted(s)
  return <>
    <CarPicker s={s} callCar={callCar}/>
    <div className="life-banner">
      <div className="life-row"><h3>保时捷 911 GT3</h3>
      <button className="life-primary" onClick={callPorsche} disabled={!canCall(s)}>免费试驾</button></div>
      <p>{!restricted&&<>送到你附近的空位，{boardingHint()}。</>}试驾不影响委托和资产。</p>
    </div>
    <div className="life-blurb"><b>地铁快行 · 首次乘车免单</b><p>搭车到站后可步行带路。车费按游戏内估算里程计算，配送与现场值班期间无法换乘。</p></div>
    <div className="life-stops">{TRANSIT.map(t=>
      <button key={t.id} disabled={!canLeave(s)||!quote(s,sz.pos,t).available} className={closest===t?'suggested':''} onClick={()=>{rt.pause();boardRide(t,'metro')}}>
        <span>{t.label}{closest===t?' · 推荐':''}</span><small>{t.note}　{!quote(s,sz.pos,t).available?'附近':s.ridePass?'免单':yuan(quote(s,sz.pos,t).fare)}</small>
      </button>)}</div>
    <div className="life-actions"><button onClick={()=>garage('city')}>俯瞰街景 ↗</button><button onClick={()=>garage('stage')}>天台车库 ↗</button>
      <button onClick={()=>garage('walk')}>天台咖啡 ↗</button></div>
    <h3>步行导航</h3>
    {goal&&<button className="life-primary" onClick={()=>navigate(goal)}>带我去 · {goal.name}</button>}
    <div className="life-dests">{LOCS.map(l=><button key={l.id} disabled={!!s.job||!!s.task?.until} onClick={()=>navigate(l)}>{l.name} <small>{distanceText(stepDistance(l,sz.pos))}</small></button>)}</div>
  </>
}
export function RideOptions({s,target}){
  const rail=quote(s,sz.pos,target),taxi=quote(s,sz.pos,target,'taxi')
  return <>
    {rail.available&&<button className="rail-quick" title={rail.stop.label+'站下车，自动带路'} disabled={s.money<rail.fare} onClick={()=>boardRide(target,'metro')}>地铁 {rail.discount?'首乘免费':yuan(rail.fare)}</button>}
    {taxi.available&&<button disabled={s.money<taxi.fare} onClick={()=>boardRide(target,'taxi')}>打车 {yuan(taxi.fare)}</button>}
  </>
}
export function Profile({s,callCar}){
  const [name,input]=useState('')
  const profiles=knownProfiles(),level=levelOf(s.xp)
  const switchTo=value=>{
    if(!canLeave(s)){toast(leaveHint(s));return}
    const url=gameLink('sz',{},value)
    if(value&&!new URLSearchParams(url).has('slot')&&value!==slot){
      toast('浏览器未允许本机存储，暂时无法切换角色')
      return
    }
    saveNow()
    location.assign(url)
  }
  const list=ASSETS.filter(a=>s.owned[a.id])
  const carId=roadCarId(s)
  const target=cleanName(name)
  return <>
    <div className="life-banner"><div className="life-row"><h3>{profileName}</h3><strong>Lv.{level}　{RANKS[level-1]}</strong></div>
      <p>累计 {s.xp} XP　·　{LEVELS[level]?'距升级还需 '+(LEVELS[level]-s.xp)+' XP':'等级已满'}　·　完成 {s.closed} 单</p>
      <div className="life-actions"><button className="life-primary" onClick={()=>open('appearance')}>定制外观</button>
        <button onClick={()=>garage('plot')}>我的天台 MOD ↗</button>
        <button onClick={()=>garage('stage')}>购车与赏车 ↗</button>
        <button disabled={!canCall(s)} onClick={()=>callCar(carId||'city-hatch')}>{carId?'呼叫常用车':'免费试驾两厢车'}</button></div>
      <p>{!isRestricted(s)&&<>车辆可在街边叫到，靠近后{boardingHint()}。</>}试驾车辆不计入个人资产。</p>
      <p>已购资产　{list.map(a=>a.name+(a.displayOnly?'（仅车库展示）':'')).join('、')||'尚未购置'}</p>
    </div>
    <CarPicker s={s} callCar={callCar}/>
    <h3>本机角色</h3>
    <p>进度按角色保存在此浏览器。请用昵称，同名会打开同一份进度。</p>
    <div className="life-actions">
      <select aria-label="切换角色" value={slot} onChange={e=>switchTo(e.target.value)}>
        {profiles.map(p=><option key={p} value={p}>{p||'默认角色 · 深漂新人'}</option>)}
      </select>
      <input aria-label="新角色名" placeholder="新角色名" maxLength={16} value={name} onChange={e=>input(e.target.value)}/>
      <button disabled={!target||profiles.includes(target)} onClick={()=>switchTo(target)}>新建角色</button>
    </div>
    <div className="life-row"><h3>收支明细</h3><span>累计收入 {yuan(s.earned)}　支出 {yuan(s.spent)}</span></div>
    {s.ledger.length?s.ledger.map((l,i)=><div className="life-row life-item" key={i}><small>第 {l.day} 天</small>
      <span>{l.label}</span><b>{l.amount<0?'−':'+'}{yuan(Math.abs(l.amount))}</b></div>):<p>完成首笔交易后，会在这里记录最近 40 笔明细。</p>}
  </>
}
