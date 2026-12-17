import {scopedKey} from '../../sz3/life/profiles.js'
import {outfitById} from '../../sz3/avatar/lookbook.js'
import {contacts,createNotebook,regulars} from '../contacts.js'
import {citizen,streetId,streetReply} from '../identity.js'
import {residentById,residents} from '../../sz3/life/residents.js'

// A single profile-local notebook also keeps in-memory exchanges available
// to the lazy phone UI if the browser blocks localStorage.
export const notebook=createNotebook(scopedKey('opensz-npc-dialog-v1'))

export function cardVersion(book,id) {
  if(!streetId(id))return ''
  const record=book.read(id)
  return record.friend && typeof record.card==='string' ? record.card : ''
}

export const hasCard=(book,id)=>!!cardVersion(book,id)
export const hasResidentCard=(book,id)=>!!residentById(id)&&hasCard(book,id)&&book.read(id).resident===true

export function roster(book=notebook) {
  const records=book.ids()
  return contacts([],records)
    .map(p=>({...p,friend:hasCard(book,p.id)}))
    .sort((a,b)=>Number(b.friend)-Number(a.friend))
}

export function forget(book,id,expected,localOnly=false) {
  return book.erase(id,expected,localOnly)
}

// A walker slot can be reused by somebody else. Bind its current generation
// to a fresh contact ID in memory. Only an explicit exchange writes the ID.
// A returning invited friend has an explicit friendId assigned by the scene.
export function createEncounters(book=notebook,random=Math.random) {
  const seen=new Map()
  const handles=new WeakMap()
  const base=1_000_000,span=9_000_000
  let cursor=Math.floor(random()*span)%span
  function freshId(){
    const saved=book.ids()
    const taken=new Set(saved)
    const names=new Set([...regulars,...saved].map(id=>citizen(id).name))
    for(const p of residents)names.add(p.name)
    for(const p of seen.values()){
      taken.add(p.id)
      names.add(citizen(p.id).name)
    }
    let alternatives=0
    for(let i=0;i<span;i++){
      const id=String(base+cursor)
      cursor=(cursor+1)%span
      if(residentById(id)||taken.has(id)||!book.available(id))continue
      if(!names.has(citizen(id).name)||++alternatives>=32)return id
    }
    throw new Error('街坊名片已满')
  }
  function bind(slot,generation,look,id=freshId(),version='',resident=false){
    const old=seen.get(slot)
    if(old?.snapshot&&old.id!==id)book.release(old.id,old.snapshot)
    const snapshot=book.read(id)
    const person=Object.freeze({...citizen(id),friend:!!version,look:version?snapshot.look??look:look})
    const binding={slot,generation,look,id,version,resident,person,snapshot:version?null:snapshot}
    seen.set(slot,binding)
    handles.set(person,binding)
    return person
  }
  function current(person){
    const handle=handles.get(person)
    if(!handle||seen.get(handle.slot)!==handle)return false
    return handle.version ? cardVersion(book,handle.id)===handle.version :
      book.available(handle.id,handle.snapshot)
  }
  function identify(walker) {
    const look=outfitById(walker.look)?.id??null
    const version=cardVersion(book,walker.friendId)
    const local=residentById(walker.residentId)
    const last=seen.get(walker.id)
    if(last&&last.generation===walker.generation&&last.look===look&&
       (!local||local.id===last.id)&&(!version||walker.friendId===last.id)&&current(last.person))return last.person
    if(version)return bind(walker.id,walker.generation,look,walker.friendId,version)
    if(local&&local.look===look){
      // Seven-digit legacy entries might predate the reserved numbers.
      // Only an explicit resident exchange can resume one of these threads.
      if(hasResidentCard(book,local.id))return bind(walker.id,walker.generation,look,local.id,cardVersion(book,local.id),true)
      if(book.available(local.id))return bind(walker.id,walker.generation,look,local.id,'',true)
    }
    return bind(walker.id,walker.generation,look)
  }
  function exchange(person,localOnly=false){
    const handle=handles.get(person)
    if(!handle || seen.get(handle.slot)!==handle || handle.version)return {cancelled:true}
    const {slot,generation,look,id,snapshot}=handle
    const claim=book.claim(id,look,snapshot,localOnly,handle.resident)
    if(!claim){
      if(handle.resident)return {cancelled:true}
      // Someone else claimed this number. Never disclose or merge their
      // thread, and require a second deliberate scan of the new identity.
      return {person:bind(slot,generation,look),saved:false,reconfirm:true}
    }
    if(cardVersion(book,id)!==claim.card)return {cancelled:true}
    return {person:bind(slot,generation,look,id,claim.card,handle.resident),saved:claim.saved}
  }
  function confirm(person,live=()=>true){
    return book.exclusive(localOnly=>live()?exchange(person,localOnly):{cancelled:true})
  }
  function speak(person,action,context,target=globalThis.window){
    if(!current(person))return ''
    const text=streetReply(person,action,context)
    if(text&&target){
      const {name,role,id}=person
      target.dispatchEvent(new CustomEvent('sz-citizen-line',{detail:{text,name,role,id}}))
    }
    return text
  }
  return {identify,current,exchange,confirm,speak}
}
