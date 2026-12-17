import {audioBus,getAudioSettings,subscribeAudioSettings} from '../mixer.js'
import {getAudioCtx,runningAudioCtx} from '../engine/sharedCtx.js'
import {registerCarCues} from './carCues.js'

const folder=(import.meta.env?.BASE_URL||'/')+'audio/field/'
const clips={
  road:{file:'road.mp3',bus:'ambient',level:.32,loop:true},
  birds:{file:'birds.mp3',bus:'ambient',level:.47},
  'car-pass':{file:'car-pass.mp3',bus:'engine',level:.32,cooldown:12500},
  'car-door':{file:'car-door.mp3',bus:'ambient',level:.61,cooldown:320},
  'car-horn':{file:'car-horn.mp3',bus:'ambient',level:.56,car:true,warmOnly:true},
  'car-start':{file:'car-start.mp3',bus:'engine',level:.74,car:true,maxAge:300},
  purchase:{file:'purchase.mp3',bus:'ambient',level:.82,cooldown:260},
  metro:{file:'metro.mp3',bus:'ambient',level:.69,cooldown:6800},
}
const gestures=['pointerdown','keydown','touchend','click']
const listenOptions={capture:true,passive:true}
const purchaseWait=180,firstMaxAge=650
const canPlay=bus=>{
  const s=getAudioSettings()
  return !s.muted&&s.master>0&&s[bus]>0
}

