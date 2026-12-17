import {audioBus,getAudioSettings,subscribeAudioSettings} from '../mixer.js'
import {getAudioCtx} from '../engine/sharedCtx.js'
import {playLever,skidMix,startSkid} from './voice.js'

function audible(){
  const s=getAudioSettings()
  return !s.muted&&s.master>0&&s.engine>0
}

export function createSkidPlayer({
  tab=globalThis.document,surface=globalThis.window,open=getAudioCtx,
}={}){
  let ctx=null,car=null,held=false,skid=null,lever=null
  let away=false,disposed=false,retryAt=0

  function silence(){
    skid?.stop()
    lever?.stop()
    skid=lever=null
    // Re-sample the lever on return. Never replay edges missed in the background.
    held=null
  }
  function visibility(){if(tab?.hidden)silence()}
  function hide(){away=true;silence()}
  function show(){away=false}
  function contextChanged(){if(ctx?.state!=='running')silence()}
  const off=subscribeAudioSettings(()=>{if(!audible())silence()})
  tab?.addEventListener('visibilitychange',visibility)
  surface?.addEventListener('pagehide',hide)
  surface?.addEventListener('pageshow',show)

  function update(v){
    if(disposed)return
    if(v!==car){
      silence()
      car=v
      held=false
    }
    if(!v?.driving||v.paused||!(v.condition>0)||away||tab?.hidden||!audible()){
      if(held!==null)silence()
      return
    }
    const pressed=!!v.handbrake
    const edge=held!==null&&pressed!==held
    held=pressed
    const mix=skidMix(v)
    if(!edge&&!mix&&!skid)return
    if(retryAt&&performance.now()<retryAt)return
    try{
      if(!ctx){
        ctx=open()
        if(!ctx){retryAt=performance.now()+1000;return}
        ctx.addEventListener?.('statechange',contextChanged)
      }
      if(ctx.state!=='running'){silence();return}
      retryAt=0
      const bus=audioBus(ctx,'engine')
      if(edge){
        lever?.stop()
        lever=playLever(ctx,bus,pressed,()=>{lever=null})
      }
      if(skid){
        if(!skid.update(mix))skid=null
      }else if(mix)skid=startSkid(ctx,bus,mix)
    }catch{
      silence()
      retryAt=performance.now()+1000
    }
  }
  function dispose(){
    if(disposed)return
    disposed=true
    silence()
    off()
    tab?.removeEventListener('visibilitychange',visibility)
    surface?.removeEventListener('pagehide',hide)
    surface?.removeEventListener('pageshow',show)
    ctx?.removeEventListener?.('statechange',contextChanged)
    car=ctx=null
  }
  return {update,dispose}
}
