import {getAudioSettings,subscribeAudioSettings} from '../mixer.js'
import {getAudioCtx} from '../engine/sharedCtx.js'
import {isPaused,onPauseChange} from '../../sz3/screen/pause.js'
import {songs} from './songs.js'
import {createPlayer} from './player.js'

const key='opensz.radio.v1'
const base=import.meta.env?.BASE_URL||'/'
const levels={street:.24,drive:.20,roof:.27}
const ducks={voice:.16,speech:.22,preview:.06}
const holds=['recording','transition','pause']
const inputs=['pointerdown','keydown','touchend','click']
const noop=()=>{}

function catalogue(source){
  const seen=new Set(),items=[]
  for(const entry of source){
    const {id,title,artist,src}=entry??{}
    if(typeof id!=='string'||!/^[\w-]{1,72}$/.test(id)||seen.has(id)||
       typeof title!=='string'||!title.trim()||typeof src!=='string'||
       !/^audio\/[\p{L}\d_. ()/-]+\.(mp3|m4a|ogg|opus|aac|wav|webm)$/iu.test(src)||
       src.includes('..')||src.includes('//'))continue
    seen.add(id)
    items.push(Object.freeze({id,title,artist:typeof artist==='string'?artist:'',src}))
  }
  return items
}
function trackUrl(host,src){
  const origin=host.location.origin
  const url=new URL(src,new URL(base,host.location.href))
  if(url.origin!==origin||!['https:','http:'].includes(url.protocol)||url.username||url.password)return ''
  return url.href
}
function read(host){
  try{
    const raw=host?.localStorage?.getItem(key)
    if(raw?.length<=200)return JSON.parse(raw)
  }catch{/* Storage can be disabled. */}
}

