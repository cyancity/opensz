import {useEffect,useState} from 'react'
import {markCompanion} from './meetingPin.js'
import {view} from '../guide/camera.js'
import {sz} from '../store.js'
import {circle} from './runtime.js'
import {cameraBearing} from './bearing.js'
import {companionTarget} from './meetingPath.js'

function read(id,roof){
  const where=companionTarget(circle,id,roof?null:sz.pos,roof?undefined:cameraBearing(view.camera))
  if(where.scene==='away')return {note:'暂离'}
  if(where.m==null||roof&&where.scene!=='roof'||!roof&&where.scene==='roof'){
    return {note:where.scene==='roof'?'在天台 · 去天台见面':'在福田街头 · 返回福田'}
  }
  const {direction,note}=where
  return {direction,note,mark:!roof&&!!where.point}
}

export default function Relative({peer,roof,close}){
  const id=peer.id
  const [shown,show]=useState(()=>peer.online?read(id,roof):{})
  useEffect(()=>{
    if(!peer.online)return
    function refresh(){
      const next=read(id,roof)
      show(prev=>prev.direction===next.direction&&prev.note===next.note&&prev.mark===next.mark?prev:next)
    }
    refresh()
    const timer=setInterval(refresh,520)
    return ()=>clearInterval(timer)
  },[id,peer.online,roof])
  if(!peer.online)return <small>短暂离线</small>
  function mark(){
    // Revalidate the latest visible frame before replacing a player's pin.
    const current=read(id,roof)
    if(!current.mark){show(current);return}
    if(markCompanion(circle,peer))close()
  }
  const {direction,note}=shown
  return <>
    {shown.mark?<button onClick={mark} aria-label={'标记碰面点 '+direction}
      title="仅本次同行有效，停止带路，保留原委托">{direction} · 临时标记</button>:
      direction&&<small>{direction}</small>}
    {note&&<small>{note}</small>}
  </>
}
