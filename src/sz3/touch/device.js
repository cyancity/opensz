// Prefer the primary pointer over a touch-capable panel attached to a laptop.
// A real touchscreen press can still switch a hybrid to touch mode immediately.
export function useTouchDevice({flag,coarse,fine,hover,points,tablet,touched}){
  if(flag==='0'||flag==='1')return flag==='1'
  if(touched)return true
  if(fine&&hover&&!tablet)return false
  return !!(coarse||tablet||points>0)
}

let owner,queries,touched=false,detach
const fingers=new Set(),subscribers=new Set()
function media(win){
  if(owner!==win){
    detach?.()
    detach=null
    subscribers.clear()
    fingers.clear()
    owner=win
    touched=false
    queries=['(pointer: coarse)','(pointer: fine)','(hover: hover)'].map(q=>win.matchMedia?.(q))
  }
  return queries
}
export function wantsTouch(){
  if(typeof window==='undefined')return false
  const [coarse,fine,hover]=media(window)
  const nav=window.navigator||globalThis.navigator
  const points=nav?.maxTouchPoints||0
  const tablet=points>1&&(nav?.platform==='MacIntel'||/iPad|iPhone|Android/i.test(nav?.userAgent))
  return useTouchDevice({flag:new URLSearchParams(window.location?.search).get('touch'),points,tablet,
    coarse:coarse?.matches,fine:fine?.matches,hover:hover?.matches,touched})
}

function sync(){
  owner.document?.documentElement?.classList?.toggle('city-touch',wantsTouch())
  for(const notify of subscribers)notify()
}

// The joystick is a sibling of the canvas. The first wheel event may still
// target it, even when the mouse has already taken over from touch.
export function takeMouse(e){
  if(fingers.size||e.sourceCapabilities?.firesTouchEvents)return false
  if(touched){touched=false;sync()}
  return true
}

function listen(win,devices){
  const flag=new URLSearchParams(win.location?.search).get('touch')
  const auto=flag!=='0'&&flag!=='1'
  function move(e){
    if(touched&&e.pointerType==='mouse')takeMouse(e)
  }
  function press(e){
    if(e.pointerType!=='touch')return move(e)
    if(e.pointerId!=null)fingers.add(e.pointerId)
    if(auto&&!touched){touched=true;sync()}
  }
  const release=e=>fingers.delete(e.pointerId)
  const reset=()=>fingers.clear()
  const events={pointerdown:press,pointerup:release,pointercancel:release,blur:reset,pagehide:reset}
  if(auto)events.pointermove=move
  for(const [name,fn] of Object.entries(events))win.addEventListener(name,fn,true)
  if(auto)for(const m of devices)m?.addEventListener?.('change',sync)
  return ()=>{
    reset()
    for(const [name,fn] of Object.entries(events))win.removeEventListener(name,fn,true)
    if(auto)for(const m of devices)m?.removeEventListener?.('change',sync)
  }
}

// The desktop quick wheel and the mobile controls must observe the same
// transition. A listener per subscriber would only update the first one.
export function subscribeTouchMode(notify){
  const devices=media(window)
  subscribers.add(notify)
  detach??=listen(window,devices)
  return ()=>{
    if(!subscribers.delete(notify)||subscribers.size)return
    detach?.()
    detach=null
  }
}
