// Visibility belongs to one active invitation, never to a profile or nickname.
// A temporarily offline member is still in the same roster. A departure or a
// different nickname slot on a recycled id must not affect someone new.
export function createLocalVisibility(){
  const hidden=new Map()
  const has=id=>hidden.has(id)
  const dismissed=new Map()
  let overflowUntil=0

  function roster(people,self){
    for(const [id,name] of hidden){
      if(id===self||!people.some(p=>p.id===id&&p.name===name))hidden.delete(id)
    }
    // Keep the real membership count and the host's moderation controls.
    // A fresh roster also invalidates an in-flight two-person photo permit.
    return people.map(({id,name,online})=>has(id)?{id,name,online,hidden:true}:{id,name,online})
  }

  function change(session,id,value){
    if(session.stage!=='live'||!['direct','room'].includes(session.mode)||
      !Number.isSafeInteger(id)||id<1||id===session.id||typeof value!=='boolean'||has(id)===value)return null
    const member=session.people.find(p=>p.id===id)
    if(!member)return null
    if(value)hidden.set(id,member.name)
    else hidden.delete(id)
    return roster(session.people,session.id)
  }

  // A direct connection stays open for pose updates. Card invitations retry
  // until expiry. Don't let a retry surface an invitation ignored while hidden.
  // Keep just a bounded number of short-lived numeric tickets, never content.
  function discardDirect(id,packet,now,paused=false){
    if(packet?.op==='state')return false
    const blocked=paused||has(id)
    if(!['choice','listen','portrait'].includes(packet?.op))return blocked
    const v=packet.value
    if(!Array.isArray(v)||v.length!==4||!Number.isInteger(v[1])||v[1]<1||
      v[1]>2147483647||v[0]!== (packet.op==='listen'?'offer':1))return blocked
    const key=packet.op+':'+v[1]
    for(const [k,end] of dismissed)if(end<=now)dismissed.delete(k)
    if(blocked&&!dismissed.has(key)){
      if(dismissed.size>=64)overflowUntil=now+30000
      else dismissed.set(key,now+30000)
    }
    return blocked||now<overflowUntil||dismissed.has(key)
  }

  function resetTickets(){
    dismissed.clear()
    overflowUntil=0
  }
  function clear(){
    hidden.clear()
    resetTickets()
  }
  return {has,roster,change,discardDirect,resetTickets,clear}
}
// A direct chat shares the ordered presence channel. Restoring an avatar
// alone must not restore private messages, play sound, or request a mic.
// A small round trip after the local user opts in separates previously queued
// packets from new conversation. No reason, name or content is sent.
export function createTalkGate(clock,send){
  let quiet=false,serial=0,awaiting=0,until=0,replyAt=-Infinity
  const cancel=()=>{awaiting=0;until=0}
  function hide(){quiet=true;cancel()}
  function request(){
    if(!quiet||awaiting)return false
    const n=++serial
    until=clock()+3500
    awaiting=n
    if(send({op:'syncTalk',value:n}))return true
    cancel()
    return false
  }
  function sync(packet){
    if(!packet||packet.op!=='syncTalk'||Object.keys(packet).length!==2)return false
    const n=packet.value
    if(!Number.isSafeInteger(n)||!n||Math.abs(n)>2147483647)return false
    if(n>0){
      if(clock()>=replyAt){
        replyAt=clock()+450
        send({op:'syncTalk',value:-n})
      }
      return false
    }
    if(!quiet||!awaiting||n!==-awaiting||clock()>=until)return false
    cancel()
    quiet=false
    return true
  }
  function expire(){
    if(!awaiting||clock()<until)return false
    cancel()
    return true
  }
  return {hide,cancel,sync,request,expire,held:()=>quiet}
}
