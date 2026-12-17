import {createVoice} from './voice.js'
import {candidate,configuration,description,failure,gathered,readPacket,sendPacket} from './wire.js'

const channelName='opensz-v1'
const known=new Set(['config','turn','relay','description','media','candidates','timeout','signal',
  'unsupported','order','closed','channel','connection','transport'])

// One approved pair only. The application owns consent, addressing, content
// validation and the lifetime of any message rendered in the UI.
export function createCall({onEvent,sendSignal,initiator=false,config,manual=false}={}){
  let pc=null,channel=null,done=false,opened=false,disconnectTimer
  let relay=false,localSent=false,remoteSet=false,terminal='closed'
  const outbound=[],inbound=[]
  const abort=new AbortController()
  const ready=()=>!done&&!disconnectTimer&&opened&&channel?.readyState==='open'
  const emit=event=>{try{onEvent?.(event)}catch{/* Never log user data or exception text. */}}
  const voice=createVoice(emit,ready)
  function finish(reason){
    if(done)return
    done=true
    terminal=reason||'closed'
    abort.abort()
    clearTimeout(disconnectTimer)
    inbound.length=outbound.length=0
    voice.close()
    if(channel){
      channel.onopen=channel.onmessage=channel.onerror=channel.onclose=null
      channel.close()
      channel=null
    }
    if(pc){
      pc.onicecandidate=pc.onconnectionstatechange=pc.oniceconnectionstatechange=null
      pc.ondatachannel=pc.ontrack=null
      pc.close()
      pc=null
    }
    emit(reason?{op:'failed',reason}:{op:'closed'})
  }
  const close=()=>finish()
  function check(){
    if(done)throw failure('closed')
  }
  function deliver(signal){
    check()
    try{
      const sent=sendSignal(signal)
      if(sent===false)throw failure('transport')
      // Queue signal callbacks synchronously. Never await the remote peer's
      // reply from within its own serialized negotiation.
      if(sent?.then)Promise.resolve(sent).then(
        ok=>{if(ok===false)finish('transport')},()=>finish('transport'))
    }catch{throw failure('transport')}
  }
  function sendCandidate(event){
    if(!event.candidate||manual||done)return
    try{
      const info=candidate(event.candidate,relay)
      if(!info.candidate)return
      if(localSent)deliver(info)
      else if(outbound.length<64)outbound.push(info)
      else finish('signal')
    }catch(error){finish(known.has(error?.code)?error.code:'signal')}
  }
  function watch(){
    if(done)return
    const states=[pc.iceConnectionState,pc.connectionState]
    if(states.includes('failed'))return finish('connection')
    if(states.includes('closed'))return close()
    if(states.includes('disconnected')){
      if(disconnectTimer!=null)return
      disconnectTimer=setTimeout(()=>finish('connection'),8000)
      voice.hide()
      if(opened)emit({op:'interrupted'})
    }else if(disconnectTimer!=null){
      if(pc.connectionState!=='connected'||
        pc.iceConnectionState&&!['connected','completed'].includes(pc.iceConnectionState))return
      clearTimeout(disconnectTimer)
      disconnectTimer=null
      if(opened)emit({op:'resumed'})
      else if(channel?.readyState==='open')channel.onopen()
    }
    voice.refresh()
  }
  function attach(data){
    if(done||channel||data.label!==channelName||!data.ordered||
      data.maxRetransmits!=null||data.maxPacketLifeTime!=null){
      data.close()
      return finish('channel')
    }
    channel=data
    data.binaryType='arraybuffer'
    data.onopen=()=>{
      if(done||opened||disconnectTimer!=null)return
      opened=true
      emit({op:'open'})
      voice.refresh()
    }
    data.onmessage=event=>{
      if(!opened||done)return
      const value=readPacket(event.data)
      if(!value)return
      if(ready())emit({op:'data',value})
      // Only invitation guards may see buffered control packets during a gap.
      else if(disconnectTimer!=null&&['pair','choice','listen','portrait'].includes(value.op))
        emit({op:'discard',value})
    }
    // Chromium can emit SCTP cause 12 (user-initiated abort) just before
    // close when the other peer ends both the channel and the connection.
    data.onerror=event=>{
      const ending=data.readyState==='closing'||data.readyState==='closed'
      if(opened&&ending&&event?.error?.sctpCauseCode===12)close()
      else finish('channel')
    }
    data.onclose=close
    if(data.readyState==='open')data.onopen()
  }
  function init(){
    check()
    if(pc)return
    if(!globalThis.RTCPeerConnection)throw failure('unsupported')
    if(!manual&&typeof sendSignal!=='function')throw failure('transport')
    const settings=configuration(config)
    relay=settings.iceTransportPolicy==='relay'
    pc=new RTCPeerConnection(settings)
    pc.onicecandidate=sendCandidate
    pc.onconnectionstatechange=pc.oniceconnectionstatechange=watch
    pc.ondatachannel=e=>attach(e.channel)
    pc.ontrack=({track,receiver})=>{
      if(done||track.kind!=='audio'){track.stop();finish('media');return}
      try{voice.attach(track,receiver)}catch{finish('media')}
    }
    const options={signal:abort.signal}
    globalThis.window?.addEventListener('blur',voice.hide,options)
    globalThis.window?.addEventListener('pagehide',close,options)
    globalThis.document?.addEventListener('visibilitychange',()=>{
      if(document.hidden)voice.hide()
    },options)
    if(initiator){
      voice.bind(pc.addTransceiver('audio',{direction:'sendrecv'}).sender)
      attach(pc.createDataChannel(channelName,{ordered:true}))
    }
  }

  let operations=Promise.resolve()
  function run(task){
    const next=operations.then(async()=>{
      try{
        init()
        const value=await task()
        check()
        return value
      }catch(error){
        const code=done?terminal:known.has(error?.code)?error.code:'connection'
        finish(code)
        throw failure(code)
      }
    })
    operations=next.catch(()=>{})
    return next
  }
  async function publish(type){
    if(localSent)throw failure('order')
    const local=type==='offer'?await pc.createOffer():await pc.createAnswer()
    check()
    await pc.setLocalDescription(local)
    check()
    if(manual){
      await gathered(pc,abort.signal)
      check()
      localSent=true
      return description(pc.localDescription,type,relay,true)
    }
    // Trickle candidates separately from the description created before
    // gathering. This avoids duplicates on very fast local ICE transports.
    deliver(description(local,type,relay))
    localSent=true
    for(const ice of outbound)deliver(ice)
    outbound.length=0
    return true
  }
  async function apply(remote){
    if(remoteSet||initiator&&!localSent)throw failure('order')
    const type=initiator?'answer':'offer'
    await pc.setRemoteDescription(description(remote,type,relay,manual))
    check()
    remoteSet=true
    // addTransceiver-created transceivers on the answerer would not be
    // associated with an incoming m-line. Use the one from the offer.
    if(!initiator){
      const tracks=pc.getTransceivers()
      if(tracks.length!==1||tracks[0].receiver.track.kind!=='audio')throw failure('media')
      tracks[0].direction='sendrecv'
      voice.bind(tracks[0].sender)
    }
    for(const ice of inbound)await pc.addIceCandidate(ice)
    inbound.length=0
    return initiator?true:publish('answer')
  }
  function start(){
    return run(()=>{
      if(manual)throw failure('order')
      return initiator&&!localSent?publish('offer'):true
    })
  }
  function receive(signal){
    if(done)return Promise.resolve(false)
    return run(async()=>{
      if(manual)throw failure('order')
      if(signal?.type!=='candidate')return apply(signal)
      const {type,...ice}=candidate(signal,relay)
      if(remoteSet)await pc.addIceCandidate(ice)
      else if(inbound.length<64)inbound.push(ice)
      else throw failure('signal')
      return true
    })
  }
  function manualStep(role,task){
    return run(()=>{
      if(!manual||role!==initiator)throw failure('order')
      return task()
    })
  }
  return {start,receive,offer:()=>manualStep(true,()=>publish('offer')),
    answer:desc=>manualStep(false,()=>apply(desc)),accept:desc=>manualStep(true,()=>apply(desc)),
    send:value=>ready()&&sendPacket(channel,value),startTalk:voice.startTalk,stopTalk:voice.stopTalk,
    setMuted:voice.setMuted,resumeAudio:voice.resumeAudio,close}
}

export default createCall
