// Map coordinates, overlays and hit targets use unzoomed layout pixels.
// Device pixels belong exclusively to the canvas backing store.
export function pointerOnMap(point,rect,view){
  return [(point.clientX-rect.left)*view.w/rect.width,(point.clientY-rect.top)*view.h/rect.height]
}
const clamp=(x,lo,hi)=>Math.min(Math.max(lo,hi),Math.max(lo,x))
export function visibleMapArea(rect,{w,h},viewport){
  if(!rect?.width||!rect?.height||!viewport?.width||!viewport?.height){
    return {w,h,left:0,top:0,right:w,bottom:h}
  }
  const sx=w/rect.width,sy=h/rect.height
  const vx=viewport.left??0,vy=viewport.top??0
  const left=clamp((vx-rect.left)*sx,0,w)
  const top=clamp((vy-rect.top)*sy,0,h)
  const right=clamp((vx+viewport.width-rect.left)*sx,left,w)
  const bottom=clamp((vy+viewport.height-rect.top)*sy,top,h)
  return {w,h,left,top,right,bottom}
}
export function popupPosition(area,[x,y],width,height,reserved=[]){
  const gap=18,pad=9
  const minX=area.left??0,minY=area.top??0
  const maxX=area.right??area.w,maxY=area.bottom??area.h
  const padX=Math.min(pad,Math.max(0,(maxX-minX-width)/2))
  const padY=Math.min(pad,Math.max(0,(maxY-minY-height)/2))
  const loX=minX+padX,hiX=Math.max(loX,maxX-width-padX)
  const loY=minY+padY,hiY=Math.max(loY,maxY-height-padY)
  const clearBottom=reserved.reduce(
    (lim,r)=>(r.left<=x&&r.right>=x&&r.top>=y?Math.min(lim,r.top-6):lim),
    maxY-padY,
  )
  const preferAbove=y+gap+height>clearBottom&&y-gap-height>=loY
  const xs=[x+gap,x-gap-width,x-width/2,x-width+25,x-25]
  const ys=[y-height/2,y-gap-height,y+gap,y-25,y-height+25]
  for(const r of reserved){
    xs.push(r.left-width-6,r.right+6)
    ys.push(r.top-height-6,r.bottom+6)
  }
  let best=Infinity,place
  for(const a of xs)for(const b of ys){
    const left=clamp(a,loX,hiX),top=clamp(b,loY,hiY)
    const right=left+width,bottom=top+height
    const distance=Math.hypot(Math.max(0,left-x,x-right),Math.max(0,top-y,y-bottom))
    const offset=Math.hypot(x-left-width/2,y-top-height/2)
    // Prefer the nearest clear side, flip above near the bottom, and keep the marker visible.
    let score=Math.abs(distance-gap)*4+offset*.1+(distance<gap-1?1e4:0)+(preferAbove&&bottom>y?40:0)
    for(const r of reserved){
      const overlapX=Math.min(right,r.right)-Math.max(left,r.left)
      const overlapY=Math.min(bottom,r.bottom)-Math.max(top,r.top)
      if(overlapX>0&&overlapY>0)score+=1e5+overlapX*overlapY
    }
    if(score<best){best=score;place={left,top}}
  }
  return place
}
const AVOID_SEL='.atlas-tools,.atlas-foot>*,.atlas-credit,.atlas-title,.szhud-bigmap-tip'
const OBSERVE_SEL='.atlas-tools,.atlas-foot,.atlas-credit,.atlas-title,.szhud-bigmap-tip'
export function followSelection(map,menu,point){
  const update=()=>{
    const rect=map.getBoundingClientRect()
    const w=map.clientWidth,h=map.clientHeight
    if(!rect.width||!rect.height)return
    const sx=w/rect.width,sy=h/rect.height
    const avoid=[]
    for(const el of map.querySelectorAll(AVOID_SEL)){
      const r=el.getBoundingClientRect()
      if(!r.width||!r.height)continue
      avoid.push({left:(r.left-rect.left)*sx,right:(r.right-rect.left)*sx,
        top:(r.top-rect.top)*sy,bottom:(r.bottom-rect.top)*sy})
    }
    const vv=globalThis.visualViewport
    const viewport=vv
      ?{left:vv.offsetLeft,top:vv.offsetTop,width:vv.width,height:vv.height}
      :{left:0,top:0,width:globalThis.innerWidth||0,height:globalThis.innerHeight||0}
    const area=visibleMapArea(rect,{w,h},viewport)
    const box=menu.getBoundingClientRect()
    const pos=popupPosition(area,point,box.width*sx,box.height*sy,avoid)
    Object.assign(menu.style,{left:pos.left+'px',top:pos.top+'px',visibility:'visible'})
  }
  update()
  const obs=new ResizeObserver(update)
  obs.observe(map)
  obs.observe(menu)
  for(const el of map.querySelectorAll(OBSERVE_SEL))obs.observe(el)
  window.addEventListener('resize',update)
  globalThis.visualViewport?.addEventListener('resize',update)
  return ()=>{
    obs.disconnect()
    window.removeEventListener('resize',update)
    globalThis.visualViewport?.removeEventListener('resize',update)
  }
}
