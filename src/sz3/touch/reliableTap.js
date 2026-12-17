// A second thumb, or the first tap straight after a drag, may not produce
// a compatibility click. Only take ownership of small, stationary taps on
// game buttons. The ordinary click path remains available to AT and mice.
export function reliableTap(button){
  if(!button)return
  let active
  const start=e=>{
    if(active||button.disabled||e.changedTouches.length!==1){
      active=null
      return
    }
    const {identifier:id,clientX:x,clientY:y}=e.changedTouches[0]
    active={id,x,y}
  }
  const cancel=()=>{active=null}
  const track=e=>{
    if(!active)return
    for(const point of e.changedTouches){
      if(point.identifier!==active.id)continue
      if(Math.hypot(point.clientX-active.x,point.clientY-active.y)>12){
        cancel()
        return
      }
      return point
    }
  }
  const end=e=>{
    const point=track(e)
    if(!point)return
    cancel()
    if(!e.cancelable||e.defaultPrevented||button.disabled||!button.isConnected)return
    const rect=button.getBoundingClientRect()
    if(point.clientX<rect.left||point.clientX>rect.right||
       point.clientY<rect.top||point.clientY>rect.bottom)return
    e.preventDefault()
    button.click()
  }
  const handlers={touchstart:start,touchmove:track,touchend:end,touchcancel:cancel}
  for(const [name,fn] of Object.entries(handlers))button.addEventListener(name,fn,{passive:name!=='touchend'})
  return ()=>{
    for(const [name,fn] of Object.entries(handlers))button.removeEventListener(name,fn)
  }
}