// Keep one session across HUD instances and scene transitions. Registration,
// reading preferences and changing tracks while off do not request media.
export function createRadio({host=globalThis.window,library=songs,open=getAudioCtx}={}){
  const list=catalogue(library),saved=read(host)
  const listeners=new Set(),mounts=new Set(),effects=new Map()
  const tab=host?.document
  let enabled=!!list.length&&saved?.enabled===true
  let index=Math.max(0,list.findIndex(song=>song.id===saved?.id))
  let scene='street',trusted=false,blurred=false,hidden=false,paused=false
  let playing=false,fault='',block='',offMixer,offPause,mounted=false
  let state,loan=null
  const player=createPlayer({host,open,notify})
  const reduced=()=>!!host?.navigator?.connection?.saveData
  const gain=()=>{
    let ratio=1
    for(const reason of effects.keys())ratio=Math.min(ratio,ducks[reason]??1)
    return levels[scene]*ratio
  }
  function snapshot(status){
    const next={scene,song:list[index]??null,count:list.length,index,enabled,status,
      ducked:gain()<levels[scene],reason:block}
    if(state&&Object.keys(next).every(k=>state[k]===next[k]))return
    state=Object.freeze(next)
    for(const fn of listeners)fn()
  }
  function remember(){
    try{host.localStorage.setItem(key,JSON.stringify({enabled,id:list[index].id}))}
    catch{/* Session only. */}
  }
  function notify(status){
    if(status==='loading'||status==='playing'){
      playing=true
      snapshot(status)
      return
    }
    playing=false
    if(loan)return restoreLoan(loan)
    if(status==='ended'){
      if(reduced())trusted=false
      move(1,false)
    }else{
      fault=status
      snapshot(status)
    }
  }
  function hold(){
    if(!mounts.size||paused||hidden||blurred||tab?.hidden||isPaused())return 'page'
    for(const reason of holds)if(effects.has(reason))return reason
    const mix=getAudioSettings()
    if(mix.muted||mix.music<=0||mix.master<=0)return 'muted'
    return ''
  }
  function sync(){
    block=hold()
    if(!list.length)return snapshot('empty')
    if(!enabled||block||fault||!trusted){
      if(playing||!enabled)player.stop(!enabled)
      playing=false
      const status=block==='muted'?'muted':'paused'
      return snapshot(!enabled?'off':block?status:fault||'waiting')
    }
    if(playing){
      if(player.update(gain()))snapshot(state.status)
      return
    }
    let url
    try{url=trackUrl(host,list[index].src)}catch{/* No usable local URL. */}
    if(!url)return notify('error')
    player.play(url,gain())
  }
  function setEnabled(value){
    if(!list.length||typeof value!=='boolean')return false
    loan=null
    enabled=value
    trusted=value
    fault=''
    remember()
    sync()
    return true
  }
  function toggle(){
    return setEnabled(!enabled||!!fault||!trusted)
  }
  function move(step,manual=true){
    if(!list.length)return false
    loan=null
    index=(index+step+list.length)%list.length
    playing=false
    player.stop(true)
    if(manual&&enabled)trusted=true
    fault=''
    remember()
    sync()
    return true
  }
  function restoreLoan(session){
    if(!loan||session!==loan)return
    const before=loan
    loan=null
    index=before.index
    enabled=before.enabled
    trusted=before.trusted
    fault=before.fault
    playing=false
    player.stop(true)
    sync()
    if(before.at&&playing)player.align(before.at)
  }
  // The person pressing Invite or Join borrows one track. A peer message
  // cannot start a song, touch preferences or override local mute controls.
  function singleTrack(id){
    const found=list.findIndex(s=>s.id===id)
    if(found<0||loan||!mounted||hold())return null
    const session=loan={enabled,index,trusted,fault,at:player.elapsed()}
    playing=false
    player.stop(true)
    enabled=trusted=true
    index=found
    fault=''
    sync()
    if(loan!==session)return null
    const current=()=>session===loan
    return {current,elapsed:()=>current()?player.elapsed():0,
      ready:()=>current()&&state?.status==='playing',
      align:ms=>current()&&player.align(ms,true),release:()=>restoreLoan(session)}
  }
  function focus(reason,active=true){
    if(!Object.hasOwn(ducks,reason)&&!holds.includes(reason))return noop
    const token={},changed=effects.has(reason)!==!!active
    if(active)effects.set(reason,token)
    else effects.delete(reason)
    if(changed)sync()
    return ()=>{
      if(effects.get(reason)!==token)return
      effects.delete(reason)
      sync()
    }
  }
  function activate(e){
    if(!e.isTrusted||e.repeat||e.isComposing||e.metaKey||e.ctrlKey||e.altKey||
       e.button>0||e.target?.closest?.('[data-radio-controls],input,textarea,select,[contenteditable]')||
       !enabled||trusted||fault||reduced()||hold())return
    trusted=true
    sync()
  }
  function visibility(){
    hidden=!!tab?.hidden
    if(!hidden&&tab?.hasFocus?.())blurred=false
    sync()
  }
  function blur(){blurred=true;sync()}
  function focusPage(){blurred=false;sync()}
  function hide(){hidden=true;sync()}
  function restore(){blurred=tab?.hasFocus?.()===false;visibility()}
  const events={blur,focus:focusPage,pagehide:hide,pageshow:restore}
  function attach(){
    mounted=true
    paused=isPaused()
    hidden=!!tab?.hidden
    blurred=tab?.hasFocus?.()===false
    offMixer=subscribeAudioSettings(sync)
    offPause=onPauseChange(stop=>{paused=stop;sync()})
    for(const [event,callback] of Object.entries(events))host?.addEventListener?.(event,callback)
    for(const event of inputs)host?.addEventListener?.(event,activate,{capture:true,passive:true})
    tab?.addEventListener?.('visibilitychange',visibility)
  }
  function detach(){
    if(mounts.size||!mounted)return
    mounted=false
    offMixer?.()
    offPause?.()
    for(const [event,callback] of Object.entries(events))host?.removeEventListener?.(event,callback)
    for(const event of inputs)host?.removeEventListener?.(event,activate,true)
    tab?.removeEventListener?.('visibilitychange',visibility)
    if(loan)restoreLoan(loan)
    player.dispose()
    playing=trusted=false
    sync()
  }
  function setScene(value){
    if(scene===value||!Object.hasOwn(levels,value))return
    scene=value
    const current=Array.from(mounts).at(-1)
    if(current)current.scene=value
    sync()
  }
  function mount(value='street'){
    const lease={scene:Object.hasOwn(levels,value)?value:'street'}
    mounts.add(lease)
    scene=lease.scene
    if(list.length&&!mounted)attach()
    sync()
    return ()=>{
      if(!mounts.delete(lease))return
      if(mounts.size)return setScene(Array.from(mounts).at(-1).scene)
      // Preserve playback through a same-turn React remount. An actual scene
      // exit releases the graph before the next frame.
      queueMicrotask(detach)
    }
  }
  sync()
  return {mount,setScene,focus,toggle,singleTrack,setEnabled,next:()=>move(1),previous:()=>move(-1),
    read:()=>state,subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}}
}

export const radio=createRadio()
