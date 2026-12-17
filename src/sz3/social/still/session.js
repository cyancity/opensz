import {samePlace} from './places.js'

const overlays='dialog[open],[aria-modal="true"],[role="dialog"]:not(dialog):not([hidden]),'+
  '.sz-entry:not([hidden]),.szscript-overlay,.life-mask,.szd-chat,.sz-quick-pinned,.sz-quick-projecting'
const typing=el=>el?.isContentEditable||/^(INPUT|SELECT|TEXTAREA)$/.test(el?.tagName)||
  el?.matches?.('[role="textbox"]')
const roofEscapes=new WeakSet()

// Showroom's window handler can skip just its own reset for this keydown.
// Do not cancel Escape, release pointer lock, or swallow other listeners.
export const wasStillEscape=event=>roofEscapes.has(event)

export function bindStill(win,read,changed){
  const doc=win.document,abort=new AbortController()
  const on=(target,name,fn,capture=false)=>target.addEventListener(name,fn,{capture,signal:abort.signal})
  let origin=null,frame=null,observer=null

  function stop(){
    if(!origin)return
    origin=null
    if(frame!==null)win.cancelAnimationFrame(frame)
    frame=null
    observer?.disconnect()
    observer=null
    changed(false)
  }
  function blocked(){
    return doc.hidden||doc.body.classList.contains('photo-mode')||typing(doc.activeElement)
  }
  function check(){
    if(origin&&(blocked()||!samePlace(origin,read())))stop()
  }
  function tick(){
    frame=null
    check()
    if(origin)frame=win.requestAnimationFrame(tick)
  }
  function modalChanges(records){
    for(const record of records){
      if(record.type==='attributes'){
        if(record.target.matches(overlays))return stop()
      }else for(const el of record.addedNodes){
        if(el.nodeType===1&&(el.matches(overlays)||el.querySelector(overlays)))return stop()
      }
    }
  }
  function start(fromMenu=false){
    if(origin||abort.signal.aborted||blocked()||!doc.hasFocus()||doc.querySelector(overlays))return false
    const here=read(fromMenu)
    if(!here)return false
    origin=here
    observer=new win.MutationObserver(modalChanges)
    observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','aria-modal','hidden','role']})
    frame=win.requestAnimationFrame(tick)
    changed(true,here)
    return true
  }
  function keydown(e){
    if(e.code==='Escape'||e.key==='Escape'){
      if(origin?.scene==='roof'&&!e.defaultPrevented&&!e.isComposing&&!typing(e.target)&&
         !blocked()&&!doc.querySelector(overlays)&&read())roofEscapes.add(e)
      stop()
      return
    }
    if(e.isComposing||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||typing(e.target))return
    if(e.code==='Backslash'&&!e.repeat&&!e.shiftKey){
      if(origin)stop()
      else start()
    }else if(/^(Key[WASDFVP]|Arrow(Up|Left|Right|Down))$/.test(e.code))stop()
  }
  on(win,'keydown',keydown,true)
  on(win,'blur',stop)
  on(win,'pagehide',stop)
  on(win,'popstate',stop)
  on(win,'hashchange',stop)
  on(doc,'visibilitychange',stop)
  // Browsers can use Esc exclusively to unlock and send no keydown.
  on(doc,'pointerlockchange',()=>{if(!doc.pointerLockElement)stop()})
  on(doc,'focusin',e=>{if(origin&&typing(e.target))stop()},true)
  on(doc,'pointerdown',e=>{
    if(origin&&e.target.closest?.('.rg-dpad button,.rg-action,.sz-touch-zone'))stop()
  },true)
  return {start,stop,check,dispose(){
    abort.abort()
    stop()
  }}
}
