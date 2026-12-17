import {useRef,useState} from 'react'
import {getAudioCtx} from '../../../../audio/engine/sharedCtx.js'
import {audioBus} from '../../../../audio/mixer.js'
import {shipment,exercises} from '../../../life/exercise/rules.js'
import {Counter,Milk} from './Shop.jsx'
import './stock.css'

export {Intro,Outro} from './Shop.jsx'
export const meta={title:'便利店早班',place:'好邻居便利店',introMs:2600}

function beep(hz=840) {
  try {
    const ctx=getAudioCtx()
    if(!ctx)return
    const tone=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime
    tone.frequency.value=hz
    gain.gain.setValueAtTime(.038,t)
    gain.gain.exponentialRampToValueAtTime(.0001,t+.13)
    tone.connect(gain)
    gain.connect(audioBus(ctx,'ambient'))
    tone.onended=()=>{tone.disconnect();gain.disconnect()}
    tone.start(t)
    tone.stop(t+.14)
  } catch { /* 静音环境也可以继续操作 */ }
}

function Receive({step,tell,done}) {
  const [tray,setTray]=useState(0)
  const [checked,setChecked]=useState([])
  const [returned,setReturned]=useState({})
  const [held,setHeld]=useState(null)
  const {marked,pass}=exercises['stock:1'].review(returned)
  const ready=checked.length===shipment.total&&pass
  const full=checked.length===(tray+1)*5
  function inspect(id) {
    if(shipment.damaged.includes(id)){
      setHeld(id)
      tell('第 '+(id+1)+' 盒漏液了，点退货筐隔离。')
    } else {
      setChecked([...checked,id])
      tell('第 '+(id+1)+' 盒封口完好，已验收。')
    }
  }
  function isolate() {
    if(held===null)return tell('先点鲜奶检查封口，只退漏液的。',true)
    setReturned({...returned,[held]:1})
    setChecked([...checked,held])
    setHeld(null)
    tell('第 '+(held+1)+' 盒已放进退货筐。')
  }
  function register(i) {
    if(i!==step.correct)return tell(i===0?'破损的鲜奶不能上架。':'漏液的鲜奶不能拆开卖。',true)
    done('退货单已登记','验完 '+checked.length+' 盒，退回 '+marked+' 盒漏液鲜奶。')
  }
  return <>
    <div className="stk-label"><b>第 {tray+1} / 4 盘</b><span>已检 {checked.length} / {shipment.total} 盒</span></div>
    <div className="stk-tray" key={tray}>
      {Array.from({length:5},(_,i)=>{
        const id=tray*5+i, ok=checked.includes(id), bad=held===id
        return <button key={id} className={bad?'stk-leak':ok?'stk-ok':''} disabled={ok||held!==null}
          aria-label={`第 ${id+1} 盒`} onClick={()=>inspect(id)}>
          <Milk bad={bad||!!returned[id]}/>
          {bad?'漏液':returned[id]?'已退':ok?'✓ 完好':'#'+(id+1)}
        </button>
      })}
    </div>
    {!ready?<div className="stk-actions">
      <button className={'stk-basket'+(held!==null?' stk-active':'')} onClick={isolate}>
        <svg viewBox="0 0 44 36" aria-hidden="true"><path d="M2 10h40l-4 23H6ZM12 9l7-7m13 7-7-7M14 16v10m8-10v10m8-10v10" fill="none" stroke="currentColor" strokeWidth="3"/></svg>
        {held!==null?'放进退货筐':'退货筐'} · {marked}
      </button>
      <button disabled={!full} className="stk-primary" onClick={()=>{setTray(tray+1);tell('换盘了，继续逐盒查封口。')}}>下一盘 →</button>
    </div>:<div className="stk-sign">
      <b>退货筐有 {marked} 盒，怎么交接？</b>
      <div className="stk-actions">{step.choices.map((c,i)=><button key={c} onClick={()=>register(i)}>{c}</button>)}</div>
    </div>}
  </>
}

function Ledger({step,tell,done}) {
  const [scans,setScans]=useState([false,false])
  const [value,setValue]=useState('')
  const ready=scans.every(Boolean)
  function scan(i) {
    const next=scans.map((v,j)=>v||j===i)
    setScans(next)
    tell(next.every(Boolean)?'单据齐了，用数字键填实际入库数。':'扫码成功，再扫另一张单。')
  }
  function key(k) {
    if(k==='确认'){
      const choice=step.choices.findIndex(c=>parseInt(c,10)===Number(value))
      if(choice!==step.correct){
        setValue('')
        return tell(value+' 盒对不上，送货数减去退货数再填。',true)
      }
      return done('入库单已签收','实收 '+value+' 盒鲜奶，库存已更新。')
    }
    setValue(k==='退格'?value.slice(0,-1):value+k)
    tell('核对后点确认签收。')
  }
  return <div className="stk-ledger">
    <div className="stk-slips">
      {['送货单','退货单'].map((name,i)=><button key={name} disabled={scans[i]} onClick={()=>scan(i)}>
        <span>{name}</span><strong>{i?shipment.damaged.length:shipment.total} 盒</strong>
        <i/>{scans[i]?'✓ 已扫描':'点按扫码'}
      </button>)}
    </div>
    <div className="stk-pos">
      <div className="stk-label"><span>实收 · 已扫 {scans.filter(Boolean).length}/2</span><b>{value||'__'} 盒</b></div>
      <div className="stk-pad">{['1','2','3','4','5','6','7','8','9','退格','0','确认'].map(k=>
        <button key={k} className={k==='确认'?'stk-primary':''} disabled={!ready||(k.length>1?!value:value.length===2)}
          onClick={()=>key(k)}>{k}</button>)}</div>
    </div>
  </div>
}

