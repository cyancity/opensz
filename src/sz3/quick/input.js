import {guardRelease,project,startDrag,stepSector} from './radial.js'

// No React or game imports. Earlier capture listeners can consult this
// synchronously, including before React has mounted the wheel.
let owner=null
export const isQuickOpen=()=>owner!==null

// The pinned wheel can appear and disappear without any observable DOM
// change. Hand the cursor back to the session that owns this exact canvas.
const cursors=new WeakMap()
export function watchQuickCursor(canvas,listener){
  cursors.set(canvas,listener)
  return ()=>{if(cursors.get(canvas)===listener)cursors.delete(canvas)}
}

const otherUI='dialog[open]:not(.sz-quick-wheel),[role="dialog"][aria-modal="true"],.szscript-overlay,.life-mask,.city-drawer,.szd-chat'
const typing=el=>el?.isContentEditable||el?.closest?.('input,textarea,select,[role="textbox"],[contenteditable="true"]')
const modified=e=>e.metaKey||e.ctrlKey||e.altKey||e.isComposing
const consume=e=>{e.preventDefault();e.stopImmediatePropagation()}

export function bindQuickInput(win,{canvas,mode,allowed,release,changed,wheel,radial}){
  const doc=win.document
  const controller=new AbortController()
  const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:controller.signal,capture:true})
  let source=null,timer,drag=null,aimed,arrowOwner=null,session=null,unlocking=null
  const valid=()=>!doc.hidden&&allowed()&&!typing(doc.activeElement)&&
    !doc.body.classList.contains('photo-mode')&&!doc.querySelector(otherUI)
  // Preserve the callback's positional signature. Relocking belongs to the host.
  const update=()=>changed(!!source,false,!!canvas()&&doc.pointerLockElement===canvas())
  const ready=()=>!!source&&source===canvas()&&valid()&&
    (drag?.point.locked?doc.pointerLockElement===source:!doc.pointerLockElement)
  // Only the street and the dial's initial group focus have no button
  // handler. In particular, the centre button has no data-quick id.
  function control(el){
    if(!el||el===source||el===doc.body||el===doc||el===win||el===wheel()||
      el.matches?.('svg[role="group"]'))return null
    return el
  }
  function aim(id,held=true,keyboard=false){
    arrowOwner=null
    aimed=id
    radial?.aim(id,held,keyboard)
  }
  function endDrag(){
    const active=drag
    drag=null
    aim(undefined)
    if(!active)return
    guardRelease(win,active)
    if(active.pointerId!=null&&source?.hasPointerCapture?.(active.pointerId)){
      source.releasePointerCapture(active.pointerId)
    }
  }
  function finish(){
    clearTimeout(timer)
    endDrag()
    source=null
    owner=null
    unlocking=null
    const previous=session
    session=null
    previous?.closed()
  }
  function close(){
    if(!source)return
    finish()
    // A non-modal dialog keeps global photo shortcuts away. Remove its open
    // attribute before dispatching sz-help or sz-gestures in the same tick.
    wheel()?.close()
    release()
    update()
  }
  function unlock(){
    // Some embedded hosts expose the API but leave the cursor captured.
    const attempt=unlocking={}
    const cancel=session?.borrow()
    const failed=()=>{
      // A rejection can arrive after Esc already closed this wheel.
      // Revoke only this borrow, even if another wheel since opened.
      cancel?.()
      if(unlocking!==attempt||doc.pointerLockElement!==source)return
      close()
    }
    timer=setTimeout(failed,500)
    try{doc.exitPointerLock()?.catch?.(failed)}
    catch{failed()}
  }
  function begin(e){
    drag=startDrag(e,doc.pointerLockElement===source)
    aim(null)
    if(!drag.point.locked&&e.pointerId!=null){
      try{source.setPointerCapture?.(e.pointerId)}catch{ /* window capture still tracks the drag */ }
    }
  }
  function open(e){
    const locked=!!doc.pointerLockElement
    if(owner||e.defaultPrevented||modified(e)||e.pointerType&&e.pointerType!=='mouse'||
      e.button!==1||!e.target||e.target!==canvas()||
      (locked?e.target!==doc.pointerLockElement||!doc.exitPointerLock:!radial)||!valid())return
    consume(e)
    owner=source=e.target
    session=cursors.get(source)
    release()
    if(radial)begin(e)
    update()
    if(!radial)unlock()
  }
  function down(e){
    if(e.button===2)return
    if(!source)return open(e)
    if(!valid()){close();return}
    const inside=wheel()?.contains(e.target)
    if(radial&&(!e.pointerType||e.pointerType==='mouse')){
      if(drag){consume(e);return}
      if((inside||e.target===source)&&[0,1].includes(e.button)&&!modified(e)&&ready()){
        consume(e)
        begin(e)
        if(e.button===0)aim(project(win,wheel(),drag.point,radial.items()))
        return
      }
    }
    if(inside)return
    if(e.button!==0)return
    // Let HUD controls handle their own clicks. A street click only cancels.
    if(e.target===source)consume(e)
    close()
  }
  function move(e){
    if(!source)return
    if(!drag){
      if(e.pointerType&&e.pointerType!=='mouse'||doc.pointerLockElement||(e.buttons&2))return
      // After an arrow explicitly replaces a focused button's action,
      // only a new press or focus change should hand control back.
      if(arrowOwner)return
      if(e.target===source||wheel()?.contains(e.target)){
        const id=project(win,wheel(),{x:e.clientX,y:e.clientY},radial.items())
        aim(id??undefined,false)
      }else aim(undefined)
      return
    }
    if(!drag.matches(e))return
    consume(e)
    if(!drag.move(e)&&drag.button!==0)return
    aim(project(win,wheel(),drag.point,radial.items()))
  }
  function choose(id){
    radial.choose(id)
    if(source)close()
  }
  function up(e){
    if(!drag?.matches(e)||e.button!==drag.button)return
    consume(e)
    if(!ready())return close()
    // Preserve tap-to-open. A drag that returned to centre still counts
    // as a drag, so releasing there cancels rather than pinning the menu.
    const moved=drag.move(e)
    if(!moved&&drag.button!==0){
      endDrag()
      if(doc.pointerLockElement===source)unlock()
      return
    }
    const items=radial.items()
    const id=project(win,wheel(),drag.point,items)
    const item=items.find(entry=>entry.id===id)
    if(!item)return close()
    if(item.reason){
      if(moved)return close()
      endDrag()
      aim(id,false)
      return
    }
    choose(id)
  }
  function cancel(e){
    if(drag?.matches(e))close()
  }
  function suppressMenu(e){
    if(!source||e.button!==1)return
    if((drag?.button===e.button||e.target===source||wheel()?.contains(e.target))&&valid())consume(e)
  }
  function key(e){
    if(!source)return
    if(typing(e.target)||!valid()){close();return}
    const name=e.key||e.code
    if(name==='Escape'){consume(e);close();return}
    // drive/input registers on window capture before the HUD is mounted.
    // Drain any edge it just queued, including Space on a focused sector.
    release()
    if(modified(e))return
    if(name==='Tab'){if(!drag)aim(undefined);return}
    const button=control(e.target)||control(doc.activeElement)
    const fromButton=button&&button!==arrowOwner
    if(radial&&/^Arrow(Left|Right|Up|Down)$/.test(name)){
      consume(e)
      if(!ready())return
      const focused=button?.closest?.('[data-quick]')?.dataset.quick
      const step=name==='ArrowRight'||name==='ArrowDown'?1:-1
      aim(stepSector(radial.items(),fromButton?focused:aimed,step),false,true)
      arrowOwner=button
      return
    }
    // Leave Tab-focused SVG buttons to their native component handlers.
    if(radial&&!fromButton&&(name==='Enter'||name==='NumpadEnter'||name===' '||name==='Space')&&aimed!=null){
      consume(e)
      if(!e.repeat&&ready()&&radial.items().some(item=>item.id===aimed&&!item.reason)){
        choose(aimed)
      }
      return
    }
    if(/^(Key[WASDQEZXCFRTHYVBGJMNPKL]|Arrow\w+|Shift\w+)$/.test(e.code))consume(e)
  }
  function lock(el){
    if(!el||el!==canvas()||!el.isConnected||source||doc.pointerLockElement||!valid())return
    try{el.requestPointerLock?.()?.catch?.(()=>{})}catch{ /* dragging still works */ }
  }
  function lockChange(){
    if(!doc.pointerLockElement){clearTimeout(timer);unlocking=null}
    if(drag?.point.locked&&doc.pointerLockElement===source)return update()
    if(source&&(drag?.point.locked||doc.pointerLockElement))return close()
    update()
  }
  on(win,'pointerdown',down)
  on(win,'mousedown',down)
  if(radial){
    on(win,'focusin',()=>{if(source&&!drag&&arrowOwner)aim(undefined)})
    on(win,'pointermove',move)
    on(win,'mousemove',move)
    on(win,'pointerup',up)
    on(win,'mouseup',up)
    on(win,'pointercancel',cancel)
    on(win,'lostpointercapture',cancel)
  }
  on(win,'auxclick',suppressMenu)
  on(win,'contextmenu',suppressMenu)
  on(win,'keydown',key)
  on(win,'dblclick',e=>{
    // A mounted street session owns both click and dblclick. Keep the
    // standalone driving shortcut for hosts without a cursor session.
    if(cursors.has(e.target)||e.sourceCapabilities?.firesTouchEvents||e.pointerType&&e.pointerType!=='mouse')return
    const kind=mode()
    if((kind==='car'||kind==='moto')&&e.target===canvas()&&e.button===0&&!modified(e)&&!e.defaultPrevented)lock(e.target)
  })
  on(win,'blur',e=>{if(e.target===win)close()})
  on(win,'pagehide',close)
  on(win,'sz-gesture-wheel',close)
  on(doc,'visibilitychange',close)
  on(doc,'pointerlockchange',lockChange)
  on(doc,'pointerlockerror',()=>{if(source&&doc.pointerLockElement)close()})
  update()
  return {
    close,
    ready,
    dispose(){
      controller.abort()
      clearTimeout(timer)
      if(source){finish();release()}
    }
  }
}
