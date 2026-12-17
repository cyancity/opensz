import {useLayoutEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {drive} from '../../../drive/store.js'
import {controlLayout,motorMode,touchMode} from '../bicycle.js'
import {reliableTap} from '../reliableTap.js'
import {changePage,describe,draftOf,dragChange,namesOf,problem} from './editor.js'
import {resolveLayout} from './layout.js'
import {resizeChange,resizeDirection} from './resize.js'
import {fixedRegions} from './regions.js'
import {layouts} from './storage.js'
import './editor.css'

const labels={meter:'车速',map:'地图',paddles:'换挡'}
const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}
function initialMode(){
  const mode=touchMode(drive)
  return motorMode(mode)?'car':mode
}

// Inert silhouettes only. Never mount live keys, request steering permission,
// deliver a game command or alter the vehicle while arranging controls.
function Backdrop({layout,view,regions}){
  const {zone,pad,assist,turns}=layout
  const {kind,settings}=view
  const buttons=motorMode(kind)&&settings.steer==='buttons'
  return <div className="tc-fixed" aria-hidden="true">
    {assist?<div className="tc-halves"><span>左转</span><span>右转</span></div>:<>
      <div className="tc-zone" style={zone}>
        <span>{motorMode(kind)?'转向区':'移动区'}</span>
        {!buttons&&<i style={pad}>{motorMode(kind)&&settings.steer==='tilt'?'回正':''}</i>}
      </div>
      {buttons&&<><b style={turns.left}>左转</b><b style={turns.right}>右转</b></>}
    </>}
    {regions.map(({id,...rect},i)=><span key={i} data-region={id} style={rect}>{labels[id]}</span>)}
  </div>
}

