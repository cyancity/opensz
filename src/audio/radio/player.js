import {createPlayhead} from './playhead.js'
import {audioBus,getAudioSettings} from '../mixer.js'

// A single streaming element keeps the same mobile media permission across
// tracks. Its optional Web Audio source is attached once, never per song.
export function createPlayer({host,open,notify}){
  let media=null,ctx=null,source=null,level=null,url=''
  let ticket=0,active=false,started=false,timer=null
  const playhead=createPlayhead(()=>host?.performance?.now?.()??performance.now())
  const clear=()=>{clearTimeout(timer);timer=null}
  function hush(){
    if(!media)return
    try{
      if(level){
        level.gain.cancelScheduledValues(ctx.currentTime)
        level.gain.setValueAtTime(0,ctx.currentTime)
      }else media.muted=true
    }catch{/* A device interruption may have closed the graph. */}
    try{media.pause()}catch{/* Already detached. */}
  }
  function stop(unload=false){
    ticket++
    active=started=false
    clear()
    if(!media)return
    playhead.clear()
    media.onloadedmetadata=media.onplaying=media.onpause=media.onended=media.onerror=media.onwaiting=null
    hush()
    if(unload&&url){
      url=''
      try{media.removeAttribute('src');media.load()}catch{/* Detached on navigation. */}
    }
  }
  function fail(reason){
    stop(reason==='error'||reason==='unsupported')
    notify(reason)
  }
  function update(gain){
    if(!media)return true
    try{
      if(level){
        const param=level.gain,t=ctx.currentTime
        param.cancelScheduledValues(t)
        param.setTargetAtTime(gain,t,gain<param.value ? .018 : .16)
      }else{
        const settings=getAudioSettings()
        const volume=settings.muted?0:gain*settings.master*settings.music
        media.volume=volume
        // Some mobile devices ignore element volume. Do not play at an
        // uncontrolled level if a Web Audio graph could not be established.
        if(!Number.isFinite(media.volume)||Math.abs(media.volume-volume)>.001)throw Error()
        media.muted=!volume
      }
      return true
    }catch{fail('unsupported');return false}
  }
  function ready(){
    if(!active||!started||ctx&&ctx.state!=='running')return
    clear()
    notify('playing')
  }
  function deviceState(){
    if(!active)return
    if(ctx.state==='running')ready()
    else if(ctx.state==='closed')fail('unsupported')
    else if(started)fail('blocked')
  }
  function ensure(){
    if(media){
      if(ctx&&ctx.state!=='running')open()
      return
    }
    media=host?.document?.createElement?.('audio')??new host.Audio()
    media.preload='none'
    media.autoplay=false
    media.setAttribute?.('playsinline','')
    media.setAttribute?.('webkit-playsinline','')
    media.setAttribute?.('disableremoteplayback','')
    let shared
    try{shared=open()}catch{/* Try controlled HTML audio instead. */}
    if(!shared?.createMediaElementSource)return
    const bus=audioBus(shared,'music')
    const gain=shared.createGain()
    gain.gain.value=0
    try{source=shared.createMediaElementSource(media)}
    catch{return}
    ctx=shared
    level=gain
    source.connect(level)
    level.connect(bus)
    ctx.addEventListener?.('statechange',deviceState)
  }
  function play(next,gain){
    stop()
    const id=ticket
    try{
      ensure()
      if(!update(gain))return
      const element=media
      const current=()=>active&&ticket===id&&element===media
      const loading=()=>{
        if(!current()||timer!=null)return
        timer=setTimeout(()=>{
          if(current())fail(ctx&&ctx.state!=='running'?'blocked':'error')
        },12000)
        notify('loading')
      }
      const playing=()=>{
        if(!current()){
          // Ignore stale completions after a switch. A late start after a
          // pause or disposal must never leave the obsolete element running.
          if(!active||media!==element)element.pause()
          return
        }
        if(element.paused)return
        if(!playhead.apply(element,true))return fail('error')
        started=true
        ready()
      }
      const rejected=error=>{
        if(!current())return
        fail(['NotAllowedError','AbortError'].includes(error?.name)?'blocked':'error')
      }
      if(url!==next){
        url=next
        element.src=next
      }else if(element.ended)element.currentTime=0
      element.onloadedmetadata=()=>{
        if(current()&&!playhead.apply(element,false))fail('error')
      }
      element.onended=()=>{
        if(current()&&element.ended){stop();notify('ended')}
      }
      element.onerror=()=>{if(current()&&element.error)fail('error')}
      element.onpause=()=>{
        if(current()&&element.paused&&!element.ended&&!element.error)fail('blocked')
      }
      element.onwaiting=()=>{if(current()){started=false;loading()}}
      element.onplaying=playing
      active=true
      loading()
      // play() and the shared context's resume() run in the original
      // activation stack. Never await loading or a permission check first.
      if(current())element.play()?.then?.(playing,rejected)
    }catch(error){fail(error?.name==='NotAllowedError'?'blocked':'unsupported')}
  }
  function dispose(){
    stop(true)
    ctx?.removeEventListener?.('statechange',deviceState)
    source?.disconnect()
    level?.disconnect()
    media=ctx=source=level=null
    // The other audio buses still own the shared context.
  }
  function elapsed(){
    const time=media?.currentTime
    return active&&Number.isFinite(time)&&time>=0?Math.round(time*1000):0
  }
  function align(ms,moving=false){
    return active&&playhead.cue(media,ms,moving)
  }
  return {play,stop,dispose,update,elapsed,align}
}
