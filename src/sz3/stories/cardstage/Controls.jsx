import React,{useLayoutEffect,useRef,useState} from 'react'
import {onPauseChange} from '../../screen/pause.js'
import {boards,faceNames,foldNames,boardNames,changeBoard,oneHint,backRow} from './folds.js'
import {orders,directions} from './story.js'

const slotNames=['左槽','中槽','右槽']
export const lightNames=['灯熄','低 · 一档','低 · 二档','高 · 三档','高 · 四档']

export function Folding({d,id,select,commit,rear,turnView,offer,show}){
  const p=d[id],other=id==='roof'?'stairs':'roof'
  const [help,request]=useState(null)
  const level=d===help?.draft?help.level:0
  const check=backRow(d),hint=oneHint(d)
  const described=level===1?(check.ok?'形状搭好了，还有纸板没夹住。':check.tip):hint?.text
  function set(field,value){commit({id,field,value})}
  function explain(){
    if(level<2){request({draft:d,level:level+1});return}
    if(offer?.source==='hint'){show(null);return}
    select(hint.id)
    show({source:'hint',draft:d,next:changeBoard(d,hint.id,hint.field,hint.value)})
  }
  return <div className="cs-controls">
    <div className="cs-row" role="group" aria-label="选择纸板">
      {boards.map(b=><button type="button" key={b} data-cs-board={b} data-id={b}
        aria-pressed={b===id} onClick={()=>select(b)}>{boardNames[b]}{d[b].clip?' ✓':''}</button>)}
    </div>
    <div className="cs-row" role="group" aria-label="选择槽位">
      {slotNames.map((name,i)=><button type="button" data-cs-slot={i} key={name}
        aria-pressed={i===p.slot} disabled={p.clip||d[other].slot===i}
        onClick={()=>set('slot',i)}>{name}{d[other].slot===i?' · 占':''}</button>)}
    </div>
    <div className="cs-row" role="group" aria-label="折法">
      {foldNames[id].map((name,i)=><button type="button" key={name} data-cs-fold={i}
        aria-pressed={i===p.fold} disabled={p.clip} onClick={()=>set('fold',i)}>{name}</button>)}
    </div>
    <div className="cs-row">
      <button type="button" disabled={p.clip} data-cs-action="turn"
        onClick={()=>set('turn',(p.turn+1)%4)}>↻ 转一格 · {faceNames[p.turn]}</button>
      <button type="button" data-cs-action="clip" aria-pressed={p.clip}
        onClick={()=>set('clip',!p.clip)}>{p.clip?'松开夹子':'夹好这块'}</button>
    </div>
    <div className="cs-row cs-quiet">
      <button type="button" data-cs-action="rear" aria-pressed={rear} onClick={turnView}>{rear?'看正面':'后排预览'}</button>
      {hint&&<button type="button" data-cs-action="hint" onClick={explain}>
        {level===0?'哪里不对':level===1?'怎么调':offer?.source==='hint'?'撤回演示':'一步示范'}
      </button>}
    </div>
    {level>0&&hint&&<p className="cs-advice" role="status">{described}
      {offer?.source==='hint'&&' 仅示范，请自己操作一次。'}</p>}
  </div>
}

export function Light({d,commit,changeLevel,level}){
  const holding=useRef(null)
  function cancel(){
    const g=holding.current
    if(!g)return
    holding.current=null
    if(g.element.hasPointerCapture?.(g.id))g.element.releasePointerCapture(g.id)
    changeLevel(null)
  }
  useLayoutEffect(()=>{
    const off=onPauseChange(stop=>{if(stop)cancel()})
    window.addEventListener('blur',cancel)
    window.addEventListener('resize',cancel)
    return ()=>{
      off()
      window.removeEventListener('blur',cancel)
      window.removeEventListener('resize',cancel)
      cancel()
    }
  },[d])
  function down(e){
    if(holding.current||e.button!==0)return
    e.currentTarget.setPointerCapture(e.pointerId)
    holding.current={id:e.pointerId,element:e.currentTarget,draft:d}
  }
  function end(e){
    if(e.pointerId!==holding.current?.id)return
    const value=e.currentTarget.valueAsNumber,g=holding.current
    cancel()
    if(g.draft===d&&value!==d.level)commit(value)
  }
  return <div className="cs-controls">
    <div className="cs-marks"><b>台阶 · {d.low?'已锁 '+d.low+' 档':'选 1 或 2'}</b><b>檐口 · 选 3 或 4</b></div>
    <input type="range" min="0" max="4" step="1" aria-label="纸剧场灯档" aria-valuetext={lightNames[level]}
      value={level} onPointerDown={down} onPointerUp={end} onPointerCancel={cancel} onLostPointerCapture={cancel}
      onChange={e=>holding.current?changeLevel(e.target.valueAsNumber):commit(e.target.valueAsNumber)}/>
    <div className="cs-row" role="group" aria-label="选择灯档">
      {lightNames.map((name,i)=><button type="button" key={i} data-cs-light={i} aria-label={name}
        aria-pressed={i===level} onClick={()=>commit(i)}>{i||'熄'}</button>)}
    </div>
    <small>{d.low?'低档已夹住，调亮檐口。':'先留住照见台阶的光。'}可拖灯杆，也可以点档位。</small>
  </div>
}

export function PlayerStep({d,commit}){
  return <div className="cs-controls">
    <div className="cs-row" role="group" aria-label="纸人走向">
      {Object.entries(directions).map(([id,title])=><button type="button" data-cs-direction={id} key={id}
        aria-pressed={d.direction===id} disabled={d.step>0} onClick={()=>commit(id)}>{title}</button>)}
    </div>
    {d.direction&&<>
      <div className="cs-path" data-down={d.direction==='down'} aria-label={'纸人走了 '+d.step+' 格'}>
        {Array.from({length:6},(_,i)=><i key={i} data-lit={i<d.step}
          style={{height:(12+(d.direction==='down'?5-i:i)*4)+'px'}}>{i+1}</i>)}
      </div>
      <div className="cs-row">
        <button type="button" data-cs-action="undo" disabled={!d.step} onClick={()=>commit(d.step-1)}>退一格</button>
        <button type="button" data-cs-action="step" className={d.step===6?'':'cs-primary'} disabled={d.step===6}
          onClick={()=>commit(d.step+1)}>{d.step===6?'已走完':d.direction==='up'?'上一级':'下一级'} · {d.step}/6</button>
      </div>
    </>}
  </div>
}

export function Dimming({d,commit}){
  return <div className="cs-row" role="group" aria-label="收光顺序">
    {Object.entries(orders).map(([id,title])=><button type="button" data-cs-dim={id} key={id}
      aria-pressed={d.dim===id} onClick={()=>commit(id)}>{title}</button>)}
  </div>
}
