// Signaling is deliberately narrow. Never forward exception text, browser
// diagnostics, ICE credentials or SDP through the application's event bus.
const encoder=new TextEncoder()
export const packetLimit=8192
export const bytes=text=>encoder.encode(text).length
const record=obj=>obj&&typeof obj==='object'&&!Array.isArray(obj)
export function failure(code){
  const error=new Error(code)
  error.code=code
  return error
}

export function configuration(config){
  const {iceServers=[],iceTransportPolicy='all'}=config??{}
  if(!Array.isArray(iceServers)||iceServers.length>8||!['all','relay'].includes(iceTransportPolicy)){
    throw failure('config')
  }
  let turn=false
  for(const server of iceServers){
    const urls=Array.isArray(server?.urls)?server.urls:[server?.urls]
    if(!urls.length||urls.length>8)throw failure('config')
    for(const url of urls){
      if(typeof url!=='string'||url.length>1024||!/^(?:turns?|stuns?):[^\s@/#]+$/i.test(url)){
        throw failure('config')
      }
      if(/^turns?:/i.test(url))turn=true
    }
  }
  if(iceTransportPolicy==='relay'&&!turn)throw failure('turn')
  return {iceServers,iceTransportPolicy,iceCandidatePoolSize:0,bundlePolicy:'max-bundle'}
}

function relayAddress(line){
  const parts=line.split(' ')
  if(parts[6]!=='typ'||parts[7]!=='relay'||!parts[4])throw failure('relay')
  for(let i=8;i<parts.length;i+=2){
    if((parts[i]==='raddr'&&!['0.0.0.0','::'].includes(parts[i+1]))||
      (parts[i]==='rport'&&parts[i+1]!=='0'))throw failure('relay')
  }
  return parts[4]
}

export function candidate(src,relay){
  const {candidate:line,sdpMid=null,sdpMLineIndex=null,usernameFragment}=src??{}
  if(typeof line!=='string'||line.length>768||/[\r\n]/.test(line)||
    (line!==''&&!line.startsWith('candidate:'))||
    (sdpMid!==null&&(typeof sdpMid!=='string'||!/^\d{1,16}$/.test(sdpMid)))||
    (sdpMLineIndex!==null&&(!Number.isInteger(sdpMLineIndex)||sdpMLineIndex<0||sdpMLineIndex>7))||
    (line&&sdpMid===null&&sdpMLineIndex===null)||
    (usernameFragment!=null&&(typeof usernameFragment!=='string'||usernameFragment.length>256))){
    throw failure('signal')
  }
  if(relay&&line)relayAddress(line)
  const data={type:'candidate',candidate:line,sdpMid,sdpMLineIndex}
  if(usernameFragment!=null)data.usernameFragment=usernameFragment
  return data
}

export function description(src,type,relay,complete=false){
  const sdp=src?.sdp
  if(src?.type!==type||typeof sdp!=='string'||sdp.length>12288||!sdp.startsWith('v=0')||
    /[^\r\n\x20-\x7e]/.test(sdp)||/\r(?!\n)/.test(sdp))throw failure('description')
  const lines=sdp.split(/\r?\n/)
  const media=lines.filter(l=>l.startsWith('m='))
  if(media.length!==2||!media.some(l=>/^m=audio \d+ UDP\/TLS\/RTP\/SAVPF /.test(l))||
    !media.some(l=>/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(l))||
    !lines.some(l=>l.startsWith('a=fingerprint:sha-256 ')))throw failure('media')
  const gathered=lines.filter(l=>l.startsWith('a=candidate:'))
  if(complete&&!gathered.length)throw failure('candidates')
  if(relay){
    const allowed=new Set(['::','0.0.0.0',...gathered.map(l=>relayAddress(l.slice(2)))])
    for(const line of lines){
      if(line.startsWith('o=')&&!/(?:^| )(?:127\.0\.0\.1|0\.0\.0\.0|::1?)$/.test(line))throw failure('relay')
      if((line.startsWith('c=')||line.startsWith('a=rtcp:'))&&!allowed.has(line.split(' ').at(-1))){
        throw failure('relay')
      }
      if(line.startsWith('a=remote-candidates:'))throw failure('relay')
    }
  }
  return {type,sdp}
}

export function gathered(pc,abort){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>done('timeout'),12000)
    function done(reason){
      clearTimeout(timer)
      pc.removeEventListener('icegatheringstatechange',check)
      abort.removeEventListener('abort',cancel)
      if(reason)reject(failure(reason))
      else resolve()
    }
    function check(){if(pc.iceGatheringState==='complete')done()}
    const cancel=()=>done('closed')
    abort.addEventListener('abort',cancel,{once:true})
    pc.addEventListener('icegatheringstatechange',check)
    if(abort.aborted)cancel()
    else check()
  })
}

export function sendPacket(channel,value){
  if(channel?.readyState!=='open'||!record(value))return false
  try{
    const proto=Object.getPrototypeOf(value)
    if((proto!==Object.prototype&&proto!==null)||Object.hasOwn(value,'toJSON'))return false
    const text=JSON.stringify(value)
    if(!text||text[0]!=='{'||text.length>packetLimit)return false
    const size=bytes(text)
    // A delayed view is worse than missing a sample. Drop an overloaded
    // camera stream before it can fill the queue shared with chat and exit.
    if(value.op==='convoy'&&(size>1536||channel.bufferedAmount+size>3072))return false
    if(value.op==='pair'&&(size>512||value.value?.[1]===3&&channel.bufferedAmount+size>4096))return false
    if(size>packetLimit||channel.bufferedAmount+size>65536)return false
    channel.send(text)
    return true
  }catch{return false}
}
export function readPacket(text){
  if(typeof text!=='string'||text.length>packetLimit||bytes(text)>packetLimit)return null
  try{
    const value=JSON.parse(text)
    return record(value)?value:null
  }catch{return null}
}
