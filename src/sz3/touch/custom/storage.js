import {scopedKey} from '../../life/profiles.js'
import {layoutKey,readProfile,validProfile} from './profile.js'

// Web storage already belongs to this browser installation. No model name,
// screen fingerprint or personal identifier is needed to keep devices apart.
export function createLayoutStore(access=()=>globalThis.window?.localStorage,device='local'){
  const key=scopedKey(layoutKey(device))
  let raw
  try{raw=access()?.getItem(key)}catch{/* Editing still works in a private tab. */}
  let current=readProfile(device,raw)
  const subscribers=new Set()
  function subscribe(fn){
    subscribers.add(fn)
    return ()=>subscribers.delete(fn)
  }
  function save(next){
    if(!validProfile(device,next))return false
    const text=JSON.stringify(next)
    try{
      const area=access()
      if(!area||text.length>16384)return false
      if(Object.keys(next.pages).length){
        area.setItem(key,text)
        if(area.getItem(key)!==text)return false
      }else{
        area.removeItem(key)
        if(area.getItem(key)!==null)return false
      }
    }catch{return false}
    current=readProfile(device,text)
    for(const fn of subscribers)fn()
    return true
  }
  function reset(){
    return !Object.keys(current.pages).length||save(readProfile(device))
  }
  return {get:()=>current,subscribe,save,reset}
}

export const layouts=createLayoutStore()