export function createFieldPlayer({
  surface=globalThis.window,tab=globalThis.document,open=getAudioCtx,current,
  request=(url,options)=>fetch(url,options),clock=()=>performance.now(),random=Math.random,
}={}){
  // Web Audio decodes at the device sample rate. Bound the actual resident PCM,
  // not just the size of the compressed files. Active sources own their buffers.
  const portable=!!(surface?.navigator?.maxTouchPoints||surface?.navigator?.connection?.saveData)
  const budget=(portable?4:8)*1024*1024
  const cache=new Map(),pending=new Map(),voices=new Map(),retry=new Map()
  let bytes=0,enabled=false,ctx=null,unsubscribe=null,nextTick=0
  let road=false,inside=false,dark=false,speed=0,nextBird=0,nextPass=0
  let unlockAt=-Infinity,firstSound=null
  let removeCues=null,driving=null
  let hand=null,purchaseUntil=0

  function ready(){
    return enabled&&!tab?.hidden&&ctx?.state==='running'
  }
  function deviceChanged(){
    if(!hand||ready())return
    if(ctx?.state==='suspended'&&firstSound?.cue===hand&&clock()-firstSound.at<firstMaxAge)return
    hand.stop()
  }
  function adopt(next){
    if(next===ctx)return
    hand?.stop()
    ctx?.removeEventListener?.('statechange',deviceChanged)
    removeCues?.()
    ctx=next
    ctx?.addEventListener?.('statechange',deviceChanged)
    removeCues=ctx?registerCarCues(ctx,{begin,horn}):null
  }
  function activate(event){
    // Never call getAudioCtx from a frame or a delayed network callback.
    if(!enabled||!event.isTrusted||event.repeat||tab?.hidden||ctx?.state==='running')return
    if(!canPlay('engine')&&!canPlay('ambient'))return
    try{
      adopt(open())
      unlockAt=clock()
      if(firstSound&&unlockAt-firstSound.at>=firstMaxAge){
        firstSound.cue?.stop()
        firstSound=null
      }
      nextTick=0
    }catch{
      hand?.stop()
      ctx?.removeEventListener?.('statechange',deviceChanged)
      ctx=null
    }
  }
  function visibility(){if(tab?.hidden)stopField()}
  function attach(){
    enabled=true
    for(const name of gestures)surface?.addEventListener(name,activate,listenOptions)
    surface?.addEventListener('pagehide',stopField)
    tab?.addEventListener('visibilitychange',visibility)
    unsubscribe=subscribeAudioSettings(settingsChanged)
  }
  function cacheClip(name,buffer){
    const size=buffer.length*buffer.numberOfChannels*4
    if(!(size>0)||size>budget)return
    while(bytes+size>budget&&cache.size){
      const oldest=cache.keys().next().value
      bytes-=cache.get(oldest).size
      cache.delete(oldest)
    }
    bytes+=size
    cache.set(name,{buffer,size})
  }
  function discard(name,fade=false){
    const loading=pending.get(name)
    if(loading){
      pending.delete(name)
      clearTimeout(loading.timer)
      loading.controller.abort()
    }
    const voice=voices.get(name)
    if(!voice)return
    if(fade&&ready()){
      if(voice.fading)return
      voice.fading=true
      const t=ctx.currentTime
      voice.gain.gain.setTargetAtTime(0,t,.035)
      voice.source.stop(t+.18)
    }else{
      try{voice.source.stop()}catch{/* already ended */}
      voice.release()
    }
  }
  function settingsChanged(){
    if(!canPlay('ambient'))hand?.stop()
    if(driving&&!canPlay('engine'))driving.ignite=false
    if(firstSound&&!canPlay(clips[firstSound.name].bus))firstSound=null
    for(const name of Object.keys(clips)){
      if(!canPlay(clips[name].bus))discard(name)
    }
    nextTick=0
  }
  function stopField(){
    if(!enabled)return
    enabled=false
    hand?.stop()
    ctx?.removeEventListener?.('statechange',deviceChanged)
    for(const event of gestures)surface?.removeEventListener(event,activate,true)
    surface?.removeEventListener('pagehide',stopField)
    tab?.removeEventListener('visibilitychange',visibility)
    unsubscribe?.()
    unsubscribe=null
    removeCues?.()
    removeCues=null
    for(const name of Object.keys(clips))discard(name)
    cache.clear()
    retry.clear()
    purchaseUntil=0
    firstSound=null
    unlockAt=-Infinity
    bytes=nextTick=nextBird=nextPass=0
    // The common context also serves engine, showroom and hand effects.
    // Own no audio device and never suspend or close it on their behalf.
    ctx=null
  }
  function roadLevel(){
    return clips.road.level*(dark?.57:1)*(inside?.45:1)*(1-.32*Math.min(1,speed/24))
  }
  function canStart(name){
    if(!ready()||!canPlay(clips[name].bus)||voices.has(name))return false
    if(clips[name].car){
      const v=driving?.vehicle
      return !!v?.driving&&!v.paused&&v.condition!==0
    }
    if(name==='metro'||name==='car-door'||name==='purchase')return true
    if(voices.has('metro')||pending.has('metro'))return false
    if(name==='birds')return !inside&&!dark&&speed<7
    if(name==='car-pass')return road&&!inside
    return road
  }
  function start(name,buffer,cue){
    if(!canStart(name))return false
    const clip=clips[name],source=ctx.createBufferSource(),gain=ctx.createGain()
    const voice={source,gain,pan:null,level:clip.loop?roadLevel():clip.level,fading:false}
    voice.release=()=>{
      if(voices.get(name)===voice)voices.delete(name)
      source.onended=null
      source.disconnect()
      voice.pan?.disconnect()
      gain.disconnect()
    }
    try{
      source.onended=()=>{voice.release();cue?.stop()}
      source.buffer=buffer
      source.loop=!!clip.loop
      if(name==='car-pass'&&ctx.createStereoPanner){
        const pan=voice.pan=ctx.createStereoPanner()
        const side=random()<.5?-.62:.62
        pan.pan.setValueAtTime(side,ctx.currentTime)
        pan.pan.linearRampToValueAtTime(-side,ctx.currentTime+4.5)
        source.connect(pan)
        pan.connect(gain)
      }else source.connect(gain)
      gain.connect(audioBus(ctx,clip.bus))
      if(clip.loop){
        gain.gain.value=0
        gain.gain.setTargetAtTime(voice.level,ctx.currentTime,.22)
      }else gain.gain.value=voice.level
      voices.set(name,voice)
      source.start()
      if(name==='purchase')purchaseUntil=clock()+clip.cooldown
      else if(clip.cooldown)retry.set(name,clock()+clip.cooldown)
      if(name==='metro')for(const key of ['road','birds','car-pass'])discard(key,true)
      return true
    }catch(error){voice.release();throw error}
  }
  async function load(name,time,cue){
    const controller=new AbortController()
    function fail(){
      if(pending.get(name)!==task)return
      pending.delete(name)
      retry.set(name,clock()+30000)
      controller.abort()
      cue?.synthesize()
    }
    const now=clock()
    const deadline=cue?Math.min(now+purchaseWait,time+firstMaxAge):now+7000
    const task={controller,timer:setTimeout(fail,deadline-now)}
    pending.set(name,task)
    try{
      const response=await request(folder+clips[name].file,{
        signal:controller.signal,credentials:'omit',redirect:'error',cache:'force-cache',
      })
      if(pending.get(name)!==task)return
      if(!response.ok)throw Error('Missing field recording')
      const data=await response.arrayBuffer()
      if(pending.get(name)!==task)return
      if(!data.byteLength||data.byteLength>150000)throw Error('Unexpected field recording size')
      const buffer=await ctx.decodeAudioData(data)
      if(pending.get(name)!==task)return
      const clip=clips[name]
      if(clip.car&&(buffer.numberOfChannels!==1||!(buffer.duration>0&&buffer.duration<1.2)))
        throw Error('Unexpected vehicle clip')
      cacheClip(name,buffer)
      // A blocked event loop can deliver the decode before an overdue timer.
      if(cue&&clock()>=deadline){cue.synthesize();return}
      // Never let the horn load callback play over its immediate fallback.
      if(!clip.warmOnly&&(name==='road'||clock()-time<(clip.maxAge??950))){
        if(!start(name,buffer,cue))cue?.stop()
      }
    }catch{
      fail()
    }finally{
      clearTimeout(task.timer)
      if(pending.get(name)===task)pending.delete(name)
    }
  }
  function queue(name,now,cue){
    if(!canStart(name)||pending.has(name))return false
    // Recording backoff must not suppress a later valid synthetic payment.
    if(name==='purchase'&&(now<purchaseUntil||(!cue&&hand?.kind==='pay')))return false
    if(now<(retry.get(name)||0))return cue?.synthesize()??false
    const hit=cache.get(name)
    if(!hit){
      load(name,now,cue)
      return true
    }
    cache.delete(name)
    cache.set(name,hit)
    try{return start(name,hit.buffer,cue)}
    catch{retry.set(name,now+30000);return cue?.synthesize()??false}
  }
  // One interruptible group covers both a pending coin recording and all
  // scheduled Foley nodes. A completed or cancelled group cannot stop its successor.
  function playHandCue(kind,render,onEnd){
    if(!canPlay('ambient')||hand?.kind===kind)return
    const pay=kind==='pay',now=clock()
    if(!pay&&!ready())return
    if(pay&&(firstSound?.name==='purchase'||pending.has('purchase')||voices.has('purchase')||now<purchaseUntil))return
    hand?.stop()
    let release
    const cue=hand={kind,stop,synthesize}
    function stop(){
      if(hand!==cue)return
      hand=null
      if(firstSound?.cue===cue)firstSound=null
      if(pay)discard('purchase')
      release?.()
      onEnd?.()
    }
    function synthesize(){
      if(hand!==cue)return false
      if(!ready()||!canPlay('ambient')||clock()-now>=firstMaxAge){stop();return false}
      try{
        release=render(ctx,stop)
        if(pay)purchaseUntil=clock()+clips.purchase.cooldown
        return true
      }catch{stop();return false}
    }
    const accepted=pay?requestCue('purchase',cue):synthesize()
    if(!accepted)stop()
    if(hand===cue)return stop
  }
  function prepareCar(){
    if(!driving||!ready())return
    if(driving.ignite){
      driving.ignite=false
      if(clock()-driving.at<clips['car-start'].maxAge)queue('car-start',driving.at)
    }
    if(driving.warm){
      driving.warm=false
      if(!cache.has('car-horn'))queue('car-horn',clock())
    }
  }
  function begin(vehicle,ignite){
    const event=driving={vehicle,at:clock(),ignite:ignite&&canPlay('engine'),warm:true}
    prepareCar()
    return ()=>{
      if(driving!==event)return
      driving=null
      discard('car-start')
      discard('car-horn')
    }
  }
  function horn(){
    if(voices.has('car-horn'))return true
    const loaded=cache.has('car-horn')
    return queue('car-horn',clock())&&loaded
  }
  function playField(name){
    if(typeof name!=='string'||!Object.hasOwn(clips,name)||!clips[name].cooldown)return false
    if(name==='purchase'&&hand?.kind==='pay')return false
    return requestCue(name)
  }
  function requestCue(name,cue){
    const now=clock()
    // Safari may resolve resume() after the click handler. Hold at most the
    // first action briefly, without fetching anything until the device runs.
    if(enabled&&ctx&&ctx.state==='suspended'&&!tab?.hidden&&now-unlockAt<450&&
      !firstSound&&canPlay(clips[name].bus)){
      firstSound={name,at:now,cue}
      return true
    }
    const ok=queue(name,now,cue)
    if(ok&&name==='car-pass')nextPass=now+36000+random()*48000
    return ok
  }
  function updateField({active,inCar,nearRoad,speed:mps,night}){
    if(!active||tab?.hidden){stopField();return}
    if(!enabled)attach()
    // After a tab switch the common context can resume without a second tap.
    // Rebuild the field mix only, never replay a pending hand or ignition cue.
    if(!ctx&&current){
      const running=current()
      if(running?.state==='running')adopt(running)
    }
    if(inCar&&!inside)hand?.stop()
    if(!ready()){deviceChanged();return}
    const now=clock()
    prepareCar()
    const change=road!==!!nearRoad||inside!==!!inCar||dark!==!!night
    if(!change&&now<nextTick)return
    nextTick=now+250
    road=!!nearRoad
    inside=!!inCar
    dark=!!night
    speed=Number.isFinite(mps)?Math.abs(mps):0
    if(firstSound){
      const {name,at,cue}=firstSound
      firstSound=null
      if(now-at>=firstMaxAge||!queue(name,at,cue))cue?.stop()
    }
    if(!road||inside)discard('car-pass',true)
    if(!road)discard('road',true)
    else if(!voices.has('road'))queue('road',now)
    else{
      const voice=voices.get('road'),level=roadLevel()
      if(!voice.fading&&Math.abs(level-voice.level)>.004){
        voice.level=level
        voice.gain.gain.setTargetAtTime(level,ctx.currentTime,.23)
      }
    }
    if(inside||dark||speed>=7){
      discard('birds',true)
      nextBird=0
    }else if(!nextBird)nextBird=now+4200+random()*8200
    else if(now>=nextBird){
      queue('birds',now)
      nextBird=now+42000+random()*57000
    }
    if(!road||inside)nextPass=0
    else if(!nextPass)nextPass=now+14700+random()*26000
    else if(now>=nextPass){
      queue('car-pass',now)
      nextPass=now+36000+random()*48000
    }
  }
  return {updateField,playField,stopField,playHandCue}
}

export const {updateField,playField,stopField,playHandCue}=createFieldPlayer({current:runningAudioCtx})