export default function LayoutEditor({settings,onExit}){
  const root=useRef(null),field=useRef(null),drag=useRef(null)
  const [size,setSize]=useState({width:0,height:0})
  const [kind,select]=useState(initialMode)
  const [selected,choose]=useState(null)
  const [draft,change]=useState(()=>draftOf(layouts.get()))
  const [note,tell]=useState(null)
  const {profile,history}=draft
  const view=useMemo(()=>({...size,kind,settings,device:profile.device}),[size,kind,settings,profile.device])
  const {page,layout,status}=useMemo(()=>resolveLayout(view,profile),[view,profile])
  const regions=useMemo(()=>view.width>=256&&view.height>=256?
    fixedRegions(view,controlLayout(view.width,view.height,settings,kind)):[],[view,settings,kind])
  const controls=namesOf(kind)
  const target=layout?.buttons[selected]
  function release(){
    const data=drag.current
    if(!data)return
    drag.current=null
    const {button,id}=data
    button.style.removeProperty('transform')
    delete button.dataset.moving
    if(button.hasPointerCapture(id))button.releasePointerCapture(id)
    return data
  }
  useLayoutEffect(()=>{
    const dialog=root.current,box=field.current,vp=window.visualViewport
    const prior=document.activeElement
    dialog.showModal()
    let width=0,height=0
    function resize(){
      dialog.style.width=(vp?.width||innerWidth)+'px'
      dialog.style.height=(vp?.height||innerHeight)+'px'
      if(width===box.clientWidth&&height===box.clientHeight)return
      release()
      width=box.clientWidth;height=box.clientHeight
      setSize({width,height})
      tell(null)
    }
    resize()
    const observer=new ResizeObserver(resize)
    observer.observe(box)
    vp?.addEventListener('resize',resize)
    window.addEventListener('blur',release)
    document.addEventListener('visibilitychange',release)
    return ()=>{
      release()
      observer.disconnect()
      vp?.removeEventListener('resize',resize)
      window.removeEventListener('blur',release)
      document.removeEventListener('visibilitychange',release)
      dialog.close()
      prior?.focus?.({preventScroll:true})
    }
  },[])
  useLayoutEffect(()=>{release();choose(null);tell(null)},[view])

  function focusKey(slot){
    if(drag.current)return
    choose(slot)
    tell(null)
  }
  function scaleKey(direction){
    if(!target||drag.current)return
    const result=resizeChange(draft,view,selected,direction)
    change(result.draft)
    tell(result.error?{error:true,text:result.error}:{text:'保存后生效'})
  }

  function commit(slot,rect,dx,dy){
    const moved=dragChange(draft,view,slot,rect,dx,dy)
    change(moved.draft)
    tell(moved.error?{error:true,text:moved.error}:{text:'已移动，保存后生效'})
  }
  function start(e,slot,rect){
    if(drag.current||!e.isPrimary||e.button!==0)return
    const button=e.currentTarget
    focusKey(slot)
    button.setPointerCapture(e.pointerId)
    drag.current={button,id:e.pointerId,x:e.clientX,y:e.clientY,slot,rect}
    button.dataset.moving='true'
  }
  function move(e){
    const data=drag.current
    if(!data||e.pointerId!==data.id)return
    data.button.style.transform='translate3d('+(e.clientX-data.x)+'px,'+(e.clientY-data.y)+'px,0)'
  }
  function drop(e){
    if(e.pointerId!==drag.current?.id)return
    const data=release()
    const dx=Math.round(e.clientX-data.x),dy=Math.round(e.clientY-data.y)
    if(Math.abs(dx)+Math.abs(dy)>=4)commit(data.slot,data.rect,dx,dy)
  }
  function lost(e){
    if(e.pointerId===drag.current?.id){release();tell(null)}
  }
  function keyboard(e,slot,rect){
    const axis=arrows[e.key]
    if(!axis||drag.current)return
    e.preventDefault()
    choose(slot)
    const step=e.shiftKey?12:2
    commit(slot,rect,axis[0]*step,axis[1]*step)
  }
  function undo(reset){
    release()
    change(changePage(draft,page,reset?null:undefined))
    tell({text:reset?'本页已恢复默认，保存后生效':'已撤销本页上一步'})
  }
  function save(){
    release()
    if(profile!==layouts.get()&&!layouts.save(profile)){
      tell({text:problem.storage,error:true})
      return
    }
    onExit()
  }
  function keydown(e){
    e.stopPropagation()
    const direction=resizeDirection(e)
    if(direction&&target&&e.target.tagName!=='SELECT'){
      e.preventDefault()
      scaleKey(direction)
      return
    }
    if(e.key==='Escape'||e.code==='KeyO'){
      e.preventDefault()
      if(!e.repeat)onExit()
    }
  }
  const guide=!layout?problem.viewport:status==='fallback'?problem.fallback:
    target?describe(kind,selected):
    layout.assist?'单手驾驶 · 上下拖动，点选后按 ± 缩放':
    (status==='compact'?'紧凑预览':layout.portrait?'竖屏':'横屏')+' · 拖动移位，点选后按 ± 缩放'
  return createPortal(<dialog className="tc-editor" ref={root} aria-label="调整位置和大小"
    onCancel={e=>{e.preventDefault();e.stopPropagation();onExit()}} onKeyDown={keydown}
    onContextMenu={e=>e.preventDefault()}>
    <div ref={field} className="tc-field" data-page={page} data-layout={status}>
      <header className="tc-bar" data-selected={target?selected:undefined}>
        <div>
          <button type="button" ref={reliableTap} className="tc-cancel" onClick={onExit}>取消</button>
          <select aria-label="操作模式" value={kind} onChange={e=>{release();select(e.target.value)}}>
            <option value="walk">步行</option><option value="car">驾驶</option><option value="bicycle">单车</option>
          </select>
          <button type="button" ref={reliableTap} className="tc-collapse" onClick={()=>focusKey(null)}>收起</button>
          <button type="button" ref={reliableTap} data-resize="minus" aria-label="缩小所选按键"
            disabled={!target} onClick={()=>scaleKey(-1)}>−</button>
          <button type="button" ref={reliableTap} data-resize="plus" aria-label="放大所选按键"
            disabled={!target} onClick={()=>scaleKey(1)}>+</button>
          <button type="button" ref={reliableTap} className="tc-undo" onClick={()=>undo(false)} disabled={!history[page]?.length}>撤销</button>
          <button type="button" ref={reliableTap} className="tc-reset" onClick={()=>undo(true)} title="恢复本页按钮位置和大小" disabled={!profile.pages[page]}>恢复默认</button>
          <button type="button" ref={reliableTap} className="tc-save" onClick={save}>保存</button>
        </div>
        <p role="status" data-error={note?.error||undefined}>
          {target&&<strong>{controls[selected]} {target.width}px · </strong>}{note?.text||guide}
        </p>
      </header>
      {layout&&<>
        <Backdrop layout={layout} view={view} regions={regions}/>
        {Object.entries(layout.buttons).map(([slot,rect])=>
          <button key={page+slot} className="tc-key" type="button" data-control={slot}
            aria-pressed={selected===slot} aria-description={describe(kind,slot)+'，加减键调整大小'} style={rect}
            onPointerDown={e=>start(e,slot,rect)} onPointerMove={move} onPointerUp={drop}
            onPointerCancel={lost} onLostPointerCapture={lost}
            onFocus={()=>{if(selected!==slot)focusKey(slot)}} onKeyDown={e=>keyboard(e,slot,rect)}
            onClick={e=>{if(e.detail===0)focusKey(slot)}}>
            <span>{controls[slot]}</span>
          </button>)}
      </>}
    </div>
  </dialog>,document.body)
}
