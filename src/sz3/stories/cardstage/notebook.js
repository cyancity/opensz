import {page,first,forward,change,reverse} from './story.js'

const empty={v:1,serial:0,draft:null,sceneCard:null,kept:null}
function decode(raw,keepGood=false){
  if(raw==null)return empty
  const data=typeof raw==='string'&&raw.length<4096&&JSON.parse(raw)
  if(data?.v!==1||!Number.isSafeInteger(data.serial)||data.serial<0)throw Error('version')
  const clean={...empty,serial:data.serial}
  for(const k of ['draft','sceneCard','kept']){
    if(data[k]==null)continue
    const d=page(data[k],k)
    if(!d||d.attempt>data.serial){
      if(!keepGood)throw Error('invalid')
      clean.temporary=true
      continue
    }
    clean[k]=d
  }
  return clean
}

// The immutable draft is also a local operation ticket. A second click,
// a released pointer from an earlier turn or an obsolete preview cannot
// trigger a later action. Room and game data never enter this record.
export function createNotebook({key,storage=()=>localStorage,here=()=>false,mayCarry=()=>true,events=globalThis.window}){
  let data=empty,temporary=false,stamp=null
  try{
    stamp=storage().getItem(key)
    data=decode(stamp,true)
    temporary=!!data.temporary
  }catch{temporary=true}
  let state=Object.freeze({...data,active:false,temporary,conflict:false})
  const listeners=new Set()

  function tell(next){
    state=Object.freeze(next)
    for(const fn of listeners)fn()
  }
  function sync(){
    if(state.temporary)return true
    try{
      const raw=storage().getItem(key)
      if(raw===stamp)return true
      const current=decode(raw)
      stamp=raw
      tell({...current,active:false,temporary:false,conflict:true})
      return false
    }catch{
      // Never overwrite unrecognised records or a newer tab's final take.
      tell({...state,temporary:true})
      return true
    }
  }
  function external(e){if(e.key==null||e.key===key)sync()}
  function subscribe(fn){
    if(!listeners.size)events?.addEventListener?.('storage',external)
    listeners.add(fn)
    return ()=>{
      listeners.delete(fn)
      if(!listeners.size)events?.removeEventListener?.('storage',external)
    }
  }
  function save(changes){
    if(state.conflict||!sync())return false
    const next={...state,...changes}
    if(!next.temporary){
      const {v,serial,draft,sceneCard,kept}=next
      try{
        const raw=JSON.stringify({v,serial,draft,sceneCard,kept})
        storage().setItem(key,raw)
        stamp=raw
      }catch{next.temporary=true}
    }
    tell(next)
    return true
  }
  function start(source='collect'){
    if(state.active||state.conflict||!sync())return false
    if(state.draft){
      if(source!=='collect')return false
      tell({...state,active:true,draft:page(state.draft)})
      return true
    }
    if(!['collect','sample','own'].includes(source))return false
    const serial=state.serial+1
    const draft=first(serial,source,state.sceneCard)
    return !!draft&&save({active:true,draft,serial})
  }
  function pause(){
    if(!state.active)return false
    tell({...state,active:false})
    return true
  }
  function accepts(d){
    return !!d&&state.active&&state.draft===d&&!state.conflict&&here(d.stage)
  }
  function commit(result){
    const draft=page(result)
    if(!draft)return false
    return save(draft.stage==='paper'?{draft,sceneCard:draft}:{draft})
  }
  function edit(stage,value,expected=state.draft){
    return expected?.stage===stage&&accepts(expected)&&commit(change(expected,value))
  }
  function advance(expected){
    if(!expected||state.draft!==expected||!state.active)return false
    // A finished paper model can be carried away to the lamp. Folding and
    // every actual light/puppet action still sample the appropriate site.
    if(expected.stage==='paper'?!mayCarry():!accepts(expected))return false
    return commit(forward(expected))
  }
  function back(expected){
    return accepts(expected)&&commit(reverse(expected))
  }
  function finish(expected){
    if(!accepts(expected)||!page(expected,'kept'))return false
    return save({draft:null,kept:expected,active:false})
  }
  function erase(kind,memo){
    if(!['draft','sceneCard','kept'].includes(kind)||!memo||state[kind]!==memo)return false
    return save(kind==='draft'?{draft:null,active:false}:{[kind]:null})
  }
  function refresh(){
    if(!sync())return false
    tell({...state,conflict:false})
    return true
  }
  return {getState:()=>state,subscribe,start,pause,edit,advance,back,finish,erase,refresh}
}
