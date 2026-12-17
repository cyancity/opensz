import {watchQuickCursor} from './input.js'
import {cancelOrbitDrag} from './orbitInput.js'

// One owner remembers whether play had mouse capture. Dialogs, the phone and
// map temporarily borrow the cursor. Never request it while the tab is hidden,
// in an editor or after a deliberate Esc. Hosts may require a fresh click.
const choices='dialog[open]:not(.sz-quick-wheel),.city-drawer,.szscript-overlay,'+
  '.life-mask,.szd-chat,[aria-modal="true"]:not(.sz-quick-wheel)'
const typing=el=>el?.isContentEditable||/^(SELECT|TEXTAREA|INPUT)$/.test(el?.tagName)||!!el?.closest?.('[role="textbox"]')
export function bindCursor(win,canvas,{panel,phone,reset,paused}){
  const doc=win.document,abort=new AbortController()
  const on=(t,k,f)=>t.addEventListener(k,f,{signal:abort.signal,capture:true})
  const owns=()=>doc.pointerLockElement===canvas
  const visible=()=>!doc.hidden&&doc.hasFocus()&&canvas.isConnected
  let suspended=false,intended=owns(),blurred=false,wasLocked=owns(),pending=null
  let clicked=null,skipDouble=false,cancelled=false
  let frame=null,timer=0,hudPointer=null,exit=0
  const needsCursor=()=>!!(panel()||doc.querySelector(choices)||doc.body.classList.contains('photo-mode'))
  function hint(show){
    if(show)canvas.dataset.resume='click'
    else delete canvas.dataset.resume
  }
  function blocked(){
    return suspended||blurred||doc.hidden||paused()||typing(doc.activeElement)
  }
  function clearExit(){
    clearTimeout(exit)
    exit=0
  }
  // The browser may still report the old element after the wheel or a
  // modal closes. Consume one matching loss, never the next manual Esc.
  function borrow(){
    clearExit()
    const ticket=exit=setTimeout(clearExit,800)
    return ()=>{if(ticket===exit)clearExit()}
  }
  function unlock(temporary=true){
    if(!owns())return
    const cancel=temporary?borrow():()=>{}
    try{doc.exitPointerLock()?.catch?.(cancel)}catch{cancel()}
  }
  function failed(){
    if(!pending)return
    pending=null
    clearTimeout(timer)
    if(intended&&!owns()&&!blocked())hint(true)
  }
  function request(){
    if(hudPointer!==null||!intended||!visible()||phone()||doc.pointerLockElement||pending||!canvas.requestPointerLock)return
    // The click that dismissed a wheel can open the next panel before
    // the DOM observer or the panel's layout effect has run.
    if(needsCursor()){sync();return}
    if(blocked())return
    const attempt=pending={}
    const reject=()=>{if(attempt===pending)failed()}
    clearTimeout(timer)
    try{
      const result=canvas.requestPointerLock()
      // Legacy hosts may return void and never notify us. A pending promise
      // is still a live request even if the permission prompt takes longer.
      if(result?.catch)result.catch(reject)
      else if(attempt===pending)timer=setTimeout(reject,800)
    }catch{reject()}
  }
  function cancelRestore(){
    if(frame===null)return
    win.cancelAnimationFrame(frame)
    frame=null
  }
  function restore(){
    cancelRestore()
    frame=win.requestAnimationFrame(()=>{
      frame=null
      request()
    })
  }
  function discard(){
    clicked=null
    skipDouble=true
  }
  function resetGesture(){
    discard()
    cancelOrbitDrag(canvas)
    reset()
  }
  function sync(){
    const needs=needsCursor()
    if(suspended===needs)return
    suspended=needs
    if(suspended){
      resetGesture()
      hint(false)
      unlock()
    }else if(intended)restore()
  }
  function lockChanged(){
    pending=null
    clearTimeout(timer)
    const expected=!!exit
    clearExit()
    if(owns()){
      hint(false)
      // Even a grant arriving after the legacy timeout must respect Esc.
      if(cancelled){cancelled=wasLocked=false;unlock(false);return}
      wasLocked=intended=true
      if(blocked())unlock()
      return
    }
    // Esc while the scene owns the pointer is an explicit opt-out. Some
    // browsers release the pointer before delivering window.blur.
    sync()
    if(wasLocked&&!expected&&!suspended&&!blurred&&visible()&&!paused()){
      intended=false
      hint(false)
    }
    wasLocked=false
    if(expected&&intended&&!blocked())restore()
  }
  function blur(){
    blurred=true
    hudPointer=null
    resetGesture()
    hint(false)
    unlock()
  }
  function focus(){
    if(!visible())return
    blurred=false
    sync()
    if(intended)restore()
  }
  function start(e){
    if(e.button!==0)return
    if(e.pointerType!=='mouse'){
      if(!clicked)skipDouble=true
      return
    }
    discard()
    if(phone()||e.sourceCapabilities?.firesTouchEvents)return
    // A pinned wheel closes on pointerdown, a HUD button opens its menu
    // on click. Do not capture the cursor in the frames between those events.
    if(e.target!==canvas){
      if(intended&&!owns())hudPointer=e.pointerId
      return
    }
    if(e.ctrlKey||e.altKey||e.metaKey)return
    if(blurred&&visible())blurred=false
    if(!blocked()&&!doc.pointerLockElement){
      clicked={id:e.pointerId,x:e.clientX,y:e.clientY}
      skipDouble=false
    }
  }
  function track(e){
    if(clicked&&clicked.id===e.pointerId&&Math.hypot(e.clientX-clicked.x,e.clientY-clicked.y)>5)discard()
  }
  function enter(e){
    const origin=clicked
    if(origin&&e.pointerId!=null&&e.pointerId!==origin.id)return
    discard()
    if(!origin&&e.type!=='dblclick')return
    if(e.defaultPrevented||e.button!==0||e.target!==canvas||!e.isTrusted||
      e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.sourceCapabilities?.firesTouchEvents||
      e.pointerType&&e.pointerType!=='mouse'||
      origin&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>5)return
    sync()
    if(!blocked()&&!phone()){
      cancelled=false
      intended=true
      request()
    }
  }
  function doubleClick(e){
    if(e.target!==canvas||e.button!==0||doc.body.classList.contains('photo-mode'))return
    // The foot camera also listens on the canvas. A native dblclick follows
    // two clicks and must not retry a rejected or cancelled request.
    e.stopPropagation()
    if(!skipDouble)enter(e)
    skipDouble=false
  }
  function finish(e){
    if(hudPointer===null||hudPointer!==e.pointerId)return
    hudPointer=null
    if(intended)restore()
  }
  on(win,'pointerdown',start)
  on(win,'pointermove',track)
  on(win,'pointerup',track)
  on(win,'pointerup',finish)
  on(win,'pointercancel',e=>{if(clicked?.id===e.pointerId)discard();finish(e)})
  on(win,'sz-npc-opened',discard)
  on(win,'sz-controls-release',discard)
  on(win,'keydown',e=>{
    if((e.key||e.code)!=='Escape'||e.repeat||blocked()||needsCursor())return
    if(!owns()&&!pending&&!canvas.dataset.resume&&frame===null)return
    // Some embedded browsers pass Esc straight through to the canvas.
    discard()
    cancelRestore()
    // A queued frame alone cannot produce a late browser grant.
    cancelled=!owns()&&!!(pending||canvas.dataset.resume)
    intended=false
    hint(false)
    clearExit()
    unlock(false)
  })
  on(win,'click',enter)
  on(win,'dblclick',doubleClick)
  on(win,'blur',e=>{if(e.target===win)blur()})
  on(win,'focus',e=>{if(e.target===win)focus()})
  on(win,'pagehide',blur)
  on(win,'pageshow',focus)
  on(doc,'visibilitychange',()=>{if(doc.hidden)blur();else focus()})
  on(doc,'pointerlockchange',lockChanged)
  on(doc,'pointerlockerror',failed)
  const unwatch=watchQuickCursor(canvas,{borrow,closed(){
    if(abort.signal.aborted||!intended||owns())return
    // A browser can release during a held drag. The input listener may
    // receive that event before this listener, closing the wheel first.
    if(wasLocked&&!exit)borrow()
    restore()
  }})
  // Avoid rescanning the whole HUD as the clock and the speedometer change.
  const observer=new win.MutationObserver(records=>{
    for(const r of records){
      if(r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>
        n.nodeType===1&&(n.matches(choices)||n.querySelector(choices)))){
        sync()
        return
      }
    }
  })
  observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','aria-modal']})
  const photo=new win.MutationObserver(sync)
  photo.observe(doc.body,{attributes:true,attributeFilter:['class']})
  sync()
  return {blocked,sync,dispose(){
    abort.abort()
    unwatch()
    observer.disconnect()
    photo.disconnect()
    clearTimeout(timer)
    cancelRestore()
    hint(false)
    intended=false
    clearExit()
    unlock(false)
  }}
}
