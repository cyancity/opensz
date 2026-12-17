import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {yuan} from '../life/economy.js'
import {confirmRescue,quoteRescue,rescueStatus} from './rescue.js'
import './rescue.css'

const services={
  tow:{title:'叫拖车',detail:'车拖到附近安全车位，你留在原地'},
  shop:{title:'去修理厂',detail:'人车一同送到福田站南侧接车区'},
}

export default function Rescue({onClose,onPaid}){
  const [status,refresh]=useState(rescueStatus)
  const [ticket,select]=useState(null)
  const [result,report]=useState(null)
  const [ready,enable]=useState(false)
  const [busy,lock]=useState(false)
  const pending=useRef(null)
  useLayoutEffect(()=>()=>pending.current?.abort(),[])
  useEffect(()=>{
    if(result?.ok)return
    const id=setInterval(()=>refresh(rescueStatus()),500)
    return ()=>clearInterval(id)
  },[result])
  useEffect(()=>{
    if(!ticket&&!result?.ok)return
    // 快速双击选择服务时，第二击不能落在付款键上。
    const id=setTimeout(()=>enable(true),500)
    return ()=>clearTimeout(id)
  },[ticket,result])
  function choose(kind){
    enable(false)
    const next=quoteRescue(kind)
    refresh(rescueStatus())
    select(next.ok?next:null)
    report(next.ok?null:next)
  }
  async function pay(){
    if(!ready||pending.current||!ticket)return
    const request=new AbortController()
    pending.current=request
    lock(true)
    try{
      const outcome=await confirmRescue(ticket,request.signal)
      if(!request.signal.aborted){
        if(outcome.ok){onPaid?.();enable(false)}
        report(outcome)
      }
    }catch{
      if(!request.signal.aborted)report({message:'结算中断，请先查看钱包明细'})
    }finally{
      if(!request.signal.aborted){
        pending.current=null
        lock(false)
        select(null)
        refresh(rescueStatus())
      }
    }
  }
  if(result?.ok)return <section className="rescue">
    <div className="rescue-card" role="status">
      <small>维修完成 · 车况 100%</small>
      <strong>{result.message}</strong>
      <span>已付 {yuan(result.price)} · 余额 {yuan(result.balance)}</span>
    </div>
    {result.saveError&&<p role="alert">存档异常，本次结算可能未保存。</p>}
    <p>放下手机后可在车旁上车。</p>
    <button className="rescue-pay" disabled={!ready} onClick={onClose}>完成</button>
  </section>

  const service=ticket&&services[ticket.kind]
  const stale=ticket&&(!status.ok||ticket.condition!==status.condition||
    ticket.name!==status.name||ticket.balance!==status.balance)
  return <section className="rescue" aria-label="道路救援">
    {status.ok&&<div className="rescue-card">
      <small>{status.name} · 距你 {status.meters} 米</small>
      <strong>{status.condition?'车况 '+status.condition+'%':'车辆故障 · 0%'}</strong>
      <span>保持停放，约 {status.seconds} 秒后免费修好</span>
    </div>}
    {result&&<p role="alert">{result.message}</p>}
    {!status.ok?<p role="status">{status.message}</p>:ticket?<div className="rescue-check">
      <b>确认{service.title}</b>
      <span>{service.detail}，到达后立即修好。</span>
      <div>维修 {yuan(ticket.repair)} ＋ {ticket.kind==='shop'?'接送':'拖车'} {yuan(ticket.price-ticket.repair)}</div>
      {stale?<p role="alert">{status.balance<ticket.price?'余额不足':'报价已变化'}，请重新选择</p>:
        <div>付款后余额 {yuan(ticket.balance-ticket.price)}</div>}
      <button className="rescue-pay" disabled={busy||!ready||stale} onClick={pay}>
        {busy?'结算中…':'确认支付 '+yuan(ticket.price)}
      </button>
    </div>:<>
      <p>含即时维修 · 钱包余额 {yuan(status.balance)}</p>
      {Object.entries(services).map(([kind,item])=>
        <button key={kind} className="rescue-option" onClick={()=>choose(kind)}>
          <b>{item.title}</b><b>{yuan(status[kind])} ›</b>
          <span>{item.detail}</span>
        </button>)}
    </>}
    {ticket&&<button className="rescue-back" disabled={busy} onClick={()=>select(null)}>取消订单</button>}
    {!ticket&&<button className="rescue-back" onClick={onClose}>{status.ok?'等候免费检修':'返回'}</button>}
  </section>
}
