import {getAudioSettings,subscribeAudioSettings} from '../../../audio/mixer.js'
import {createReception} from './reception.js'

// Push to talk never grants persistent capture. The expression of consent
// is the current press, not a previous browser permission or a room ticket.
function stopStream(stream){
  for(const track of stream?.getTracks()??[]){
    track.enabled=false
    track.stop()
  }
}

export function createVoice(emit,ready){
  let sender=null,held=null,disposed=false,asking=false
  let player=null,remote=null,muted=false,playAttempt=0
  let receiver=null,playing=false
  const listen=createReception(active=>emit({op:'receiving',active}))
  let operations=Promise.resolve()
  const mic=(active,pending,reason)=>emit({op:'microphone',active,pending,reason})
  const speaker=blocked=>emit({op:'speaker',blocked,muted})
  function refresh(){
    const audible=!disposed&&playing&&ready()&&player&&!player.muted&&!player.paused&&
      remote&&!remote.muted&&remote.readyState==='live'&&!globalThis.document?.hidden
    listen(audible?receiver:null)
  }
  function level(){
    if(!player)return
    const mixer=getAudioSettings()
    const volume=mixer.muted?0:Math.min(1,mixer.master*mixer.voice)
    player.muted=muted||volume===0||!!globalThis.document?.hidden
    try{player.volume=volume}catch{/* A phone may enforce the system volume. */}
    refresh()
  }
  const unsubscribe=subscribeAudioSettings(level)
  globalThis.document?.addEventListener?.('visibilitychange',level)
  function queue(task){
    const result=operations.then(task)
    operations=result.catch(()=>{})
    return result
  }
  function release(reason){
    const press=held
    if(!press)return
    held=null
    press.cancel(false)
    if(press.track){
      press.track.removeEventListener('ended',press.ended)
      stopStream(press.stream)
      // Serialize detaches with replaceTrack. A late resolution from an
      // earlier press cannot detach or enable a subsequent press.
      queue(()=>!disposed&&sender.replaceTrack(null))
    }
    mic(false,false,reason)
  }
  async function capture(press){
    try{
      let stream
      asking=true
      try{
        stream=await globalThis.navigator.mediaDevices.getUserMedia({audio:true,video:false})
      }finally{asking=false}
      if(held!==press){stopStream(stream);return false}
      const track=stream.getAudioTracks()[0]
      if(!track||track.readyState==='ended'||stream.getTracks().length!==1){
        stopStream(stream)
        release('unavailable')
        return false
      }
      track.enabled=false
      press.track=track
      press.stream=stream
      press.ended=()=>{if(held===press)release('ended')}
      track.addEventListener('ended',press.ended)
      await queue(()=>held===press&&sender.replaceTrack(track))
      if(held!==press)return false
      if(!ready()||globalThis.document?.hidden||track.readyState==='ended'){
        release('ended')
        return false
      }
      track.enabled=true
      mic(true,false,'talking')
      return true
    }catch(error){
      if(held===press)release(error?.name==='NotAllowedError'?'denied':'failed')
      return false
    }
  }
  async function startTalk(){
    if(disposed||!sender||!ready()||globalThis.document?.hidden||asking||held)return false
    if(!globalThis.navigator?.mediaDevices?.getUserMedia){
      mic(false,false,'unavailable')
      return false
    }
    const press={}
    held=press
    const cancelled=new Promise(resolve=>{press.cancel=resolve})
    mic(false,true,'requesting')
    if(held!==press)return false
    return Promise.race([capture(press),cancelled])
  }
  async function resumeAudio(){
    if(disposed||!player||muted)return false
    const id=++playAttempt
    try{
      await player.play()
      if(disposed||playAttempt!==id)return false
      playing=true
      speaker(false)
      refresh()
      return true
    }catch{
      if(!disposed&&playAttempt===id){
        playing=false
        refresh()
        speaker(true)
      }
      return false
    }
  }
  function setMuted(value){
    if(disposed)return
    muted=!!value
    playAttempt++
    level()
    speaker(false)
    if(!muted)void resumeAudio()
  }
  function attach(track,source){
    if(disposed||remote===track)return
    if(remote)throw Error('duplicate')
    remote=track
    receiver=source
    player=globalThis.document.createElement('audio')
    level()
    player.setAttribute('playsinline','')
    // Transceiver tracks may have no stream in the remote event.
    player.srcObject=new MediaStream([remote])
    remote.addEventListener('unmute',resumeAudio)
    remote.addEventListener('mute',refresh)
    remote.addEventListener('ended',refresh)
    player.addEventListener?.('pause',refresh)
    player.addEventListener?.('playing',refresh)
    void resumeAudio()
  }
  function close(){
    if(disposed)return
    disposed=true
    listen(null)
    receiver=null
    unsubscribe()
    globalThis.document?.removeEventListener?.('visibilitychange',level)
    release('ended')
    sender=null
    playAttempt++
    if(remote){
      remote.removeEventListener('unmute',resumeAudio)
      remote.removeEventListener('mute',refresh)
      remote.removeEventListener('ended',refresh)
      remote.stop()
      remote=null
    }
    if(player){
      player.removeEventListener?.('pause',refresh)
      player.removeEventListener?.('playing',refresh)
      player.pause()
      player.srcObject=null
      player.remove()
      player=null
    }
  }
  return {bind:s=>{sender=s},attach,close,refresh,startTalk,stopTalk:()=>release('released'),
    hide:()=>release('hidden'),setMuted,resumeAudio}
}
