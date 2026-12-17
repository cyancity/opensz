import {citizen,streetId} from '../identity.js'
import {ask,providerURL,validKey} from '../provider.js'
import {hasCard,hasResidentCard,cardVersion,notebook} from './book.js'
import {createVisitSession} from './visitSession.js'
import {onShift,residentById} from '../../sz3/life/residents.js'

const prompt='这是深圳游戏内的好友邀请。现在愿意来我身边一起散步吗？只回复“愿意”或“下次吧”，可以拒绝。只在游戏里相见。'
const rooms=new WeakMap()

export function visitHost(config) {
  if(!validKey(config?.key)||typeof config.model!=='string'||!config.model.trim())return ''
  const url=providerURL(config.endpoint)
  return url?new URL(url).host:''
}

export function bindVisitRoom(target,hooks) {
  rooms.get(target)?.dispose()
  const room=createVisitSession(target,hooks)
  rooms.set(target,room)
  return {
    clear:room.release,
    sweep:room.sweep,
    dispose(){
      if(rooms.get(target)===room)rooms.delete(target)
      room.dispose()
    },
  }
}

export const activeVisit=(target=globalThis.window)=>rooms.get(target)?.active()??null
export const endVisit=(handle,target=globalThis.window)=>rooms.get(target)?.finish(handle)??false

// Match the whole, unmodified provider reply. Quotation marks must come
// in pairs. Never truncate, normalize markup or search for a positive word.
const quotes=[['',''],['“','”'],['「','」'],['‘','’'],['"','"']]
const accepted=['愿意','同意','我愿意']
const declined=['下次吧','婉拒','拒绝','不愿意','不同意']
export function visitChoice(text) {
  if(typeof text!=='string'||text.length>24)return 'unclear'
  const answer=text.replace(/^[ \t\r\n]+|[ \t\r\n]+$/gu,'').replace(/[。！!.]$/u,'')
  for(const [start,end] of quotes){
    if(accepted.some(word=>answer===start+word+end))return 'accepted'
    if(declined.some(word=>answer===start+word+end))return 'declined'
  }
  return 'unclear'
}

// Only this small, versioned card accessor survives while a visitor is
// present. It never captures the BYOK configuration or the model response.
function exchanged(book,id) {
  if(!streetId(id)||!hasCard(book,id))return null
  const version=cardVersion(book,id)
  if(!version)return null
  const {name,role}=citizen(id)
  function read(){
    if(cardVersion(book,id)!==version)return null
    return {id,name,role,look:book.read(id).look}
  }
  return {id,read,subscribe:fn=>book.subscribe(fn)}
}

// A resident already on this street needs neither an AI request nor a clone.
// Re-evaluate after the contact sheet closes instead of talking to whoever
// happens to be closest now. No coordinates are passed to the window event.
export function localFriend(id,book=notebook,target=globalThis.window){
  return hasResidentCard(book,id)?rooms.get(target)?.local(id)??null:null
}

// Only the public activity area is predictable. Actors can stay past a
// shift or be absent until the next spawn pass. Only localFriend sees them.
export function residentPlan(id,clock,position,book=notebook){
  const {day,minute}=clock??{}
  if(!hasResidentCard(book,id)||!Number.isSafeInteger(day)||day<1||
    !Number.isFinite(minute)||minute<0||minute>=1440)return null
  const p=residentById(id)
  const x=position?.[0],z=position?.[1]
  const inRange=Number.isFinite(x)&&Number.isFinite(z)&&(x-p.x)**2+(z-p.z)**2<=p.radius**2
  let current=null,next=null
  // Include yesterday's night shift even at the start of game day one.
  for(let offset=-1;offset<=7&&!next;offset++){
    const weekday=((day-1)%7+offset+7)%7+1
    for(const [start,end] of p.times){
      if(!onShift(p,weekday,start))continue
      const until=offset+Number(end<start)
      if(until*1440+end<=minute)continue
      const slot={offset,start,end,until}
      if(offset*1440+start<=minute)current=slot
      else if(!next||start<next.start)next=slot
    }
  }
  return {place:p.place,pos:[p.x,p.z],inRange,current,next,version:cardVersion(book,id)}
}

function reserveVisit(target,card,signal){
  if(!target)return {status:'unavailable'}
  const check=new CustomEvent('sz-friend-check',{detail:{id:card.id},cancelable:true})
  if(!target.dispatchEvent(check))return {status:'occupied'}
  return rooms.get(target)?.reserve(card,signal)??{status:'unavailable'}
}

// Explicit, on-site action only. Reuse the scene's capacity, safe footway,
// single-use ticket and card lifetime checks without contacting a provider.
export function meetResident({id,version,clock,position,book=notebook,target=globalThis.window}){
  const plan=residentPlan(id,clock,position,book)
  if(!plan||plan.version!==version)return 'stranger'
  const room=rooms.get(target)
  if(!room)return 'unavailable'
  if(room.local(id))return 'nearby'
  if(!plan.current)return 'offShift'
  if(!plan.inRange)return 'tooFar'
  const card=exchanged(book,id)
  if(!card||cardVersion(book,id)!==version)return 'stranger'
  const offer=reserveVisit(target,card)
  if(offer.status)return offer.status==='cancelled'?'stranger':offer.status
  const detail=offer.accept()
  if(detail)target.dispatchEvent(new CustomEvent('sz-friend-arriving',{detail}))
  if(detail&&activeVisit(target)?.id===id)return 'started'
  offer.cancel()
  return 'unavailable'
}

export function greetLocal(id,book=notebook,target=globalThis.window){
  const room=rooms.get(target)
  const card=exchanged(book,id)
  if(!card||!localFriend(id,book,target)||!target?.requestAnimationFrame)return false
  target.requestAnimationFrame(()=>{
    if(room!==rooms.get(target)||!card.read())return
    const local=localFriend(id,book,target)
    if(!local?.talk)return room.notify?.(local?.hint||'街坊已经离开了')
    target.dispatchEvent(new CustomEvent('sz-npc-local-friend',{detail:{id}}))
  })
  return true
}

export async function requestVisit({book,id,config,confirmed,signal,target=globalThis.window}) {
  const card=exchanged(book,id)
  if(!card)return {status:'stranger'}
  if(rooms.get(target)?.local(id))return {status:hasResidentCard(book,id)?'nearby':'conflict'}
  if(!visitHost(config))return {status:'setup'}
  if(confirmed!==true||signal?.aborted)return {status:'cancelled'}
  const offer=reserveVisit(target,card,signal)
  if(offer.status)return offer
  let detail
  try{
    const answer=await ask({
      purpose:'visit',endpoint:config.endpoint,key:config.key,model:config.model,person:citizen(id),
      text:prompt,relation:'游戏好友',signal:offer.signal,
    })
    if(offer.signal.aborted||!card.read())return {status:'cancelled'}
    const status=visitChoice(answer)
    if(status!=='accepted')return {status}
    detail=offer.accept()
    return detail?{status,detail}:{status:'cancelled'}
  }catch(error){
    if(offer.signal.aborted&&!signal?.aborted)return {status:'cancelled'}
    throw error
  }finally{
    if(!detail)offer.cancel()
  }
}
