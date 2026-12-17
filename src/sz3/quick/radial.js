// QuickWheel and the gesture dial both start at twelve and run clockwise.
export function sectorIndex(dx,dy,count,deadZone=0){
  if(!Number.isInteger(count)||count<1||!Number.isFinite(dx)||!Number.isFinite(dy)||
    Math.hypot(dx,dy)<=deadZone)return -1
  return (Math.round(Math.atan2(dx,-dy)*count/(2*Math.PI))+count)%count
}

// Keep the SVG order even when an unavailable sector is between two choices.
export function stepSector(items,current,step){
  const count=items.length
  let index=items.findIndex(item=>item.id===current)
  if(index<0&&step<0)index=0
  for(let n=0;n<count;n++){
    index=(index+step+count)%count
    if(!items[index].reason)return items[index].id
  }
}

// Measure the visible dial, not the event target (often the captured canvas).
// Before React mounts, mirror the CSS size and centred position.
export function project(win,dialog,point,items){
  const box=dialog?.getBoundingClientRect?.()
  const width=box?.width||Math.min(420,win.innerWidth*.94,win.innerHeight*.94)
  const cx=box?.width?box.left+box.width/2:win.innerWidth/2
  const cy=box?.height?box.top+box.height/2:win.innerHeight/2
  const x=point.locked?point.x:point.x-cx
  const y=point.locked?point.y:point.y-cy
  // The inner edge of QuickWheel's sectors is r=83 in a 420 unit viewBox.
  return items[sectorIndex(x,y,items.length,width*83/420)]?.id??null
}

export function startDrag(event,locked){
  const {button,pointerId,clientX,clientY}=event
  const point={locked,x:locked?0:clientX,y:locked?0:clientY}
  let moved=false,stream
  return {
    button,pointerId,point,
    matches:e=>(!e.pointerType||e.pointerType==='mouse')&&
      (pointerId==null||e.pointerId==null||e.pointerId===pointerId),
    move(e){
      if(locked){
        // One physical movement can generate both pointermove and mousemove.
        // Keep the first working stream, including in mouse-only hosts.
        if(e.type==='pointermove'||e.type==='mousemove'){
          if(!stream&&(e.movementX||e.movementY))stream=e.type
          if(stream===e.type){
            point.x+=e.movementX||0
            point.y+=e.movementY||0
          }
        }
      }else if(Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)){
        point.x=e.clientX
        point.y=e.clientY
      }
      moved ||= Math.hypot(point.x-(locked?0:clientX),point.y-(locked?0:clientY))>=5
      return moved
    }
  }
}

// A release can synchronously unmount the HUD and open the map. Swallow only
// this press's compatibility events, even across that unmount. A new press
// always belongs to its own target.
export function guardRelease(win,drag){
  const controller=new AbortController()
  const options={signal:controller.signal,capture:true}
  const timer=setTimeout(clear,450)
  function clear(){
    clearTimeout(timer)
    controller.abort()
  }
  function block(e){
    if(e.button!==drag.button||!drag.matches(e))return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  for(const type of ['pointerdown','mousedown','pagehide'])win.addEventListener(type,clear,options)
  for(const type of ['pointerup','mouseup','auxclick','contextmenu','click','dblclick']){
    win.addEventListener(type,block,options)
  }
}
