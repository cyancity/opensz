import {validState} from './roomRules.js'
import {pingOk} from './presence.js'

const textAllowed=/^[^\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]+$/u
const short=text=>typeof text==='string'&&text.length<=300&&text.trim().length>0&&
  textAllowed.test(text)&&Array.from(text).length<=140
const blank=()=>({log:[],unread:0,muted:false,active:false,pending:false,receiving:false,blocked:false,micError:''})

// The chat is per connection, in memory. No history, retries, URL unfurls,
// notifications with message previews, uploads or AI processing.
export function createWhispers({now,patch,ping,move}){
  let stream=null,live=false,voice=blank(),seq=0,last=0
  let rates={}
  function set(change){
    voice={...voice,...change}
    patch({voice})
  }
  function take(key,hz,capacity){
    const time=now()
    const r=rates[key]??={left:capacity,at:time}
    r.left=Math.min(capacity,r.left+(time-r.at)*hz/1000)
    r.at=time
    if(r.left<1)return false
    --r.left
    return true
  }
  function insert(text,mine){
    const time=now()
    const log=voice.log.slice(-11)
    log.push({id:++seq,text,mine,until:time+(mine?18000:45000),read:mine})
    set({log,unread:log.filter(row=>!row.read).length})
  }
  function seen(ids){
    if(!voice.unread||!Array.isArray(ids)||!ids.length||ids.length>12)return
    const time=now()
    let unread=voice.unread
    const log=voice.log.map(row=>{
      if(row.read||time>=row.until||!ids.includes(row.id))return row
      unread--
      return {...row,read:true,until:Math.min(time+18000,row.until)}
    })
    if(unread!==voice.unread)set({log,unread})
  }
  function expire(){
    if(!voice.log.length)return
    const time=now()
    const log=voice.log.filter(m=>m.until>time)
    if(log.length!==voice.log.length)set({log,unread:log.filter(m=>!m.read).length})
  }
  function handle(m){
    if(!live||!m||typeof m!=='object'||Object.keys(m).length!==2||!Object.hasOwn(m,'value'))return
    if(m.op==='state'&&take('position',18,12)&&validState(m.value))move(m.value)
    if(m.op==='ping'&&pingOk(m.value)&&take('ping',1,3))ping(m.value)
    if(m.op==='chat'&&short(m.value)&&take('text',1.5,4))insert(m.value,false)
  }
  function say(value){
    if(!live||!short(value)||!take('out',1.5,4))return false
    if(!stream.send({op:'chat',value:value.trim()}))return false
    insert(value.trim(),true)
    return true
  }
  function event(e){
    if(e.op==='open'){live=true;return}
    if(!live&&e.op!=='speaker')return
    if(e.op==='data')handle(e.value)
    if(e.op==='microphone')set({active:!!e.active,pending:!!e.pending,
      micError:['denied','unavailable','failed'].includes(e.reason)?e.reason:''})
    if(e.op==='receiving')set({receiving:!!e.active&&!voice.muted&&!voice.blocked})
    if(e.op==='speaker')set({muted:!!e.muted,blocked:!!e.blocked,
      receiving:voice.receiving&&!e.muted&&!e.blocked})
  }
  function bind(call){
    last++
    live=false
    const old=stream
    stream=call
    rates={}
    if(old)old.close()
    set(blank())
  }
  function forget(){
    stream?.stopTalk()
    if(voice.log.length)set({log:[],unread:0})
  }
  async function press(){
    if(!live)return false
    const id=last
    const ok=await stream.startTalk().catch(()=>false)
    return id===last&&ok
  }
  return {bind,event,expire,seen,forget,say,press,release:()=>stream?.stopTalk(),
    speak:()=>stream?.resumeAudio(),mute:()=>stream?.setMuted(!voice.muted),
    fresh:blank,send:msg=>live&&stream.send(msg)}
}
