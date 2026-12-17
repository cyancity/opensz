import {spots,spotFor} from './places.js'
import {assess} from './composition.js'

const prefix='data:image/jpeg;base64,'
const maxSize=4*Math.ceil(512*1024/3)+prefix.length
export function validShot(url){
  if(typeof url!=='string'||url.length<160||url.length>maxSize||
    (url.length-prefix.length)%4!==0||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(url))return false
  try{return atob(url.slice(-8)).endsWith('\xff\xd9')}catch{return false}
}

function progress(storage,key){
  const stamps={}
  try{
    const saved=JSON.parse(storage().getItem(key))
    if(saved?.v===1)for(const {id} of spots){
      const mark=saved.stamps?.[id]
      if(mark===1||mark===2||mark===3)stamps[id]=mark
    }
  }catch{ /* A blocked profile can still walk and take photos. */ }
  return stamps
}

// One bit for a solo photograph and one for a portrait with a friend.
// Never serialize a frame, player position, name, friend ID or image here.
export function createWalk({key,readFrame,storage=()=>localStorage,now=()=>performance.now()}){
  const listeners=new Set()
  let state={active:null,result:null,stamps:progress(storage,key),temporary:false}
  let pending=null,peerSource=null
  const getState=()=>state
  function subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
  function publish(change){
    state={...state,...change}
    for(const notify of listeners)notify()
  }
  function start(id,mode='solo'){
    if(!spotFor(id)||(mode!=='solo'&&mode!=='pair'))return false
    pending=null
    publish({active:Object.freeze({id,mode}),result:null})
    return true
  }
  function stop(){
    pending=null
    if(state.active||state.result)publish({active:null,result:null})
  }
  function clearPreview(){
    pending=null
    if(state.result)publish({result:null})
  }
  function closePhone(){
    if(state.result?.ok)stop()
    else clearPreview()
  }
  function setPeers(read){
    const source={read}
    peerSource=source
    return ()=>{if(source===peerSource)peerSource=null}
  }
  function inspect(){
    const active=state.active
    if(!active)return null
    try{
      const frame=readFrame(active.mode,peerSource?.read)
      return {...assess(spotFor(active.id),active.mode,frame),player:frame?.partner==='player'}
    }catch{return {ok:false,kind:'unavailable',text:'镜头还没准备好，请重试'}}
  }
  // Called synchronously in the capture after-effect, before encoding the
  // image. A preview, motion, late JPEG, re-used ticket or failed frame can
  // never grant progress. Only the most recent capture may settle.
  function shutter(player=false){
    clearPreview()
    if(!state.active)return null
    const ticket=Object.freeze({})
    const check=inspect()
    // A street portrait can be used for either kind of stamp. Keep only
    // the exposure flag, never a reference to the invitation or its owner.
    pending={ticket,start:now(),active:state.active,check,player:player===true||check?.player===true}
    return ticket
  }
  function finish(ticket,url){
    if(!pending||ticket!==pending.ticket)return false
    const {start,active,check,player}=pending
    pending=null
    const elapsed=now()-start
    if(active!==state.active||elapsed<0||elapsed>10000||!validShot(url)){
      publish({result:null})
      return false
    }
    const {id,mode}=active
    if(!check?.ok){
      publish({result:{id,mode,player,ok:false,text:check?.text||'请重新取景'}})
      return false
    }
    const stamps={...state.stamps}
    const elsewhere=progress(storage,key)
    for(const p of spots)if(elsewhere[p.id])stamps[p.id]=(stamps[p.id]||0)|elsewhere[p.id]
    const mark=mode==='pair'?2:1
    const repeated=!!(stamps[id]&mark)
    stamps[id]=(stamps[id]||0)|mark
    let temporary=false
    try{storage().setItem(key,JSON.stringify({v:1,stamps}))}catch{temporary=true}
    publish({stamps,temporary,result:{id,mode,player,ok:true,repeated}})
    return true
  }
  return {getState,subscribe,start,stop,closePhone,clearPreview,inspect,shutter,finish,setPeers}
}
