// Invitations live in this tab's memory. A fragment never belongs in a
// request, analytics event, local profile, service worker or external redirect.
const direct=/^SZ1_[\w-]{20,6140}$/
const plausible=code=>typeof code==='string'&&(direct.test(code)||/^[\w-]{32}$/.test(code))
export function replyCode(text){
  const code=typeof text==='string'?text.trim():''
  return direct.test(code)&&code.length%4!==1?code:''
}

// Room tokens have no timestamp. Bound retention from first receipt in this tab.
export function pendingInvite(code,now,previous){
  if(!plausible(code))return null
  if(previous?.code===code)return previous.until>now?previous:null
  return {code,until:now+120000}
}
export function expireInvite(invite,now){
  return invite?.until<=now?{problem:'邀请已过期，请让朋友重新邀请。'}:invite
}
export function checkOffer(invite,code,info,now){
  if(invite?.code!==code)return invite
  if(info.description.type!=='offer')return {problem:'这是回执，请在发出邀请的页面粘贴。'}
  return expireInvite({code,until:Math.min(invite.until,info.expires)},now)
}
export function codeFrom(text,location){
  const value=typeof text==='string'?text.trim():''
  if(!value||value.length>8192)return ''
  if(plausible(value))return value
  try{
    const url=new URL(value)
    if(url.origin!==location.origin||url.pathname!==location.pathname||url.password||url.username)return ''
    const code=url.hash.startsWith('#meet=')?url.hash.slice(6):''
    return plausible(code)?code:''
  }catch{return ''}
}
export function readLink(win){
  if(!win?.location?.hash?.startsWith('#meet='))return ''
  const {location,history}=win
  const code=codeFrom(location.hash.slice(6),location)
  try{history.replaceState(history.state,'',location.pathname+location.search)}catch{return ''}
  return code
}
export function shareLink(code,roof,location){
  if(!plausible(code))return ''
  const link=new URL(location.origin)
  link.pathname=location.pathname
  link.searchParams.set('map',roof?'garage':'sz')
  if(roof)link.searchParams.set('view','walk')
  link.hash='meet='+code
  return link.href
}
export function inRoomUrl(loc,managed=false){
  if(/^http:\/\/(?:127\.0\.0\.1|localhost):5128[34]$/.test(loc.origin))return 'ws://127.0.0.1:51307/room'
  return managed&&loc.protocol==='https:'?'wss://'+loc.host+'/room':null
}
export function identifier(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
}
