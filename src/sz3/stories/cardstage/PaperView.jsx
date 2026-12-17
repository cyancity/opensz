import React,{useLayoutEffect,useRef,useState} from 'react'
import {onPauseChange} from '../../screen/pause.js'
import {W,H,boards,unfold} from './folds.js'
import {frameAt,preview,duration,beatAt} from './score.js'
import {paint} from './painting.js'
import {createDeck} from './deck.js'
import {hitBoard,dragBoard,sourcePoint} from './operating.js'

function draw(element,d,view){
  const ctx=element?.getContext('2d')
  if(ctx)paint(ctx,d,view)
}

export function Thumbnail({take}){
  const ref=useRef(null)
  useLayoutEffect(()=>{draw(ref.current,take,preview(take))},[take])
  return <canvas aria-hidden="true" ref={ref} width={170} height={103}/>
}

export function Movie({take,autoTail=false}){
  const ref=useRef(null),deck=useRef(null)
  const [readout,display]=useState({time:0,playing:false,caption:'点播放，或逐格看完整场'})
  useLayoutEffect(()=>{
    let previous=-1,running=false
    const render=({time,playing,reduced})=>{
      const view=frameAt(take,time,reduced)
      draw(ref.current,take,view)
      const current=beatAt(time)
      if(previous!==current||running!==playing){
        previous=current
        running=playing
        display({time:current,playing,caption:view.caption})
      }
    }
    const machine=deck.current=createDeck(take,render)
    const poster={...take,dim:''}
    draw(ref.current,poster,preview(poster))
    if(autoTail)machine.play(12,{silent:true})
    return ()=>{machine.dispose();deck.current=null}
  },[take,autoTail])
  const {time,playing,caption}=readout
  return <div className="cs-projection cs-movie" data-cs-frame={time} data-cs-playing={playing}>
    <canvas className="cs-screen" ref={ref} width={W*1.5} height={H*1.5} role="img" aria-label={'纸剧场 · '+caption}/>
    <div className="cs-subtitles">
      <span aria-live={playing?'off':'polite'}>{caption}</span>
      <time>{String(time).padStart(2,'0')} / {duration} s</time>
    </div>
    <div className="cs-film" role="progressbar" aria-label="演出进度" aria-valuenow={time} aria-valuemin={0} aria-valuemax={duration}>
      {Array.from({length:duration},(_,i)=><i key={i} data-lit={i<time}/>)}
    </div>
    <div className="cs-row cs-transport">
      <button type="button" data-cs-action="prev" disabled={time===0} onClick={()=>deck.current?.step(-1)}>上格</button>
      <button type="button" data-cs-action="play" onClick={()=>deck.current?.toggle()}>
        {playing?'Ⅱ 暂停':time===duration?'↻ 重演':time?'▶ 继续':'▶ 播放'}
      </button>
      <button type="button" data-cs-action="next" disabled={time===duration} onClick={()=>deck.current?.step(1)}>下格</button>
      <button type="button" data-cs-action="rewind" disabled={!playing&&time===0} onClick={()=>deck.current?.seek(0)}>回卷</button>
    </div>
  </div>
}

function effect(previous,d){
  if(!previous||previous.attempt!==d.attempt)return null
  if(previous.stage==='fold'&&d.stage==='fold'&&
    boards.some(k=>previous[k].fold!==d[k].fold||previous[k].turn!==d[k].turn)){
    return t=>({shape:unfold(previous,d,t*t*(3-2*t))})
  }
  if(previous.stage==='inspect'&&d.stage==='closed')return t=>({open:1-t})
  if(previous.stage==='closed'&&d.stage==='paper')return t=>({open:t})
  if(d.stage==='player'&&previous.direction===d.direction&&previous.step!==d.step)
    return t=>({step:previous.step+t*(d.step-previous.step)})
  return null
}
const point=(e)=>sourcePoint(e.clientX,e.clientY,e.currentTarget.getBoundingClientRect())

// Only the pointer owner can commit. On an interrupted gesture the saved
// board, not the speculative drag pose, is painted again.
export function PaperView({draft,take,selected,select,rear,commit,enabled,label}){
  const ref=useRef(null),last=useRef(null),gesture=useRef(null)
  const [drag,moving]=useState(null)
  const current=drag?.next||take
  function cancel(){
    const g=gesture.current
    if(!g)return
    gesture.current=null
    if(g.element.hasPointerCapture?.(g.id))g.element.releasePointerCapture(g.id)
    moving(null)
  }
  const ready=enabled&&draft.stage==='fold'&&!rear&&draft===take
  useLayoutEffect(()=>{
    if(!ready){cancel();return}
    const off=onPauseChange(stop=>{if(stop)cancel()})
    window.addEventListener('blur',cancel)
    window.addEventListener('resize',cancel)
    return ()=>{
      off()
      window.removeEventListener('blur',cancel)
      window.removeEventListener('resize',cancel)
      cancel()
    }
  },[ready,draft])
  useLayoutEffect(()=>{
    const options={selected:current.stage==='fold'?selected:'',rear}
    const snap=()=>draw(ref.current,current,preview(current,options))
    const previous=last.current
    last.current=current
    const change=draft===current?effect(previous,current):null
    if(!change||rear||window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches||document.hidden){
      snap()
      return
    }
    let id=null,dead=false
    const start=performance.now(),duration=current.stage==='player'?305:current.stage==='fold'?245:445
    const frame=now=>{
      if(dead)return
      const t=Math.min(1,(now-start)/duration)
      draw(ref.current,current,preview(current,{...options,...change(t)}))
      if(t<1)id=requestAnimationFrame(frame)
    }
    frame(start)
    const off=onPauseChange(stop=>{
      if(stop){dead=true;cancelAnimationFrame(id);snap()}
    })
    return ()=>{off();dead=true;cancelAnimationFrame(id)}
  },[draft,current,selected,rear])
  function down(e){
    if(!ready||e.button!==0||gesture.current)return
    const origin=point(e),board=hitBoard(draft,origin)
    if(!board)return
    select(board)
    if(draft[board].clip)return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current={id:e.pointerId,element:e.currentTarget,origin,board,draft}
  }
  function move(e,release){
    const g=gesture.current
    if(!g||g.id!==e.pointerId)return
    if(!ready||g.draft!==draft){cancel();return}
    const target=point(e)
    const data=dragBoard(draft,g.board,g.origin,target)
    if(!release){moving(data);return}
    cancel()
    if(data?.next&&target[0]>=0&&target[0]<=W&&target[1]>=0&&target[1]<=H)commit(data)
  }
  return <div className="cs-projection">
    <canvas className="cs-screen" ref={ref} data-cs-drag={ready} width={W*1.5} height={H*1.5}
      role="img" aria-label={'纸板舞台 · '+label} onPointerDown={down} onPointerMove={e=>move(e,false)}
      onPointerUp={e=>move(e,true)} onPointerCancel={cancel} onLostPointerCapture={cancel}/>
    <div className="cs-subtitles" aria-live="polite">
      <span>{drag?.occupied?'这个槽已放了另一块纸板':drag?.next?'松开固定位置 · 移出画框取消':label}</span>
    </div>
  </div>
}
