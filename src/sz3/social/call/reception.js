// Read only WebRTC's numeric receive levels. No sample buffers, devices,
// signalling or member IDs. Synchronization sources can outlive a press by
// several seconds, so a repeated timestamp must not extend the hold.
const threshold=.005
const holdMs=420
const periodMs=100

function meter(receiver,opened){
  let last=opened,previous=null
  async function stats(){
    const reports=await receiver.getStats()
    for(const r of reports.values()){
      if(r.type!=='inbound-rtp'||(r.kind&&r.kind!=='audio'))continue
      const {packetsReceived:packets,audioLevel,totalAudioEnergy:energy,totalSamplesDuration:duration}=r
      if(!Number.isFinite(packets))continue
      const before=previous
      previous={packets,energy,duration}
      // Establish a fresh baseline after mute or a background transition.
      if(!before||packets<=before.packets)return false
      if(Number.isFinite(audioLevel)&&audioLevel>=threshold&&audioLevel<=1)return true
      const dt=duration-before.duration
      const delta=energy-before.energy
      return dt>0&&delta<=dt&&delta>=dt*threshold**2
    }
    return false
  }
  return ()=>{
    let sources
    try{sources=receiver.getSynchronizationSources?.()}catch{/* optional API */}
    if(sources){
      if(!sources.length)return false
      let latest=last,heard=false,measurable=false
      for(const {timestamp,audioLevel} of sources){
        if(!Number.isFinite(audioLevel)||audioLevel<0||audioLevel>1||!Number.isFinite(timestamp))continue
        measurable=true
        if(timestamp<=last)continue
        latest=Math.max(latest,timestamp)
        if(audioLevel>=threshold)heard=true
      }
      last=latest
      if(measurable)return heard
    }
    return typeof receiver.getStats==='function'?stats():false
  }
}

export function createReception(notify,{
  now=()=>performance.now(),every=setInterval,cancel=clearInterval,
}={}){
  let session=null,active=false
  function set(value){
    if(value===active)return
    active=value
    notify(value)
  }
  return function listen(receiver){
    if(session&&receiver===session.receiver)return
    if(session)cancel(session.timer)
    session=null
    set(false)
    if(!receiver||(!receiver.getSynchronizationSources&&!receiver.getStats))return
    const current=session={receiver}
    const read=meter(receiver,now())
    let until=0,pending=false
    current.timer=every(async()=>{
      if(current!==session)return
      const at=now()
      if(!pending){
        pending=true
        try{
          const result=read()
          const heard=typeof result==='boolean'?result:await result
          if(heard)until=at+holdMs
        }catch{/* A missing or closed receiver must never hold down music. */}
        finally{pending=false}
      }
      if(current===session)set(now()<until)
    },periodMs)
  }
}
