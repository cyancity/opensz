import {audioBus,getAudioSettings} from '../../../audio/mixer.js'
import {getAudioCtx} from '../../../audio/engine/sharedCtx.js'
import {previewFocus} from '../../../audio/radio/preview.js'
import {isPaused,onPauseChange} from '../../screen/pause.js'
import {clamp,duration,beatAt} from './score.js'

const plucks=[262,330,392,523,587,330,392,440,523,587,659,784,523,392,330,262]
function notes(d,beat){
  if(beat>4&&beat<=10&&d.direction==='down')return plucks[15-beat]
  if(beat===12&&d.dim==='stairs')return 440
  return plucks[beat]
}

// A small scored paper chime. The shared bus owns mute and gain. No
// autoplay, requests, sampling, microphone or change to ambient settings.
export function createChime({settings=getAudioSettings,open=getAudioCtx,bus=audioBus,focus}={}){
  const voices=new Set()
  const preview=previewFocus(audible,focus)
  let ctx=null
  function stop(){
    preview.stop()
    for(const voice of voices){
      try{voice.node.stop()}catch{/* already stopped */}
      voice.release()
    }
    ctx=null
  }
  function audible(){
    const s=settings()
    return !s.muted&&s.master>0&&s.ambient>0
  }
  function arm(){
    stop()
    try{if(audible())ctx=open()}catch{/* captions remain available */}
  }
  function play(d,beat){
    if(!ctx||ctx.state!=='running'||!audible())return
    try{
      const now=ctx.currentTime,walking=beat>4&&beat<11
      const length=walking?.22:.41
      const gain=ctx.createGain(),node=ctx.createOscillator()
      const voice={node,release(){
        if(!voices.delete(voice))return
        node.onended=null
        node.disconnect()
        gain.disconnect()
      }}
      voices.add(voice)
      node.onended=voice.release
      node.type=walking?'triangle':'sine'
      node.frequency.value=notes(d,beat)
      gain.gain.setValueAtTime(0,now)
      gain.gain.linearRampToValueAtTime(walking?.038:.046,now+.009)
      gain.gain.exponentialRampToValueAtTime(.0001,now+length)
      gain.connect(bus(ctx,'ambient'))
      node.connect(gain)
      node.start(now)
      node.stop(now+length+.01)
      preview.start()
    }catch{stop()}
  }
  return {play,arm,stop}
}

// Resume only after an explicit act. The visible frame, rather than wall
// time since opening the panel, is the source of the next logical beat.
export function createDeck(d,render,{
  chime=createChime(),motion=()=>!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,
  hidden=isPaused,listen=onPauseChange,request=fn=>requestAnimationFrame(fn),cancel=id=>cancelAnimationFrame(id),
}={}){
  let time=0,playing=false,run=0,handle,last=null,painted=-1,beat=-1,released=false
  const output=()=>render({time,playing,reduced:!motion()})
  function halt(){
    run++
    if(handle!=null)cancel(handle)
    last=handle=null
    chime.stop()
    playing=false
  }
  function pause(){
    if(!playing)return
    halt()
    time=beatAt(time)
    output()
  }
  const unsubscribe=listen(stop=>{if(stop)pause()})
  function seek(t){
    if(released||hidden())return
    halt()
    time=beatAt(t)
    output()
  }
  function play(from=time,{silent=false}={}){
    if(released||hidden())return
    halt()
    const token=run
    playing=true
    time=from>=duration?0:beatAt(from)
    painted=time
    beat=time|0
    if(!silent){chime.arm();chime.play(d,beat)}
    output()
    function tick(now){
      if(token!==run)return
      if(hidden()){pause();return}
      if(last!=null)time=Math.min(duration,time+clamp((now-last)/1000,0,.2))
      last=now
      const next=beatAt(time),changed=next!==beat
      if(changed&&next<duration&&!silent)chime.play(d,next)
      beat=next
      if(time>=duration){halt();output();return}
      if(changed||(motion()&&time-painted>=1/24)){
        painted=time
        output()
      }
      if(token===run)handle=request(tick)
    }
    handle=request(tick)
  }
  return {seek,play,pause,step:n=>seek(beatAt(time)+n),toggle:()=>playing?pause():play(),
    dispose(){released=true;halt();unsubscribe()}}
}
