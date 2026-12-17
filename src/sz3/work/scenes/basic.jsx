// 占位场景：各任务的正式场景做好前，先用现场选择 + 确认动作走通流程。
import {useState} from 'react'
import './basic.css'

export function BasicPanel({scene,finish}){
  const [miss,setMiss]=useState(-1)
  if(scene.kind==='step'){
    const st=scene.step
    return <div className="wb-body"><h3>{st.title}</h3><p>{st.brief}</p>
      <div className="wb-choices">{st.choices.map((c,i)=><button key={c} data-miss={miss===i||undefined}
        onClick={()=>i===st.correct?finish({title:st.title+' · 完成'}):setMiss(i)}><b>{String.fromCharCode(65+i)}</b>{c}</button>)}</div>
      {miss>=0&&<p className="wb-hint">再核对一下现场要求。</p>}
    </div>
  }
  return <div className="wb-body"><p>正式场景制作中，先确认完成。</p>
    <button className="wb-go" onClick={()=>finish({})}>完成</button></div>
}
