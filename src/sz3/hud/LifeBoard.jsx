import {useState} from 'react'
import {act,atStep,set,sz} from '../store.js'
import {CONTRACTS,contractById,taskStep} from '../life/contracts.js'
import {contractIssue,hasModule,idleIncome,levelOf,offerOf,yuan,IDLE_MS} from '../life/economy.js'
import WorkExercise,{hasExercise} from '../life/WorkExercise.jsx'
import {navigate,targetOf} from '../life/navigation.js'
import {rt} from '../script/runtime.js'
import {garage,Metro,Profile,RideOptions} from './Travel.jsx'
import License from '../order/License.jsx'
import {InlineLimit,useLimit} from '../order/InlineLimit.jsx'
import {hasScene,openStage} from '../work/stage.js'
import '../life/life.css'

const tabs=[['jobs','委托'],['business','创业'],['benefits','福利与托管'],['metro','出行'],['profile','我的']]
const open=panel=>set({panel})
const close=()=>open(null)
export function duration(ms){
  const total=Math.max(0,Math.ceil(ms/1000))
  const h=Math.floor(total/3600),m=Math.floor(total/60)%60,s=total%60
  return (h?h+' 小时 ':'')+(m||h?m+' 分 ':'')+(h?'':s+' 秒')
}
function WorkCard({c,s}){
  const issue=contractIssue(s,c)
  return <article className="life-job">
    <div className="life-row"><small>{c.category}　/　Lv.{c.level}</small><span>{c.estimate} · {c.xp} XP</span></div>
    <div className="life-row"><h3>{c.title}</h3><strong>+{yuan(c.gross-c.cost)}</strong></div>
    <p>{c.note}</p>
    <details>
      <summary>{c.basis}</summary>
      <ol>{c.steps.map((v,i)=><li key={i}>{v.title} · {v.name}</li>)}</ol>
      <p>体力 −{c.energy}　{c.cost?'接单即扣成本，取消不退。':'完成后一次结清。'}</p>
    </details>
    <button className="life-primary" disabled={!!issue} onClick={()=>{
      rt.pause()
      if(act({type:'accept',id:c.id})&&atStep())open('step')
    }}>{issue|| (c.cost?'支付 '+yuan(c.cost)+' 并接单':'接受委托')}</button>
  </article>
}
function Registration({s}){
  const [checks,check]=useState([false,false,false])
  if(s.licensed)return <div className="life-banner">
    <h3>摄影与设计工作室　✓ 已登记</h3>
    <p>{hasModule(s,'studio')?'已建好摄影工作室，可以独立承接整套图册。':'可租用器材起步。达到 Lv.3 后，在天台建摄影工作室解锁整套图册订单。'}</p>
    {!hasModule(s,'studio')&&<button onClick={()=>garage('plot')}>去天台建设 ↗</button>}
  </div>
  return <div className="life-banner"><h3>筹备一家摄影工作室</h3>
    <p>先用租赁器材做商品拍摄。首单需备 ¥240 周转金，验收后收款 ¥1,080。以下登记只在游戏中生效。</p>
    {['自有或已获许可的素材才用于交付','确认场地、商品和肖像授权','按合同报价，开票记账并预留成本'].map((text,i)=><label key={text}>
      <input type="checkbox" checked={checks[i]} onChange={()=>check(checks.map((v,j)=>j===i?!v:v))}/>{text}</label>)}
    <button className="life-primary" disabled={!checks.every(Boolean)||levelOf(s.xp)<2}
      onClick={()=>act({type:'register',original:checks[0],authorized:checks[1],invoiced:checks[2]})}>
      {levelOf(s.xp)<2?'Lv.2 开放登记':'完成游戏内经营登记'}</button>
  </div>
}
function Active({s}){
  const [ask,setAsk]=useState(false)
  const c=contractById(s.task.id)
  return <div className="life-banner"><div className="life-row"><h3>{c.title}</h3><strong>净赚 {yuan(c.gross-c.cost)}</strong></div>
    <ol>{c.steps.map((step,i)=><li key={i} className={s.task.index===i?'is-now':''}>{s.task.index>i?'✓ ':''}{step.title}　·　{step.name}</li>)}</ol>
    <div className="life-actions">
      {atStep()?<button className="life-primary" onClick={()=>open('step')} disabled={!!s.task.until}>继续处理</button>:
        <button className="life-primary" onClick={()=>navigate(taskStep(s))}>步行带路</button>}
      {!atStep()&&!s.task.until&&<RideOptions s={s} target={taskStep(s)}/>}
      <button onClick={()=>open('metro')}>出行</button>
      <button disabled={!!s.task.until} onClick={()=>ask?act({type:'cancel'}):setAsk(true)}>{ask?'确认取消':'取消委托'}</button>
    </div>
    {ask&&<p>取消后进度清空{c.cost?'，已投入的 '+yuan(c.cost)+' 不退回':''}。<button onClick={()=>setAsk(false)}>继续做</button></p>}
  </div>
}
function Work({s,business=false}){
  return <>
    {s.task&&<Active s={s}/>}
    {business?<Registration s={s}/>:<div className="life-blurb">
      <b>{levelOf(s.xp)<2?'先接福田站迎宾，完成一单解锁天台。':'在现场完成每一步，验收后结算。'}</b>
      <p>工时按游戏班次计算，卡片显示预计游玩时长和净收入。距离远时可搭地铁，出站后使用步行带路。</p>
    </div>}
    <div className="life-grid">{CONTRACTS.filter(c=>!!c.business===business).map(c=><WorkCard key={c.id} {...{s,c}}/>)}</div>
  </>
}
function Benefits({s}){
  const now=Date.now(), idle=idleIncome(s,now),o=offerOf(s)
  const wait=s.offer?s.offer.start+o.duration-now:s.nextOffer-now
  const done=s.offer?Math.min(o.count,s.closed-s.offer.base):0
  return <div className="life-grid">
    <article className="life-job">
      <small>社区福利　/　{s.offer?'进行中':wait>0?'派单间隔':'可报名'}</small>
      <h3>{o.name}</h3><strong>+{yuan(o.pay)}</strong>
      <p>报名后经过 {o.label}，并完成 {o.count} 次委托、现场值班或外卖配送。可离线等待，达标后回来领取。</p>
      <p>{s.offer?'工作进度 '+done+' / '+o.count+'　·　'+(wait>0?'剩余 '+duration(wait):'时间已达标'):wait>0?'距离下次派单 '+duration(wait):'项目轮换 · 30 分钟 / 24 小时 / 48 小时'}</p>
      <button className="life-primary" disabled={wait>0||!!s.offer&&done<o.count} onClick={()=>act({type:s.offer?'claimOffer':'joinOffer'})}>
        {s.offer?'领取项目补贴':wait>0?'等待派单':'报名福利项目'}</button>
    </article>
    <article className="life-job">
      <small>入门托管　/　{s.idle?'运行中':'未开启'}</small>
      <h3>自助寄存柜</h3><strong>{yuan(idle)} 待领取</strong>
      <p>每满 5 分钟分成 ¥1。离线也能积累，每轮最多 4 小时、¥48。中途可领取，当轮领满后可重新开启。</p>
      <p>{s.idle?'已领 '+yuan(s.idle.collected)+'　·　'+(s.idle.start+IDLE_MS>now?'剩余 '+duration(s.idle.start+IDLE_MS-now):'本轮结束'):'无需垫资，不消耗体力，不增加经验。'}</p>
      <button className="life-primary" disabled={!!s.idle&&!idle} onClick={()=>act({type:s.idle?'collectIdle':'idle'})}>
        {s.idle?'领取分成':'开启托管'}</button>
    </article>
    <p className="life-note">两项均按现实时间计算。睡觉只推进城市时间，福利领取后间隔 6 小时再派单。</p>
  </div>
}
function Step({s}){
  const c=contractById(s.task.id),step=taskStep(s)
  return <section className="life-panel life-step" role="dialog" aria-label={step.title}>
    <div className="life-row"><small>{c.title}　/　{1+s.task.index} · {c.steps.length}</small><button onClick={close} aria-label="关闭">×</button></div>
    <h2>{step.title}</h2><small>{step.name} · 用时 {step.seconds} 秒</small>
    <p>{step.brief}</p>
    {hasScene('step:'+c.id)?<button className="life-primary" onClick={()=>{set({panel:'work'});openStage({kind:'step',key:'step:'+c.id,id:c.id,index:s.task.index,step,anchor:[sz.pos[0],sz.pos[1]],yaw:sz.yaw})}}>
      进入现场开工</button>:hasExercise(c.id,s.task.index)?<WorkExercise key={c.id+s.task.index} id={c.id} index={s.task.index}
      onDone={()=>act({type:'answer',choice:step.correct,index:s.task.index,id:c.id})}/>:step.choices.map((choice,i)=><button key={choice} onClick={()=>act({type:'answer',choice:i,index:s.task.index,id:c.id})}>
      <b>{String.fromCharCode(65+i)}</b>{choice}</button>)}
  </section>
}
export function LifeBoard({s,callPorsche,callCar}){
  const step=targetOf(s)===taskStep(s)?taskStep(s):null,level=levelOf(s.xp)
  const {panel}=s
  const board=tabs.some(([id])=>panel===id)
  const limit=useLimit(board?s:null)
  return (board||(panel==='step'&&step))&&<div className="life-mask" onClick={close}>
      <div onClick={e=>e.stopPropagation()}>
        {panel==='step'?<Step s={s}/>:<section className="life-panel" role="dialog" aria-label="福田生活">
          <header className="life-row"><h2>福田生活</h2><span>Lv.{level}　·　{yuan(s.money)}</span><button aria-label="关闭" onClick={close}>×</button></header>
          <nav>{tabs.map(([id,text])=><button key={id} aria-pressed={panel===id} onClick={()=>open(id)}>{text}</button>)}</nav>
          <InlineLimit limit={limit}/>
          <div className="life-content" key={panel}>
            {panel==='jobs'&&<Work s={s}/>}
            {panel==='business'&&<Work s={s} business/>}
            {panel==='benefits'&&<Benefits s={s}/>}
            {panel==='metro'&&<Metro s={s} callPorsche={callPorsche} callCar={callCar}/>}
            {panel==='profile'&&<>
              <License law={s.law}/>
              <Profile s={s} callCar={callCar}/>
            </>}
          </div>
        </section>}
      </div>
    </div>
}
