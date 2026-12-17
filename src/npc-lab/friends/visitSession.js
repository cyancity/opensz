// A single, short-lived offer belongs to a mounted scene, one card version
// and one explicit confirmation. Nothing here is stored or put in a URL.
export function createVisitSession(target,{now,preflight,enter,leave,local=()=>null,notify}){
  let current=null,closed=false
  function release(slot=current){
    if(!slot||slot!==current)return false
    current=null
    clearTimeout(slot.timer)
    slot.unsubscribe?.()
    slot.owner?.removeEventListener('abort',slot.cancel)
    slot.controller.abort()
    if(slot.active){
      leave()
      target.dispatchEvent(new CustomEvent('sz-friend-ended',{detail:{id:slot.id}}))
      target.dispatchEvent(new Event('sz-visit-change'))
    }
    return true
  }
  function arm(slot,duration){
    clearTimeout(slot.timer)
    slot.expires=now()+duration
    slot.timer=setTimeout(slot.cancel,duration)
    slot.timer.unref?.()
  }
  function sweep(){
    if(current&&now()>=current.expires)release()
  }
  function reserve({id,read,subscribe},owner){
    sweep()
    if(closed)return {status:'unavailable'}
    if(current)return {status:'occupied'}
    if(local(id))return {status:'nearby'}
    if(!preflight())return {status:'unsuitable'}
    if(owner?.aborted||!read())return {status:'cancelled'}
    const slot={id,read,owner,controller:new AbortController()}
    slot.cancel=()=>release(slot)
    current=slot
    arm(slot,20_000)
    owner?.addEventListener('abort',slot.cancel,{once:true})
    slot.unsubscribe=subscribe(changed=>{
      if((changed==null||changed===id)&&!read())release(slot)
    })
    function accept(){
      sweep()
      if(current!==slot||slot.ticket||slot.active)return null
      const person=read()
      if(!person||local(id)||!preflight()||current!==slot)return null
      // Compare object identity, never an event's ID or an editable field.
      slot.ticket=Object.freeze(person)
      arm(slot,3_000)
      return slot.ticket
    }
    return {signal:slot.controller.signal,cancel:slot.cancel,accept}
  }
  function receive(event){
    sweep()
    const slot=current
    if(!slot?.ticket||slot.ticket!==event.detail)return
    slot.ticket=null
    const person=slot.read()
    if(!person||local(slot.id)||!preflight()||slot!==current)return release(slot)
    slot.active=Object.freeze({id:slot.id})
    arm(slot,30*60_000)
    enter(person)
    target.dispatchEvent(new Event('sz-visit-change'))
  }
  function check(event){
    sweep()
    if(current)event.preventDefault()
  }
  const hide=()=>release()
  target.addEventListener('sz-friend-check',check)
  target.addEventListener('sz-friend-arriving',receive)
  target.addEventListener('pagehide',hide)
  function dispose(){
    closed=true
    target.removeEventListener('sz-friend-check',check)
    target.removeEventListener('sz-friend-arriving',receive)
    target.removeEventListener('pagehide',hide)
    release()
  }
  return {reserve,dispose,release,sweep,local,notify,
    active:()=>current?.active??null,
    finish:handle=>!!handle&&current?.active===handle&&release()}
}
