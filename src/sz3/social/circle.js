import {rideLobby} from './pair/lobby.js'
import {createPortrait} from './portrait/permit.js'
import {createOuting} from './choice/outing.js'
import {createChoice} from './choice/choice.js'
import {createListening} from './listen.js'
import {createCall} from './call/index.js'
import {createRoomClient} from './roomClient.js'
import {validState,validName,validToken,rooftopSignal,SIGNAL_PERIOD} from './roomRules.js'
import {createExchange} from './direct.js'
import {createWhispers} from './whispers.js'
import {createPresence,phrases,pingOk,label} from './presence.js'
import {createLocalVisibility,createTalkGate} from './localVisibility.js'

const ended={
  closed:'房主已结束相聚',expired:'邀请已过期',left:'已离开',denied:'这次没能加入',
  kicked:'房主已结束你的同行',full:'房间已满',revoked:'房主换了邀请，请索取新邀请',
  busy:'房间暂不可用',timeout:'等候超时，请用新邀请重新申请',invalid:'邀请无效或已使用',
}
const errors={limit:'操作有点快，稍等一下',offline:'朋友已离开',busy:'对方正忙，请稍后再试'}
const joinRequest='有人申请加入 · 等你确认'
const interrupted='连线中断，正在重连。'
const initial=()=>({
  mode:'',stage:'idle',id:0,host:0,people:[],pending:[],invite:'',expiry:0,
  error:'',chat:'',talkGate:'',partner:0,note:'',voice:null,duet:null,pair:null,choice:null,stops:null,outing:null,portrait:null,
})
const person=(id,name)=>({id,name,online:true,state:null})
const quiet=()=>({scene:'away',x:0,y:0,z:0,yaw:0,pitch:0,look:0,height:170,pose:0,car:0,gesture:0,left:0,right:0})

