import React,{useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react'
import {sz} from '../store.js'
import {drive} from '../../drive/store.js'
import {directionTo} from '../hud/markers.js'
import {spots,spotFor,approach} from './places.js'
import {postcards} from './runtime.js'
import {album} from './album.js'
import './postcard.css'

export {postcards}
const useWalk=()=>useSyncExternalStore(postcards.subscribe,postcards.getState,postcards.getState)
const count=stamps=>spots.filter(p=>stamps[p.id]).length
const badge=mark=>['','已拍','合影','两种构图'][mark]||''
const destination=place=>approach(place,...sz.pos)

// Each thumbnail is a typographic index, not a substitute for a real shot.
function IndexMark({spot}){
  return <span className="pc-illustration" data-pattern={spot.layout} aria-hidden="true">
    <i/><i/><i/><i/>
  </span>
}

function Print({spot,back}){
  const [src,display]=useState(''),[status,message]=useState('正在打开本机相册…')
  const [confirm,confirmErase]=useState(false)
  useEffect(()=>{
    let keep=true,url=''
    album.read(spot.id).then(blob=>{
      if(!keep)return
      if(!blob){message('这处还没存照片。下次拍好后，点「收入城市相册」。');return}
      url=URL.createObjectURL(blob)
      display(url)
      message('')
    }).catch(()=>{if(keep)message('暂时打不开本机相册。')})
    return ()=>{keep=false;if(url)URL.revokeObjectURL(url)}
  },[spot.id])
  async function erase(){
    if(!confirm)return confirmErase(true)
    try{
      await album.erase(spot.id,true)
      display('')
      message('已删除这张本机照片，散步进度仍保留。')
    }catch{message('删除失败，请重试。')}
  }
  return <div className="pc-panel">
    <b>{spot.title} · {spot.place}</b>
    {src&&<img className="pc-print" src={src} alt={spot.subject+'的本机照片'}/>}
    <p role="status">{status||spot.story}</p>
    <div className="pc-actions">
      <button type="button" onClick={back}>返回取景点</button>
      {src&&<button type="button" className="pc-erase" onClick={erase}>{confirm?'确认删除':'删除这张'}</button>}
    </div>
  </div>
}

export function PostcardBook({onClose,onCamera}){
  const {active,stamps,temporary}=useWalk()
  const order=useMemo(()=>[...spots].sort((a,b)=>destination(a).distance-destination(b).distance),[])
  const [selected,select]=useState(active?.id||order.find(p=>!stamps[p.id])?.id||order[0].id)
  const [mode,chooseMode]=useState(active?.mode||'solo')
  const [reading,read]=useState(false)
  const panel=useRef(null)
  const spot=spotFor(selected)
  const place=destination(spot)
  const current=spotFor(active?.id)
  function choose(id){
    select(id)
    panel.current?.scrollIntoView({block:'nearest'})
  }
  function begin(camera){
    if(!postcards.start(selected,mode))return
    if(camera)onCamera()
    else onClose()
  }
  if(reading)return <Print spot={spot} back={()=>read(false)}/>
  return <section className="pc-panel" data-pc-book="" aria-label="取景散步">
    <div className="pc-progress"><strong>{count(stamps)} / {spots.length} 处</strong>
      <span>{count(stamps)===spots.length?'五处已集齐，随时复拍':'就近排列 · 顺序随你'}</span></div>
    <div className="pc-ticks" aria-hidden="true">{spots.map(p=><i key={p.id} data-lit={!!stamps[p.id]}/>)}</div>
    <div ref={panel} className="pc-feature" data-site={spot.id}>
      <div className="pc-byline">
        <IndexMark spot={spot}/>
        <div><strong>{spot.title}</strong><span>{spot.subject} · {place.label}</span></div>
      </div>
      <p>{spot.where}。{mode==='pair'&&spot.portrait?'把楼身中下段留在肩膀一侧。':spot.compose}拖动镜头，让光点进框。</p>
      <div className="pc-tabs" aria-label="取景方式">
        <button type="button" aria-pressed={mode==='solo'} onClick={()=>chooseMode('solo')}>自由取景</button>
        <button type="button" aria-pressed={mode==='pair'} onClick={()=>chooseMode('pair')}>好友合影</button>
      </div>
      {mode==='pair'&&<p>街坊合影需先交换名片，再切自拍。真人合影请先放下手机，在「同行」私聊里邀请朋友，等对方同意后打开合影相机。</p>}
      <div className="pc-actions">
        <button type="button" onClick={()=>begin(false)}>{place.here?'放下手机调整站位':'步行找机位'}</button>
        <button type="button" className="pc-primary" onClick={()=>begin(true)}>打开相机</button>
      </div>
      {stamps[selected]&&<button type="button" className="pc-link" onClick={()=>read(true)}>回看本机照片 ›</button>}
    </div>
    {current&&<button className="pc-stop" type="button" onClick={postcards.stop}>
      <span>取景中 · {current.place}</span><b>退出散步</b>
    </button>}
    <div className="pc-places" aria-label="选择取景点">
      {order.map(p=><button key={p.id} type="button" aria-pressed={selected===p.id} data-pc-site={p.id}
        onClick={()=>choose(p.id)}>
        <IndexMark spot={p}/>
        <span>{p.place}<small>{p.title}</small></span>
        <span className="pc-distance">{destination(p).label}<small>{badge(stamps[p.id])}</small></span>
      </button>)}
    </div>
    <p>方向和直线距离仅供参考，请走人行道和过街设施。散步不会替换路线、任务或标记。</p>
    <p>{temporary?'本机存储不可用，进度仅在本页保留。':'进度按角色存于本机。'}照片需另行确认保存。</p>
  </section>
}

function FrameGuide({spot,mode}){
  const [check,setCheck]=useState(null)
  useEffect(()=>{
    const read=()=>{
      if(document.hidden)return
      const next=postcards.inspect()
      setCheck(prev=>prev?.kind===next?.kind&&prev?.text===next?.text&&
        prev?.goal?.[0]===next?.goal?.[0]&&prev?.goal?.[1]===next?.goal?.[1]&&
        prev?.marker?.[0]===next?.marker?.[0]&&prev?.marker?.[1]===next?.marker?.[1]?prev:next)
    }
    // Wait for the existing Viewfinder to activate its lens. No extra WebGL
    // pass, GPU readback or timer when the viewfinder is unmounted.
    read()
    const timer=setInterval(read,mode==='pair'?180:130)
    return ()=>clearInterval(timer)
  },[spot,mode])
  if(!check)return null
  const at=([x,y])=>({left:(50+x*50)+'%',top:(50-y*50)+'%'})
  return <div className="pc-frame" data-kind={check.kind} data-ready={check.ok}>
    <div className="pc-instruction" role="status">
      <strong>{spot.subject}</strong><span>{check.text}</span>
    </div>
    {check.goal&&<i className="pc-sight" aria-hidden="true" style={{...at(check.goal),
      width:check.bounds[0]*100+'%',height:check.bounds[1]*100+'%'}}/>}
    {check.marker&&<i className="pc-dot" aria-hidden="true" style={at(check.marker)}/>}
  </div>
}

export function PostcardFrame(){
  const {active}=useWalk()
  return active?<FrameGuide spot={spotFor(active.id)} mode={active.mode}/>:null
}

export function PostcardResult({image,onBook}){
  const {result,stamps,temporary}=useWalk()
  const [step,setStep]=useState(null)
  const confirmation=useRef(null)
  if(!result||!image)return null
  const phase=step?.result===result?step.phase:''
  const setPhase=phase=>setStep({result,phase})
  const spot=spotFor(result.id)
  async function save(){
    if(postcards.getState().result!==result||!result.ok)return
    if(!phase||phase==='error'){
      confirmation.current={result,phase:'confirm'}
      return setStep(confirmation.current)
    }
    // Consume this prompt once, even if encoding fails and the user retries.
    if(phase!=='confirm'||confirmation.current!==step)return
    confirmation.current=null
    setPhase('writing')
    try{await album.save(spot.id,image,true);setPhase('saved')}
    catch{setPhase('error')}
  }
  return <section className="pc-panel pc-result" data-pc-state={phase} data-pc-result={result.ok?'complete':'retry'}>
    <strong>{result.ok?spot.title+' · '+count(stamps)+' / '+spots.length:'还差一点 · '+spot.place}</strong>
    <p role="status">{result.ok?spot.story:result.text+(result.player?'。重拍合影需重新邀请。':'。这张可以留作普通照片。')}</p>
    {result.ok&&<p>{temporary?'进度仅在本页有效。':''}
      {phase==='saved'?'已收入本机城市相册。可在取景点回看或删除。':
        phase==='error'?'本机相册暂不可用，请稍后重试。':
        phase==='confirm'?'只存在这台设备。每处保留一张，会替换旧照片。':'照片尚未保存。'}
      {phase!=='saved'&&phase!=='writing'&&result.player&&'收藏这张真人合影前，请另行征得对方同意。'}</p>}
    <div className="pc-actions">
      <button type="button" onClick={()=>{if(result.ok)postcards.stop();onBook()}}>城市相册</button>
      {result.ok&&phase!=='saved'&&<button type="button" disabled={phase==='writing'} className="pc-primary" onClick={save}>
        {phase==='confirm'?(result.player?'已获同意，保存':'确认保存到本机'):phase==='writing'?'保存中…':'收入城市相册'}
      </button>}
    </div>
  </section>
}

function WalkingHint({spot}){
  const [mini,fold]=useState(false)
  const info=()=>{
    if(drive.mode!=='walk')return null
    const pos=destination(spot),[tx,,tz]=spot.points[0]
    const target=pos.here?[tx,tz]:spot.zone
    const heading=sz.viewYaw==null?sz.yaw:sz.viewYaw+Math.PI
    const {glyph,label}=directionTo(sz.pos,target,heading)
    return {glyph,label,text:pos.here?'朝'+pos.bearing+'取景':pos.label}
  }
  const [hint,setHint]=useState(info)
  useEffect(()=>{
    const timer=setInterval(()=>{
      if(document.hidden)return
      const next=info()
      setHint(old=>old?.text===next?.text&&old?.glyph===next?.glyph?old:next)
    },360)
    return ()=>clearInterval(timer)
  },[spot])
  if(!hint)return null
  return <div className="pc-hint" data-hud-control="postcard" data-mini={mini}>
    <button type="button" className="pc-toggle lens" aria-expanded={!mini} onClick={()=>fold(!mini)}
      aria-label={(mini?'展开':'收起')+'取景提示 · '+spot.place+' · '+hint.text+' · '+hint.label}>
      <span aria-hidden="true">▣</span>{!mini&&<span>{spot.place} · {hint.text}</span>}<b>{hint.glyph}</b>
    </button>
    {!mini&&<button type="button" className="pc-end lens" aria-label="退出取景散步" onClick={postcards.stop}>×</button>}
  </div>
}

export function PostcardHint(){
  const {active,result}=useWalk()
  return active&&!result?.ok?<WalkingHint key={active.id} spot={spotFor(active.id)}/>:null
}