const days=[6,1,2,7,5,1]
const near=i=>days[i]<=2
function Display({step,tell,done}) {
  const [picked,setPicked]=useState(null)
  const [placed,setPlaced]=useState([])
  const drag=useRef(null)
  const complete=placed.length===3
  function choose(i) {
    if(complete)return
    setPicked(i)
    tell('手里这盒还剩 '+days[i]+' 天，点货架放好。')
  }
  function drop(i,row) {
    if(i===null)return tell('先从下面选一盒临期奶。',true)
    if(!near(i)){
      setPicked(null)
      return tell('这盒还剩 '+days[i]+' 天，先挑两天内到期的。',true)
    }
    if(row!==step.correct){
      setPicked(i)
      return tell('放在后面容易积压，要让顾客先拿到。',true)
    }
    setPlaced([...placed,i])
    setPicked(null)
    tell(placed.length===2?'临期奶已摆好，其余鲜奶补到后排。':'摆对了，继续挑临期奶。')
  }
  function start(e,i) {
    if(!e.isPrimary||e.button!==0)return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={x:e.clientX,y:e.clientY,id:e.pointerId,i}
  }
  function move(e) {
    const d=drag.current
    if(!d||e.pointerId!==d.id)return
    const x=e.clientX-d.x,y=e.clientY-d.y
    if(!d.moving&&Math.hypot(x,y)<6)return
    d.moving=true
    e.currentTarget.style.transform=`translate(${x}px,${y}px)`
    e.currentTarget.classList.add('stk-drag')
  }
  function release(e,cancel=false) {
    const d=drag.current
    if(!d||e.pointerId!==d.id)return
    drag.current=null
    e.currentTarget.style.transform=''
    e.currentTarget.classList.remove('stk-drag')
    if(cancel)return
    if(!d.moving)return choose(d.i)
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-stk-row]')
    if(target)drop(d.i,Number(target.dataset.stkRow))
    else choose(d.i)
  }
  return <>
    <div className="stk-label"><b>冷藏柜 · 4°C</b><span>临期已摆 {placed.length} / 3</span></div>
    <div className="stk-rack">
      {[1,0].map(row=>{
        const ids=row===step.correct?placed:complete?days.map((_,i)=>i).filter(i=>!near(i)):[]
        return <button key={row} disabled={complete} data-stk-row={row} onClick={()=>drop(picked,row)}>
          {step.choices[row]}
          {[0,1,2].map(n=><span key={n}>{ids[n]!=null?<><Milk fresh={!near(ids[n])}/>{days[ids[n]]} 天</>:'＋'}</span>)}
        </button>
      })}
    </div>
    {complete?<button className="stk-primary" onClick={()=>done('早班交接完成','临期鲜奶已摆在前排，新货补在后排。')}>关好柜门，交班</button>:
      <div className="stk-pool">{days.map((day,i)=><button key={i} disabled={placed.includes(i)}
        aria-pressed={picked===i} onPointerDown={e=>start(e,i)} onPointerMove={move}
        onPointerUp={e=>release(e)} onPointerCancel={e=>release(e,true)}
        onClick={e=>{if(e.detail===0)choose(i)}}>
        <Milk fresh={!near(i)}/>{day} 天
      </button>)}</div>}
  </>
}

const instructions=['点每盒鲜奶查封口，漏液的放进退货筐。','点两张单据扫码，再输入实际入库盒数。','挑剩 2 天以内的鲜奶，拖到货架，或选中后点排位。']
export function Panel({scene:{index,step},finish}) {
  const [message,setMessage]=useState(null)
  const misses=useRef(0)
  function tell(text,error=false) {
    if(error)misses.current++
    beep(error?190:840)
    setMessage({text,error})
  }
  function done(title,note) {
    beep(1250)
    finish({title,note,bonus:misses.current?0:1})
  }
  const Task=[Receive,Ledger,Display][index]
  return <section className="stk-work">
    <Counter index={index}/>
    <div className="stk-desk">
      <div className="stk-label"><h2>{step.title}</h2><b>早班 {index+1} / 3</b></div>
      <p>{instructions[index]}</p>
      <Task step={step} tell={tell} done={done}/>
      <div className="stk-feedback" role="status" data-error={message?.error}>{message?.text||step.brief}</div>
    </div>
  </section>
}
