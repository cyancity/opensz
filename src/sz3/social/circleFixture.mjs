import assert from 'node:assert/strict'
import {createCircle} from './circle.js'
import {createRoomClient} from './roomClient.js'

const endpoint='ws://127.0.0.1:51307/room'
const invite='i'.repeat(32),ticket='t'.repeat(32),fresh='f'.repeat(32)
const self={id:1,name:1,online:true,state:null}
const peer={...self,id:2,name:4}
const roster={op:'roster',host:1,people:[self,peer]}
const welcome={op:'welcome',host:1,id:1,people:[self],invite,ticket}
const pose=(fields={})=>({scene:'street',x:25,y:.09,z:11,yaw:.1,pitch:.2,look:9,
  height:174,pose:1,car:0,gesture:1,left:3,right:1,...fields})
const describe=type=>({type,sdp:[
  'v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0',
  'a=ice-ufrag:abcd','a=ice-pwd:'+'b'.repeat(22),
  'a=fingerprint:sha-256 '+Array(32).fill('AB').join(':'),
  'a=setup:'+(type==='offer'?'actpass':'active'),
  'm=audio 9 UDP/TLS/RTP/SAVPF 111','a=rtcp-mux','a=rtcp-xr:rcvr-rtt=all',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','a=sctp-port:5000','',
].join('\r\n')})

// Only the transport and RTC are replaced. Exercise the real room parser,
// permission transitions, retry clock, chat, positions and observable UI.
function setup(t){
  t.mock.timers.enable({apis:['Date','setTimeout'],now:0})
  const sockets=[],calls=[]
  class Socket{
    sent=[]
    readyState=0
    bufferedAmount=0
    constructor(){sockets.push(this)}
    send(text){this.sent.push(JSON.parse(text))}
    open(){this.readyState=1;this.onopen?.()}
    emit(m){this.onmessage?.({data:JSON.stringify(m)})}
    close(){this.readyState=3}
    drop(){this.close();this.onclose?.({code:1006})}
  }
  const clock={now:()=>Date.now(),setTimeout,clearTimeout}
  const room=options=>createRoomClient({...options,clock,WebSocketImpl:Socket})
  function call({onEvent,sendSignal,initiator,manual}){
    const pc={initiator,manual,sendSignal,closed:0,sent:[],received:[],muted:false,mic:false,
      async start(){return true},
      async receive(signal){pc.received.push(signal);return pc.delayed?.promise??true},
      async offer(){return describe('offer')},
      async accept(){return true},
      send(msg){if(pc.busy)return false;pc.sent.push(structuredClone(msg));return true},
      open(){onEvent({op:'open'})},
      data(op,value){onEvent({op:'data',value:{op,value}})},
      setMuted(muted){pc.muted=muted;onEvent({op:'speaker',muted,blocked:false})},
      async resumeAudio(){pc.resumes=(pc.resumes??0)+1;return true},
      async startTalk(){pc.mic=true;onEvent({op:'microphone',active:true});return true},
      stopTalk(){pc.mic=false;onEvent({op:'microphone',active:false,reason:'released'})},
      close(){pc.closed++;pc.mic=false;onEvent({op:'closed'})},
      fail(){onEvent({op:'failed',reason:'connection'})},
    }
    calls.push(pc)
    return pc
  }
  const exchange={generate:()=>fresh,
    encode:async()=>invite,
    decode:async()=>({id:fresh,expires:120000,name:peer.name,description:describe('answer')})}
  const c=createCircle({url:endpoint,call,room,now:clock.now,monotonic:clock.now,exchange})
  t.after(()=>c.leave())
  const tick=ms=>{t.mock.timers.tick(ms);c.expire()}
  function host(){
    c.join(1)
    const socket=sockets.at(-1)
    socket.open()
    socket.emit(welcome)
    socket.emit(roster)
    return socket
  }
  function outgoing(socket,open=true){
    c.callPeer(2,'ask')
    socket.emit({op:'call',from:2,value:'allow'})
    const pc=calls.at(-1)
    assert.equal(pc.initiator,true)
    if(open)pc.open()
    return pc
  }
  async function direct(open=true){
    await c.make(1,false)
    await c.complete('reply')
    const pc=calls.at(-1)
    assert.equal(pc.manual,true)
    if(open)pc.open()
    return pc
  }
  return {c,calls,sockets,tick,host,outgoing,direct}
}

export {endpoint,invite,ticket,fresh,self,peer,roster,welcome,pose,describe,setup}
