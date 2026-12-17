// Minimal browser doubles for deterministic permission, focus and ICE races.
// These are synthetic test descriptors, not captured WebRTC sessions.
import {createCall} from './index.js'

export const flush=()=>new Promise(resolve=>setImmediate(resolve))
export function deferred(){
  let resolve,reject
  const promise=new Promise((done,fail)=>{resolve=done;reject=fail})
  return {promise,resolve,reject}
}
export const local='candidate:1 1 udp 100 fake-host.local 41000 typ host generation 0'
export const relay='candidate:2 1 udp 100 192.0.2.9 41001 typ relay raddr 0.0.0.0 rport 0'
export const candidate=(line=local)=>({type:'candidate',candidate:line,sdpMid:'0',sdpMLineIndex:0})
export function desc(type='offer',line){
  return {type,sdp:['v=0','o=- 1 1 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0 1',
    'm=audio 9 UDP/TLS/RTP/SAVPF 111','c=IN IP4 0.0.0.0','a=sendrecv',
    'a=fingerprint:sha-256 '+Array(32).fill('00').join(':'),
    ...(line?['a='+line]:[]),'m=application 9 UDP/DTLS/SCTP webrtc-datachannel',''].join('\r\n')}
}
export class Track extends EventTarget{
  kind='audio'
  readyState='live'
  enabled=true
  stopped=0
  stop(){this.stopped++;this.readyState='ended'}
  unplug(){this.readyState='ended';this.dispatchEvent(new Event('ended'))}
}
export class Stream{
  constructor(tracks=[new Track()]){this.tracks=tracks}
  getTracks(){return this.tracks}
  getAudioTracks(){return this.tracks.filter(t=>t.kind==='audio')}
}
class Channel{
  label='opensz-v1'
  ordered=true
  readyState='connecting'
  bufferedAmount=0
  sent=[]
  open(){this.readyState='open';this.onopen?.()}
  send(value){this.sent.push(value)}
  close(){this.readyState='closed';this.onclose?.()}
  receive(data){this.onmessage?.({data})}
}
export function mockBrowser(t){
  const env={peers:[],players:[],requests:[],opened:[],signal:[],line:local,
    capture:async()=>new Stream(),replace:async()=>{},play:async()=>{}}
  function install(name,value){
    const prior=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{
      if(prior)Object.defineProperty(globalThis,name,prior)
      else delete globalThis[name]
    })
  }
  const page=new EventTarget()
  page.hidden=false
  page.createElement=kind=>{
    if(kind!=='audio')throw Error('Expected an audio element')
    const audio={setAttribute(){},play:()=>env.play(),pause(){this.paused=true},remove(){this.removed=true}}
    env.players.push(audio)
    return audio
  }
  install('window',new EventTarget())
  install('document',page)
  install('MediaStream',Stream)
  install('navigator',{mediaDevices:{getUserMedia(options){env.requests.push(options);return env.capture()}}})
  class Peer extends EventTarget{
    iceGatheringState='new'
    connectionState='new'
    transceivers=[]
    ice=[]
    placements=[]
    constructor(settings){super();this.settings=settings;env.peers.push(this)}
    addTransceiver(kind,{direction}){
      if(kind!=='audio'||this.transceivers.length)throw Error('unexpected media')
      const sender={track:null,replaceTrack:async track=>{
        this.placements.push({track,enabled:track?.enabled})
        await env.replace(track)
        sender.track=track
      }}
      const tr={direction,sender,receiver:{track:new Track()}}
      this.transceivers.push(tr)
      return tr
    }
    getTransceivers(){return this.transceivers}
    createDataChannel(label,options){return this.channel=Object.assign(new Channel(),{label},options)}
    async createOffer(){return desc('offer')}
    async createAnswer(){return desc('answer')}
    async setLocalDescription(value){
      this.localDescription=value
      this.iceGatheringState='gathering'
      if(env.line)this.onicecandidate?.({candidate:candidate(env.line)})
      if(!env.delayGather)this.complete()
    }
    complete(){
      this.localDescription=desc(this.localDescription.type,env.line)
      this.iceGatheringState='complete'
      this.dispatchEvent(new Event('icegatheringstatechange'))
    }
    async setRemoteDescription(value){
      this.remoteDescription=value
      if(value.type==='offer')this.addTransceiver('audio',{direction:'recvonly'})
      const {receiver}=this.transceivers[0]
      this.ontrack?.({track:receiver.track,receiver})
    }
    async addIceCandidate(info){this.ice.push(info)}
    open(){
      if(!this.channel){
        this.channel=new Channel()
        this.ondatachannel?.({channel:this.channel})
      }
      this.channel.open()
      this.connectionState='connected'
    }
    close(){this.connectionState='closed'}
  }
  install('RTCPeerConnection',Peer)
  env.make=(options={})=>{
    const events=[],signals=[]
    const call=createCall({initiator:true,onEvent:e=>events.push(e),sendSignal:s=>{signals.push(s)},...options})
    t.after(call.close)
    return {call,events,signals}
  }
  env.connect=async()=>{
    const obj=env.make()
    await obj.call.start()
    await obj.call.receive(desc('answer'))
    const pc=env.peers.at(-1)
    pc.open()
    return {...obj,pc}
  }
  return env
}
