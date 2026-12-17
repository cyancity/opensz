import {streetId} from '../../identity.js'
import {placeFor} from './places.js'

// Keep this strictly separate from the chat thread. In particular neither
// a provider request nor an exported conversation ever receives this field.
export function createMemory({key,book,storage=()=>localStorage,events=globalThis.window}){
  const prefix=key+'/',cache=new Map(),listeners=new Set()
  let changes=0,watchers=0,unsubscribe
  const version=id=>{
    if(!streetId(id))return ''
    const row=book.read(id)
    return row?.friend&&typeof row.card==='string'?row.card:''
  }
  function raw(id){
    try{return storage().getItem(prefix+id)}catch{return undefined}
  }
  function remove(id,stamp){
    try{
      if(raw(id)!==stamp)return false
      storage().removeItem(prefix+id)
      return true
    }catch{return false}
  }
  function read(id){
    if(!streetId(id))return null
    const card=version(id),stamp=raw(id),old=cache.get(id)
    if(old&&old.stamp===stamp&&old.card===card)return old.value
    cache.delete(id)
    if(!stamp)return null
    let data
    try{if(stamp.length<225)data=JSON.parse(stamp)}catch{/* ignore malformed data */}
    if(!card||data?.card!==card||data.v!==1||!placeFor(data.place)){
      if(!card||data?.card!==card)remove(id,stamp)
      return null
    }
    const value=Object.freeze({place:placeFor(data.place),temporary:false})
    cache.set(id,{card,stamp,value})
    return value
  }
  function notify(){
    changes++
    for(const fn of listeners)fn()
  }
  function update(id){
    if(id==null){
      const ids=new Set(cache.keys())
      try{
        const disk=storage()
        for(let i=0;i<disk.length;i++){
          const name=disk.key(i)
          if(name?.startsWith(prefix))ids.add(name.slice(prefix.length))
        }
      }catch{/* this page only */}
      for(const id of ids)read(id)
    }else if(streetId(id))read(id)
    else return
    notify()
  }
  function external(e){
    if(e.key==null)update(null)
    else if(e.key.startsWith(prefix))update(e.key.slice(prefix.length))
  }
  function watch(){
    if(!watchers++){
      unsubscribe=book.subscribe(update)
      events?.addEventListener('storage',external)
      update(null)
    }
    let active=true
    return ()=>{
      if(!active)return
      active=false
      if(--watchers===0){unsubscribe?.();events?.removeEventListener('storage',external)}
    }
  }
  function subscribe(fn){
    const off=watch()
    listeners.add(fn)
    return ()=>{listeners.delete(fn);off()}
  }
  // Called only by the capture session with its current exchange token
  // and an explicit post-preview click. No text, URL or picture is stored.
  async function remember(id,card,place,valid){
    if(!card||!streetId(id)||!placeFor(place))return null
    return book.exclusive(localOnly=>{
      if(version(id)!==card||!valid())return null
      let stamp=raw(id),temporary=true
      if(!localOnly&&stamp!==undefined){
        try{
          const next=JSON.stringify({v:1,card,place})
          storage().setItem(prefix+id,next)
          stamp=next
          temporary=false
        }catch{/* valid for this page */}
      }
      const value=Object.freeze({place:placeFor(place),temporary})
      cache.set(id,{stamp,card,value})
      notify()
      return value
    })
  }
  async function forget(id,expected){
    if(!expected||!streetId(id))return false
    return book.exclusive(()=>{
      if(read(id)!==expected)return false
      const old=cache.get(id)
      if(old.stamp&&!remove(id,old.stamp))return false
      cache.delete(id)
      notify()
      return true
    })
  }
  return {watch,subscribe,revision:()=>changes,read,remember,forget}
}
