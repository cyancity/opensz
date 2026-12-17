import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {sz,set,useSz,getState} from './store.js'
import {drive} from '../drive/store.js'
import {LOCS} from './locations.js'
import {taskStep,stepDistance} from './life/contracts.js'
import {clearPin,distanceText,markPlace,navigate} from './life/navigation.js'
import {followSelection,pointerOnMap} from './geo/mapPopup.js'
import {neighbourhood,screenPoint,focusPixel,ruler} from './geo/mapView.js'
import {LabelLayout} from './geo/labelLayout.js'
import {drawBikePins,pickedBike,bikeRevision,bikeAnchor} from './mapBoundary/bikePins.js'
import {currentBoundary,loadBoundary} from './mapBoundary/boundary.js'
import {blitBase,drawDynamic,worldToScreen,fitWorldView,clampZoom,clampPan,getBaseMap,reserveShopPins,pickedShop,pickedExit} from './MapRender.js'
import {pilot} from './autopilot/runtime.js'
import './cityMap.css'

function placeName(view,x,y){
  let nearest=19,name='我的标记'
  const check=(u,v,text)=>{
    const d=Math.hypot(u-x,v-y)*view.pxPerU
    if(d<nearest&&text){nearest=d;name=text.split('·')[0].trim()}
  }
  for(const l of LOCS)if(!l.front||view.pxPerU<=3.2)check(...l.pos,l.name)
  const {landmarks,pois}=getBaseMap()
  for(const p of landmarks)check(p.x,p.z,p.name)
  for(const p of pois.metro)check(p.x,p.z,p.name)
  if(view.pxPerU>3.2)for(const p of pois.icons)check(p.x,p.z,p.name)
  return name
}
export default function CityMap({delivery,paint}){
  const state=useSz()
  const wrap=useRef(null),canvas=useRef(null),viewRef=useRef(null),dpr=useRef(1)
  const pointers=useRef(new Map()),follow=useRef('me'),scaleRef=useRef(null)
  const boxes=useRef(null),lastDrag=useRef(0)
  const bikes=useRef(null),revision=useRef(0)
  const exitPin=useRef(null),shopPins=useRef(null),footRef=useRef(null)
  const [menu,show]=useState(null)
  const [pilotTip,tell]=useState(null)
  useEffect(()=>{
    if(pilotTip){
      const id=setTimeout(()=>tell(null),4400)
      return ()=>clearTimeout(id)
    }
  },[pilotTip])
  const card=useRef(null)
  useLayoutEffect(()=>{
    if(menu&&card.current)return followSelection(wrap.current,card.current,menu.anchor)
  },[menu])
  const pin=state.pin
  const goal=taskStep(state)||delivery
  const redraw=useCallback(()=>{
    const el=canvas.current,view=viewRef.current
    if(!el||!view)return
    if(follow.current==='me'){view.cx=sz.pos[0];view.cz=sz.pos[1]}
    const ctx=el.getContext('2d')
    ctx.setTransform(dpr.current,0,0,dpr.current,0,0)
    ctx.clearRect(0,0,view.w,view.h)
    if(!boxes.current) boxes.current=new LabelLayout(view.w,view.h)
    const labels=boxes.current
    labels.reset(view.w,view.h)
    labels.reserve(...worldToScreen(view,...sz.pos),48,44)
    labels.reserve(view.w-34,136,64,272)
    labels.reserve(115,30,230,62)
    const foot=footRef.current?.firstElementChild
    if(foot){
      const {offsetWidth:w,offsetHeight:h}=foot
      labels.reserve(12+w/2,view.h-30-h/2,w+8,h+4)
    }
    labels.reserve(view.w-102,view.h-15,204,30)
    if(getState().pin)labels.reserve(...worldToScreen(view,...getState().pin.pos),82,54)
    shopPins.current=reserveShopPins(view,labels)
    blitBase(ctx,view,labels)
    exitPin.current=drawDynamic(ctx,view,{labels,shopPins:shopPins.current})
    paint(ctx,view,delivery,true,labels,shopPins.current)
    const current=getState()
    bikes.current=drawBikePins(ctx,view,{labels,player:sz.pos,
      palette:getBaseMap().palette,area:currentBoundary(),
      targets:[taskStep(current),delivery,current.pin,current.route?.target]})
    revision.current=bikeRevision()
    show(current=>{
      if(!current)return current
      const raw=worldToScreen(view,...current.raw)
      if(raw[0]<0||raw[1]<0||raw[0]>view.w||raw[1]>view.h)return null
      const anchor=current.bike?bikeAnchor(bikes.current,current.raw)??raw:raw
      return current.anchor[0]===anchor[0]&&current.anchor[1]===anchor[1]?current:{...current,anchor}
    })
    if(scaleRef.current){
      const scale=ruler(view.pxPerU)
      scaleRef.current.style.width=scale.px+'px'
      scaleRef.current.textContent=scale.text
    }
  },[delivery,paint])
  useEffect(()=>{
    const resize=()=>{
      const el=canvas.current,w=el.clientWidth,h=el.clientHeight
      if(!w||!h)return
      const scale=el.getBoundingClientRect().width/w
      dpr.current=Math.min(2,(window.devicePixelRatio||1)*scale)
      canvas.current.width=Math.max(2,Math.round(w*dpr.current))
      canvas.current.height=Math.max(2,Math.round(h*dpr.current))
      if(follow.current==='all')viewRef.current=fitWorldView(w,h)
      else if(!viewRef.current||follow.current==='me')viewRef.current=neighbourhood(w,h,sz.pos)
      else Object.assign(viewRef.current,{w,h,pxPerU:clampZoom(viewRef.current.pxPerU,w,h)})
      show(null);redraw()
    }
    resize()
    let active=true
    if(!currentBoundary())loadBoundary().then(area=>{if(active&&area)redraw()})
    const ob=new ResizeObserver(resize)
    ob.observe(wrap.current)
    window.addEventListener('resize',resize)
    // The parked map needs the same palette as the minimap after dusk.
    let phase=getBaseMap().palette
    const id=setInterval(()=>{
      if(document.hidden)return
      const next=getBaseMap().palette
      if(next!==phase||revision.current!==bikeRevision()||delivery||drive.mode==='drive'||getState().route)redraw()
      phase=next
    },250)
    return ()=>{active=false;clearInterval(id);ob.disconnect();window.removeEventListener('resize',resize)}
  },[redraw,delivery])
  useEffect(()=>{redraw()},[pin,state.route,redraw])
  const zoom=useCallback((factor,x,y,nx,ny)=>{
    const v=viewRef.current
    if(!v)return
    focusPixel(v,x??v.w*.5,y??v.h*.5,clampZoom(v.pxPerU*factor,v.w,v.h),nx,ny)
    clampPan(v)
    follow.current='free'
    redraw()
  },[redraw])
  const local=e=>pointerOnMap(e,canvas.current.getBoundingClientRect(),viewRef.current)
  useEffect(()=>{
    const el=canvas.current
    const wheel=e=>{
      e.preventDefault()
      const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?360:1)
      zoom(Math.exp(-Math.max(-500,Math.min(500,dy))*.0018),...local(e))
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>el.removeEventListener('wheel',wheel)
  },[zoom])
  function centre(kind){
    const {w,h}=viewRef.current
    const pos=kind==='mark'?pin?.pos:kind==='job'?goal?.pos:sz.pos
    follow.current=kind
    viewRef.current=kind==='all'?fitWorldView(w,h):neighbourhood(w,h,pos||sz.pos)
    show(null);redraw()
  }
  function pick(point,instant=false){
    const view=viewRef.current
    const shop=pickedShop(shopPins.current,...point)
    const bike=!shop&&pickedBike(bikes.current,...point)
    const target=shop||bike||pickedExit(exitPin.current,...point)
    const raw=target?[...target.pos]:screenPoint(view,...point)
    const name=target?.name||placeName(view,...raw)
    tell(null)
    if(instant){
      if(markPlace(raw,name))pilot.leave()
      show(null);redraw();return
    }
    const anchor=bike?bikeAnchor(bikes.current,raw)??point:target?worldToScreen(view,...raw):point
    show({anchor,raw,name,bike:!!bike})
  }
  function down(e){
    e.preventDefault();e.stopPropagation()
    const xy=local(e)
    if(e.button===1){pick(xy,true);return}
    if(e.button!==0)return
    e.currentTarget.setPointerCapture(e.pointerId)
    show(null)
    const pointersNow=pointers.current
    pointersNow.set(e.pointerId,{xy,start:xy,moved:false})
    if(pointersNow.size>1)for(const p of pointersNow.values())p.moved=true
    canvas.current.classList.add('szhud-dragging')
  }
  function drag(e){
    const p=pointers.current.get(e.pointerId)
    if(!p)return
    const next=local(e)
    if(!p.moved&&Math.hypot(next[0]-p.start[0],next[1]-p.start[1])<5)return
    p.moved=true;lastDrag.current=performance.now()
    if(pointers.current.size===2){
      const q=Array.from(pointers.current.values()).find(v=>v!==p).xy
      const before=Math.hypot(q[0]-p.xy[0],q[1]-p.xy[1])
      const after=Math.hypot(q[0]-next[0],q[1]-next[1])
      if(before>5&&after>5)zoom(after/before,(p.xy[0]+q[0])/2,(p.xy[1]+q[1])/2,(next[0]+q[0])/2,(next[1]+q[1])/2)
    }else if(pointers.current.size===1)zoom(1,p.xy[0],p.xy[1],next[0],next[1])
    p.xy=next
  }
  function up(e){
    const p=pointers.current.get(e.pointerId)
    if(!p)return
    pointers.current.delete(e.pointerId)
    if(!pointers.current.size)canvas.current.classList.remove('szhud-dragging')
    if(e.type==='pointerup'&&!p.moved&&e.button===0)pick(local(e))
  }
  const resume=()=>{pilot.leave();clearPin();show(null);if(goal)centre('job');else redraw()}
  const choose=walk=>{
    const target=markPlace(menu.raw,menu.name)
    if(target)pilot.leave()
    show(null);redraw()
    if(walk&&target)navigate(target)
  }
  function driveTo(target){
    const reason=pilot.start(drive.vehicle,getState(),target)
    show(null)
    if(reason){tell({reason});return}
    if(target!==pin&&!markPlace(target.pos,target.name)){
      pilot.leave()
      tell({reason:'请在可玩的区域内选择目的地'})
      return
    }
    set({panel:null})
  }
  const inCar=drive.mode==='drive'&&drive.vehicle?.kind==='car'
  return <div className="szhud-bigmap city-atlas" ref={wrap} role="dialog" aria-label="城市地图"
    onClick={e=>e.stopPropagation()} onContextMenu={e=>e.preventDefault()} onAuxClick={e=>e.preventDefault()}>
    <canvas ref={canvas} aria-label="地图，点按选择地点" onPointerDown={down} onPointerMove={drag}
      onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
      onContextMenu={e=>{e.preventDefault();if(e.pointerType!=='touch'||performance.now()-lastDrag.current>300)pick(local(e))}}/>
    <div className="atlas-title"><span>北 ↑</span><b>深圳 · 福田</b><i ref={scaleRef}/></div>
    <div className="atlas-tools">
      <button aria-label="关闭地图" title="关闭地图 (M)" onClick={()=>set({panel:null})}>×</button>
      <button aria-label="放大" title="放大" onClick={()=>zoom(1.45)}>+</button>
      <button aria-label="缩小" title="缩小" onClick={()=>zoom(1/1.45)}>−</button>
      <button aria-label="回到我的位置" title="回到我的位置" onClick={()=>centre('me')}>◎</button>
      <button className="atlas-all" onClick={()=>centre('all')}>全城</button>
    </div>
    <div className="atlas-foot" ref={footRef}>
      {pin&&<div className="atlas-pin">
        <button className="atlas-name" title="定位到标记" onClick={()=>centre('mark')}>⚑　{pin.name}　{distanceText(stepDistance(pin,sz.pos))}</button>
        {drive.mode!=='drive'&&!state.job&&!state.task?.until&&<button className="atlas-go" onClick={()=>navigate(pin)}>步行带路</button>}
        {inCar&&<button className="atlas-go" onClick={()=>driveTo(pin)}>自动驾驶</button>}
        <button onClick={resume}>{goal?'恢复任务导航':'清除标记'}</button>
      </div>}
      {!pin&&goal&&<button className="atlas-job" onClick={()=>centre('job')}>◆　{goal.name}　{distanceText(stepDistance(goal,sz.pos))}</button>}
    </div>
    <button className="atlas-credit" type="button" title="制作与许可"
      onClick={()=>window.dispatchEvent(new Event('sz-credits'))}>地图数据 © OpenStreetMap 贡献者</button>
    {pilotTip&&<div className="atlas-pilot-tip" role="status">{pilotTip.reason}</div>}
    {menu&&<span className="atlas-selection" aria-hidden="true" style={{left:menu.anchor[0],top:menu.anchor[1]}}/>}
    {menu&&<div className="atlas-menu" ref={card} role="menu" aria-label={menu.name}>
      <div><b>{menu.name==='我的标记'?'选中位置':menu.name}</b><small>{distanceText(Math.hypot(menu.raw[0]-sz.pos[0],menu.raw[1]-sz.pos[1]))}</small></div>
      <button role="menuitem" onClick={()=>choose(false)}>标记此处</button>
      {inCar?<button role="menuitem" className="atlas-pilot" onClick={()=>driveTo({pos:menu.raw,name:menu.name})}>自动驾驶</button>:
        <button role="menuitem" disabled={drive.mode==='drive'||!!state.job||!!state.task?.until} onClick={()=>choose(true)}>步行去这里</button>}
      <button role="menuitem" onClick={()=>show(null)}>取消</button>
    </div>}
    <div className="szhud-bigmap-tip"><span>中键标记　·　右键选项　·　滚轮缩放　·　M 关闭</span><em>点按地图标记地点　·　双指缩放</em></div>
  </div>
}
