import {checkOffer,expireInvite,pendingInvite} from './link.js'

// The URL and ICE offer stay inside the existing invitation flow. Only a
// verified deadline or a page-local room flag may reach the street or roof.
export function inboundHint(draft,now=Date.now()){
  if(!draft?.code||!(draft.until>now))return null
  if(!draft.code.startsWith('SZ1_'))return {kind:'room'}
  return draft.checked?{kind:'direct',until:draft.until}:null
}
export function canShowInbound(s,onFoot){
  return onFoot&&!s.panel&&!s.portrait&&!s.ride&&!s.job&&!s.delivery&&!s.task?.until
}

export function checkedDraft(current,expected,info,now){
  if(current!==expected||!current?.code)return current
  const result=checkOffer(current,current.code,info,now)
  return result?.code?{...result,checked:true}:result
}

// A fresh link must never replace an edited field or pre-approve the next
// network choice. A replay of the same link cannot extend its lifetime.
export function createInbox(first){
  let current=first??null,editing=false
  const listeners=new Set()
  function set(value){
    if(value===current)return
    current=value
    for(const fn of listeners)fn()
  }
  function read(){return current}
  function subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
  function edit(value,typing){
    editing=!!typing
    set(pendingInvite(value,Date.now(),current))
  }
  function finishEditing(){editing=false}
  function receive(code,now=Date.now()){
    if(editing||!code)return false
    const draft=pendingInvite(code,now,current)
    if(!draft)return false
    set(draft)
    return true
  }
  function cancel(){
    editing=false
    set(null)
  }
  function expire(now=Date.now()){
    const next=expireInvite(current,now)
    if(next!==current)editing=false
    set(next)
  }
  function valid(expected,now=Date.now()){
    return current===expected&&!!inboundHint(current,now)
  }
  async function check(expected,decode){
    if(current!==expected||!expected?.code?.startsWith('SZ1_')||expected.checked)return
    try{
      const info=await decode(expected.code)
      set(checkedDraft(current,expected,info,Date.now()))
    }catch(error){
      if(current!==expected)return
      const problem=error.message==='邀请已过期，请重新邀请。'?error.message:'邀请无效，请重新复制完整邀请。'
      set({problem})
    }
  }
  return {read,subscribe,edit,finishEditing,receive,check,cancel,expire,valid}
}
