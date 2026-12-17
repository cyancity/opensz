import {stops} from './route.js'

// One mark per stop: a checked street exposure or a direction answer.
// No frame, device data, location history or companion goes into storage.
function readSlip(value,finished=false){
  if(value==null)return null
  const {marks}=value
  if(typeof marks!=='string'||/[^pt]/.test(marks)||marks.length>stops.length||
    (finished&&marks.length!==stops.length))throw Error('marks')
  return Object.freeze({marks})
}
function decode(raw){
  if(raw==null)return {draft:null,kept:null}
  const data=raw.length<512&&JSON.parse(raw)
  if(data?.v!==1)throw Error('version')
  return {draft:readSlip(data.draft),kept:readSlip(data.kept,true)}
}

export function createBook({key,scene,storage=()=>localStorage}){
  const listeners=new Set()
  let stamp=null,saved={draft:null,kept:null},temporary=false
  try{stamp=storage().getItem(key);saved=decode(stamp)}catch{temporary=true}
  let state=Object.freeze({...saved,active:false,temporary,changed:false})
  function publish(next){
    state=Object.freeze(next)
    for(const fn of listeners)fn()
    return true
  }
  function write(update){
    const next={...state,...update,changed:false}
    if(!state.temporary)try{
      const current=storage().getItem(key)
      if(current!==stamp){
        const newer=decode(current)
        stamp=current
        publish({...newer,active:false,temporary:false,changed:true})
        return false
      }
      const raw=JSON.stringify({v:1,draft:next.draft,kept:next.kept})
      storage().setItem(key,raw)
      stamp=raw
    }catch{next.temporary=true}
    return publish(next)
  }
  const owns=d=>!!d&&state.active&&state.draft===d
  function mark(d,method,choice){
    if(!owns(d))return false
    const i=d.marks.length,stop=stops[i]
    if(!stop)return false
    const now=scene(i)
    if(!now.here||now.reason)return false
    if(method==='p'){
      if(now.panel||!now.ok)return false
    }else if(method!=='t'||choice!==stop.correct)return false
    return write({draft:readSlip({marks:d.marks+method})})
  }
  return {
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
    getState:()=>state,
    start:()=>!state.active&&write({active:true,draft:readSlip(state.draft??{marks:''})}),
    pause:()=>state.active&&publish({...state,active:false}),
    shoot:d=>mark(d,'p'),
    answer:(d,choice)=>mark(d,'t',choice),
    finish:(d,meeting)=>owns(d)&&d.marks.length===stops.length&&meeting==='exitD'&&
      !scene(stops.length).reason&&write({active:false,draft:null,kept:d}),
    erase:(kind,memo)=>['draft','kept'].includes(kind)&&!!memo&&state[kind]===memo&&
      !state.active&&write({[kind]:null}),
  }
}