// The transport and session are disposable. No save, storage or window
// listeners here. Room tickets live exclusively in the WebSocket adapter.
export function createCircle({url,call=createCall,room=createRoomClient,now=Date.now,
  monotonic=()=>performance.now(),exchange={},relayConfig=null,music={},ride=null}={}){
  const visibility=createLocalVisibility()
  const people=createPresence(monotonic,visibility.has)
  const listeners=new Set()
  let background=false,restoreSpeaker=false
  let m=initial(),channel=null,hub=null,last=null,sent='',nextSend=0,pingTime=0,noteUntil=0
  let nextSignal=0,inviteDeadline=0
  function patch(change){
    m={...m,...change}
    if(!m.pending.length&&m.note===joinRequest)m.note=''
    for(const fn of listeners)fn()
  }
  function note(text){
    noteUntil=monotonic()+4000
    patch({note:text})
  }
  function ping(id,value){
    const member=m.people.find(p=>p.id===id&&p.online)
    if(!background&&member&&people.ping(id,value))note(label(member)+'  '+phrases[value])
  }
  const voice=createWhispers({now:monotonic,patch,ping:value=>{
    if(m.mode==='direct')ping(m.partner,value)
  },move:state=>{
    if(m.mode==='direct')receivePosition(m.partner,state)
  }})
  const journeys=rideLobby({now,clock:monotonic,host:ride,
    available:()=>m.mode==='direct'&&m.stage==='live'&&channel?.manual&&channel.live&&canTalk(),
    peer:()=>people.latest(m.partner),send:msg=>voice.send(msg),
    notify:(pair,line)=>{
      patch({pair})
      if(!pair){nextSend=0;sent=''}
      if(line)note(line)
    },
  })
  const duet=createListening({...music,now:monotonic,
    send:value=>!background&&m.chat==='live'&&voice.send(value),
    notify:(value,line)=>{patch({duet:value});if(line)note(line)}
  })
  const outing=createOuting()
  const choice=createChoice({now,onStops:stops=>{
    outing.reset(stops)
    patch({stops,outing:null})
  },
    send:value=>!background&&m.chat==='live'&&voice.send(value),
    notify:(value,line)=>{patch({choice:value});if(line)note(line)}
  })
  function receivePosition(id,state){
    if(people.update(id,state)&&id===m.partner&&m.portrait)portrait.expire(false)
  }
  function nearby(){
    return canTalk()&&people.nearOnFoot(m.partner,last)
  }
  const portrait=createPortrait({now,clock:monotonic,near:nearby,
    send:value=>!background&&m.chat==='live'&&voice.send(value),
    notify:(value,line)=>{patch({portrait:value});if(line)note(line)}
  })
  function forget(){
    channel=null
    visibility.resetTickets()
    journeys.disconnect()
    portrait.close()
    choice.close()
    duet.close()
    voice.bind(null)
  }
  function leave(error=''){
    const old=hub
    hub=null
    direct.clear()
    people.clear()
    visibility.clear()
    sent=''
    last=null
    nextSend=pingTime=noteUntil=0
    forget()
    old?.destroy()
    patch({...initial(),error})
  }
  const end=(error='',notify=true,value='end')=>{
    if(m.mode==='direct')return leave(error)
    const sent=notify&&m.partner?hub?.send({op:'call',to:m.partner,value}):true
    forget()
    patch({chat:'',partner:0,error,note:''})
    if(!sent&&!error&&!background&&m.stage==='live')note('本地已结束私聊，网络拥堵，稍后可再试')
  }
  function interrupt(s){
    if(!s.live||s.paused)return
    s.paused=true
    journeys.stop()
    if(s.manual){
      // Drop the last peer frame. Stationary friends do not send heartbeats.
      people.roster(m.people,m.id)
      last=null
      s.resendState=false
    }
    // Clear in-progress dwell and wave timing without losing earned stops.
    const change=outing.sample(null,null,monotonic())
    s.gate?.cancel()
    const held=s.gate?.held()
    patch({chat:held||visibility.has(m.partner)?'':'connecting',talkGate:held?'closed':'',note:'',outing:change?.view??m.outing})
    choice.stop()
    duet.stop()
    if(!background&&!visibility.has(m.partner))note(interrupted)
    portrait.cancel()
  }
  // Only a resumed direct channel asks. Coalesce rapid gaps and allow one
  // retry on local back-pressure, never on silence from an older client.
  function requestState(s){
    if(!s?.requestsLeft||s!==channel||!canTalk())return
    const time=monotonic()
    if(time<s.nextRequest)return
    s.nextRequest=time+1000
    s.requestsLeft--
    if(voice.send({op:'requestState',value:1}))s.requestsLeft=0
  }
  function resume(s){
    if(!s.paused)return
    journeys.stop()
    s.paused=false
    if(s.manual){
      last=null
      nextSend=0
      sent=''
      s.requestsLeft=2
    }
    if(!s.gate?.held()&&!visibility.has(m.partner))patch({chat:'live',note:m.note===interrupted?'':m.note})
    requestState(s)
    if(canTalk())portrait.resume()
  }
  function onCall(s,e){
    if(s!==channel)return
    if(e.op==='interrupted')return interrupt(s)
    if(e.op==='resumed')return resume(s)
    if(e.op==='data'||e.op==='discard'){
      if(!s.live)return
      if(e.value?.op==='pair'||e.value?.op==='convoy'){
        if(s.manual)journeys.dispatch(e.value)
        return
      }
      if(e.value?.op==='syncTalk'){
        if(e.op!=='data'||background||s.paused||!s.manual)return
        if(s.gate.sync(e.value)){
          voice.forget()
          patch({chat:'live',talkGate:'',note:''})
          s.pc.setMuted(!!s.wasMuted)
          if(canTalk())portrait.resume()
        }
        return
      }
      if(visibility.discardDirect(m.partner,e.value,monotonic(),background||s.paused||s.gate?.held()))return
      if(s.paused||e.op==='discard')return
      if(e.value?.op==='requestState'){
        if(!s.manual||!canTalk()||e.value.value!==1||Object.keys(e.value).length!==2)return
        const time=monotonic()
        if(time<s.nextReply)return
        s.nextReply=time+500
        // A one-sided gap also retires our ticket. Only the next ordinary
        // public pose may be repeated, never a cached ride or camera frame.
        journeys.stop()
        s.resendState=true
        return
      }
    }
    if(e.op==='closed'||e.op==='failed'){
      if(e.op==='closed'&&s.live&&!s.manual&&hub?.remoteClose?.(m.partner)){
        return end('',false)
      }
      const message=e.op==='closed'?'对方结束了连线':'直连没有建立。请检查网络，换到同一局域网再试。'
      return end(message)
    }
    if(e.op==='open'){
      if(s.live)return
      if(s.manual){
        direct.expire()
        if(s!==channel)return
        if(!validName(s.peer))return leave('没有匹配的回执')
        const mine=s.initiator?1:2,other=3-mine
        const roster=[person(mine,s.name),person(other,s.peer)]
        people.roster(roster,mine)
        direct.clear()
        patch({mode:'direct',stage:'live',id:mine,host:1,people:roster,partner:other,invite:'',expiry:0})
      }
      s.live=true
      if(s.manual)journeys.connect()
      patch({chat:'live',error:''})
      note('已连线 · 点同行打招呼')
    }
    if(e.op==='data'&&(e.value?.op==='listen'||e.value?.op==='choice'||e.value?.op==='portrait')){
      if(m.chat==='live'&&s.live&&Object.keys(e.value).length===2){
        const feature=e.value.op==='listen'?duet:e.value.op==='portrait'?portrait:choice
        feature.receive(e.value.value)
      }
      return
    }
    voice.event(e)
    if(background&&e.op==='open')s.pc.setMuted(true)
  }
  function session({manual=false,initiator,config,name,peer}){
    const s={manual,initiator,name,peer,live:false,nextRequest:0,nextReply:0}
    if(manual)s.gate=createTalkGate(monotonic,packet=>s===channel&&s.live&&voice.send(packet))
    channel=s
    try{
      s.pc=call({manual,initiator,config,onEvent:e=>onCall(s,e),
        sendSignal:signal=>channel===s&&!!hub?.send({op:'signal',to:m.partner,signal})})
      if(s!==channel){s.pc.close();return s}
      voice.bind(s.pc)
      if(manual)patch({mode:'direct',error:''})
      else {
        patch({chat:'connecting',error:''})
        s.pc.start().catch(()=>{if(s===channel)end('连线没有建立')})
      }
    }catch{
      if(s===channel)end('当前浏览器无法使用实时通话')
    }
    return s
  }
  const direct=createExchange({patch,active:()=>channel||hub,session,stop:leave,now,...exchange})
  const canCall=!!url&&(url.startsWith('ws://127.0.0.1:')||!!relayConfig)
  function signal(e){
    if(e.from!==m.partner||m.mode!=='room'||!channel?.pc)return
    const s=channel
    s.pc.receive(e.signal).catch(()=>{if(s===channel)end('无法建立这次通话')})
  }
  function phone(e){
    if(e.value==='ask'){
      if(background||!canCall||m.chat||visibility.has(e.from)){hub.send({op:'call',to:e.from,value:'deny'});return}
      patch({chat:'incoming',partner:e.from,error:''})
      note('收到私聊邀请')
    }else if(e.from===m.partner){
      if(e.value==='allow'&&m.chat==='asking')session({initiator:true,config:relayConfig||undefined})
      if(e.value==='deny'||e.value==='end')end(e.value==='deny'?'朋友暂时不方便':'',false)
    }
  }
  function expireHosted(){
    if(m.mode!=='room')return
    hub?.expirePending?.()
    if(m.invite&&(m.expiry<=now()||monotonic()>=inviteDeadline)){
      patch({invite:'',expiry:0})
    }
  }
  function canShare(value){
    expireHosted()
    return !!value&&!background&&value===m.invite&&m.expiry>now()&&
      (m.mode==='room'?m.stage==='live'&&m.id===m.host:['offer','reply'].includes(m.stage))
  }
  function command(op,params={}){
    expireHosted()
    const deciding=op==='allow'||op==='deny'
    if(deciding&&(background||!m.pending.includes(params)))return false
    if((op==='call'||op==='signal')&&visibility.has(params.to))return false
    // Never let an old approval authorize a different person using the same room slot.
    if(deciding?hub?.send({op,id:params.id},params):hub?.send({op,...params})){
      if(m.error)patch({error:''})
      return true
    }
    patch({error:'操作未送达，请稍后再试'})
    return false
  }
  function callPeer(to,value){
    if(!canCall||visibility.has(to)||background&&value!=='end')return
    if(value==='end'||value==='deny'){
      if(to!==m.partner||!to||value==='deny'&&m.chat!=='incoming')return
      return end('',true,value)
    }
    if(!command('call',{to,value}))return
    if(value==='ask')patch({partner:to,chat:'asking'})
    if(value==='allow')session({initiator:false,config:relayConfig||undefined})
  }
  function roomEvent(e){
    switch(e.op){
      case 'welcome':
      case 'roster':{
        const id=e.id??m.id
        const boss=id===e.host
        if(e.invite)inviteDeadline=monotonic()+120000
        if(m.partner&&!e.people.some(p=>p.online&&p.id===m.partner))end('',false)
        people.roster(e.people,id)
        if(e.op==='welcome'){sent='';nextSend=0}
        patch({stage:'live',id,host:e.host,people:visibility.roster(e.people,id),
          invite:boss?e.invite??m.invite:'',pending:boss?m.pending:[],
          expiry:e.invite?now()+120000:boss?m.expiry:0,error:''})
        break
      }
      case 'pending':
        patch({pending:[...m.pending,e]})
        note(joinRequest)
        break
      case 'cancelled':patch({pending:m.pending.filter(p=>p.id!==e.id)});break
      case 'invite':
        inviteDeadline=monotonic()+120000
        patch({invite:e.invite,expiry:now()+120000})
        break
      case 'waiting':case 'connecting':patch({stage:e.op});break
      case 'reconnecting':
        end('',false)
        people.clear()
        patch({stage:e.op,invite:'',pending:[],people:[],expiry:0})
        break
      case 'state':receivePosition(e.id,e.state);break
      case 'ping':ping(e.from,e.value);break
      case 'signal':signal(e);break
      case 'call':phone(e);break
      case 'error':{
        const reason=errors[e.code]||'操作未能完成'
        // Match roomClient's call slot. Room controls can fail independently.
        if(m.partner&&['busy','offline','consent','order','missing'].includes(e.code))end(reason,false)
        else patch({error:reason})
        break
      }
      case 'ended':leave(ended[e.code]||'房间已结束');break
      case 'offline':leave('房间暂时连不上，可以改用双人直连。');break
    }
  }
  function join(name,invite=''){
    if(channel||hub||!url||m.stage!=='idle'||!validName(name)||invite&&!validToken(invite))return
    const h=room({url,onEvent:e=>{if(hub===h)roomEvent(e)}})
    hub=h
    patch({mode:'room',error:'',stage:'connecting'})
    if(!(invite?h.join(name,invite):h.create(name))&&hub===h)leave('无法连接当前房间')
  }
  function setHidden(id,value){
    const roster=visibility.change(m,id,value)
    if(!roster)return false
    people.silence(id)
    patch({people:roster,note:''})
    if(m.mode==='room'){
      // Release the existing single call slot normally. No visibility event,
      // reason, new invitation, moderation action or report goes on the wire.
      if(value&&m.partner===id)end('',true,m.chat==='incoming'?'deny':'end')
    }else if(channel?.manual&&channel.live){
      // Direct pose and chat share the same channel. Stop private activities,
      // release the mic and preserve the user's own speaker preference.
      const s=channel
      if(value){
        journeys.stop()
        if(!s.gate.held())s.wasMuted=background?!restoreSpeaker:!!m.voice?.muted
        s.gate.hide()
        restoreSpeaker=false
        portrait.cancel()
        choice.clearStops()
        choice.stop()
        duet.stop()
        voice.forget()
        s.pc.setMuted(true)
      }
      if(s===channel)patch({chat:'',talkGate:'closed'})
    }
    return true
  }
  function resumeTalk(){
    if(background||visibility.has(m.partner)||m.talkGate!=='closed'||
       !channel?.manual||!channel.live||channel.paused)return false
    patch({talkGate:'waiting',note:''})
    if(channel.gate.request())return true
    patch({talkGate:'closed'})
    note('连接繁忙，私聊仍关闭。')
    return false
  }
  function sendPing(value){
    if(background||m.stage!=='live'||m.mode==='direct'&&!canTalk()||
      !pingOk(value)||monotonic()<pingTime)return false
    const sent=hub?hub.send({op:'ping',value}):voice.send({op:'ping',value})
    if(!sent)return false
    pingTime=monotonic()+900
    note('我  '+phrases[value])
    return true
  }
  function publish(state,urgent=false){
    if(channel?.manual&&channel.paused)return
    if(m.stage!=='live'||!validState(state)||background&&state.scene!=='away')return
    if(state.scene==='away'||m.pair?.phase==='riding')state=quiet()
    // Cancel on the first local separation, even inside an 80 ms send interval.
    if(m.portrait&&!people.nearOnFoot(m.partner,state))portrait.separated()
    const time=monotonic()
    if(!urgent&&time<nextSend)return
    nextSend=time+80
    requestState(channel)
    if(channel?.resendState){
      channel.resendState=false
      if(canTalk())sent=''
    }
    last=state
    const signature=JSON.stringify(state)
    if(signature===sent&&(!rooftopSignal(state)||time<nextSignal))return
    const ok=hub?hub.publish(state):voice.send({op:'state',value:state})
    if(ok!==false){sent=signature;nextSignal=time+SIGNAL_PERIOD}
  }
  function expire(){
    if(channel?.gate?.expire()){
      patch({talkGate:'closed'})
      note('没有收到回音，私聊仍关闭。请重试或重新连接。')
    }
    direct.expire()
    expireHosted()
    journeys.expire()
    portrait.expire()
    voice.expire()
    duet.expire()
    choice.expire()
    if(m.stops&&canTalk()){
      const change=outing.sample(last,people.latest(m.partner),monotonic())
      if(change){
        patch({outing:change.view})
        if(change.line&&!m.error&&!m.voice?.active)note(change.line)
      }
    }
    if(background&&m.stage==='live')publish(quiet())
    if(m.note&&noteUntil<=monotonic())patch({note:''})
  }
  function away(){
    if(channel?.gate?.held()){
      channel.gate.cancel()
      patch({talkGate:'closed'})
    }
    journeys.stop()
    if(!background)restoreSpeaker=!m.voice?.muted
    portrait.cancel()
    duet.stop()
    choice.clearStops()
    choice.stop()
    background=true
    voice.forget()
    if(hub&&m.partner)end()
    channel?.pc?.setMuted(true)
    last=null
    if(hub&&m.stage!=='live')hub.publish(quiet())
    else publish(quiet(),true)
    if(m.note)patch({note:''})
  }
  function foreground(){
    expireHosted()
    if(!background)return
    background=false
    nextSend=0
    if(restoreSpeaker&&!channel?.gate?.held()&&!visibility.has(m.partner))channel?.pc?.setMuted(false)
    restoreSpeaker=false
    if(canTalk())portrait.resume()
  }
  const canTalk=()=>m.chat==='live'&&!channel?.paused&&!background&&!visibility.has(m.partner)
  return {
    setHidden,resumeTalk,pair:journeys.ui,
    portrait:{nearby,ask:portrait.ask,accept:portrait.accept,cancel:portrait.cancel,
      subject:view=>portrait.allowed(view)?people.list('street').find(p=>p.id===m.partner)?.state:null,
      allowed:portrait.allowed,expose:portrait.expose},
    choice:{start:()=>canTalk()&&choice.start(),
      keep:view=>canTalk()&&choice.keep(view),clearStops:choice.clearStops,
      isCurrent:stops=>canTalk()&&choice.isCurrent(stops),
      accept:()=>canTalk()&&choice.accept(),
      pick:id=>canTalk()&&choice.pick(id),stop:choice.stop},
    listen:{offer:id=>canTalk()&&duet.start(id),
      accept:()=>canTalk()&&duet.accept(),stop:duet.stop},
    join,command,callPeer,canShare,make:direct.make,complete:direct.complete,leave,sendPing,
    publish,expire,away,foreground,canCall,hasRooms:!!url,relayOnly:relayConfig?.iceTransportPolicy==='relay',
    frames:people.list,position:people.point,relative:(id,view)=>people.relative(id,last,view),
    chat:{say:t=>canTalk()&&voice.say(t),seen:voice.seen,press:()=>canTalk()?voice.press():Promise.resolve(false),release:voice.release,
      mute:()=>canTalk()&&voice.mute(),speak:()=>canTalk()&&voice.speak(),forget:voice.forget},
    read:()=>m,subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},
  }
}
