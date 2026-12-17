// Two people, one track from the installed catalogue. The data channel
// carries a short-lived offer and occasional position checks. No URLs or audio.
export function createListening({songs=[],radio,now,notify,send,random=Math.random}){
  const supported=new Set(songs.map(song=>song.id))
  // A repeated offer must not reopen a dismissed invitation or restart its clock.
  const received=new Set()
  let phase='',group=null,deadline=0,asked=0,lease=null
  let lastOffer=-Infinity,lastSend=-Infinity
  let follow=false,probe=null,nextProbe=Infinity,lastReply=-Infinity,lastSeek=-Infinity
  const playable=()=>!!lease&&lease.ready?.()!==false
  // Only the guest asks for a fresh position after joining. A host cannot
  // push a queue of seeks. A lost check leaves local playback untouched.
  function checkClock(){
    const time=now()
    if(!follow||phase!=='playing')return
    if(!playable()){probe=null;nextProbe=time+450;return}
    if(probe!==null&&time-probe>1800)probe=null
    if(time<nextProbe||probe!==null)return
    nextProbe=time+11200
    probe=time
    if(!reply('check'))probe=null
  }
  function sample(at){
    const time=now()
    if(!follow||phase!=='playing'||probe===null)return
    const elapsed=time-probe
    probe=null
    if(!playable()||elapsed<0||elapsed>1300||time-lastSeek<2400)return
    const target=at+Math.round(elapsed/2)
    if(target<=600000&&Math.abs(target-lease.elapsed())>390){
      if(lease.align(target))lastSeek=time
    }
  }
  const enabled=()=>!!radio&&supported.size>0
  function show(mode,note=''){
    phase=mode
    notify(phase?{mode,id:group.id}:null,note)
  }
  function reply(op,at=0){
    return !!group&&!!send({op:'listen',value:[op,group.ticket,group.id,at]})
  }
  function reset(tell=false,note=''){
    if(!group)return
    if(tell)reply('end')
    group=null
    const previous=lease
    lease=null
    deadline=asked=0
    follow=false
    probe=null
    nextProbe=Infinity
    lastReply=lastSeek=-Infinity
    show('',note)
    previous?.release()
  }
  function expire(){
    if(!group)return
    if(lease&&!lease.current())reset(true,'这首歌听完了')
    else if(deadline&&now()>=deadline)
      reset(true,phase==='offered'?'同听邀请已过期':'同听邀请已过期，请朋友重新邀请')
    else if(phase==='waiting'&&now()-asked>=6500)reset(true,'没有收到回应')
    else checkClock()
  }
  function close(){
    reset()
    received.clear()
    lastOffer=lastSend=-Infinity
  }
  function start(id){
    expire()
    if(!enabled()||group||!supported.has(id)||now()-lastSend<4000)return false
    lastSend=now()
    const local=radio.singleTrack(id)
    if(!local)return false
    lease=local
    group={ticket:1+Math.floor(random()*2147483646),id}
    if(!reply('offer')){reset();return false}
    deadline=now()+30000
    show('offered','已邀请对方一起听')
    return true
  }
  function accept(){
    expire()
    if(phase!=='incoming')return false
    const offer=group
    // Only this click can start audio on the receiving device.
    const local=radio.singleTrack(offer.id)
    const sent=local&&group===offer&&now()<deadline&&reply('join')
    if(!sent||group!==offer){
      local?.release()
      // Keep the original ticket and deadline. Closing during send wins.
      if(group!==offer)return false
      expire()
      if(group!==offer)return false
      const joinError=local?'加入没发出去，网络恢复后再点一次。':'本机暂时无法播放，请稍后重试。'
      notify({mode:phase,id:offer.id,joinError},'')
      return false
    }
    lease=local
    asked=now()
    show('waiting')
    return true
  }
  function receive(msg){
    if(!enabled()||!Array.isArray(msg)||msg.length!==4)return
    const [op,ticket,id,at]=msg
    if(!supported.has(id)||!Number.isInteger(ticket)||ticket<1||ticket>2147483647||
       !Number.isInteger(at)||at<0||at>600000||op!=='at'&&op!=='sample'&&at!==0)return
    expire()
    if(op==='offer'){
      const key=ticket+':'+id
      if(received.has(key))return
      if(phase==='offered'){
        reset(true,'你们同时发出了邀请，稍后再试')
        return
      }
      if(now()-lastOffer<4000||group)return
      received.add(key)
      group={ticket,id}
      lastOffer=now()
      deadline=now()+30000
      show('incoming','朋友想和你一起听歌')
      return
    }
    if(!group||group.id!==id||group.ticket!==ticket)return
    if(op==='end'){
      const ended=phase==='incoming'?'同听邀请已结束，请朋友重新邀请':'同听已结束'
      return reset(false,phase==='offered'?'朋友这次不听了':ended)
    }
    if(op==='sample')return sample(at)
    if(op==='check'&&phase==='playing'&&!follow&&playable()&&now()-lastReply>=750){
      lastReply=now()
      reply('sample',lease.elapsed())
      return
    }
    if(op==='join'&&phase==='offered'){
      if(!reply('at',lease.elapsed()))return reset(true,'没有连上，请再试')
      deadline=0
      show('playing','正在一起听')
    }else if(op==='at'&&phase==='waiting'){
      const halfTrip=Math.min(700,Math.round((now()-asked)/2))
      if(!lease.align(at+halfTrip))return reset(true,'这首歌快结束了，试试下一首')
      follow=true
      nextProbe=now()+820
      deadline=0
      show('playing','正在一起听')
    }
  }
  return {enabled,start,accept,stop:()=>reset(true),close,expire,receive}
}
