import {validShot} from '../../../sz3/postcard/session.js'

// A single invitation owns the actor's short lease. A shutter receipt is
// single-use and never leaves this page. Approval is possible only after
// the same exposure has reached the phone's decoded preview.
export function createPortraitSession({id,card,place,memory,live,inspect,release,now=()=>performance.now()}){
  const start=now(),listeners=new Set()
  let lastTick=start
  let state={stage:'framing',line:'等我转过来，马上就好。',ready:false}
  let ended=false,exposure=null,photo='',decoded=null
  const read=()=>state
  function subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
  function publish(stage,line='',ready=false){
    if(state.stage===stage&&state.line===line&&state.ready===ready)return
    state={stage,line,ready}
    for(const fn of listeners)fn()
  }
  function clear(){
    photo=''
    decoded=null
    exposure=null
  }
  function cancel(){
    if(ended)return
    ended=true
    clear()
    release()
    publish('ended')
    listeners.clear()
  }
  function active(){
    if(ended)return false
    // A live viewfinder or preview keeps the invitation open. Only expire
    // a suspended session whose periodic checks stopped running.
    const elapsed=now()-lastTick
    if(elapsed<0||elapsed>90000||!live()){cancel();return false}
    return true
  }
  function backToLens(){
    if(!active())return
    clear()
    publish('framing','看这里，再来一张。')
  }
  function tick(){
    if(!active())return
    lastTick=now()
    if(state.stage!=='framing')return
    const warning=inspect()
    const welcome=now()-start<2450?'来，我也挥挥手！':'两人已入镜 · 可以选个动作'
    publish('framing',warning||welcome,!warning)
  }
  function shutter(){
    if(!active()||state.stage!=='framing')return null
    clear()
    const warning=inspect()
    const ticket=Object.freeze({})
    // All photo evidence stays private to this invitation. The opaque
    // ticket cannot be replayed for a second image or another companion.
    exposure={ticket,at:now(),warning}
    return ticket
  }
  function finish(ticket,image){
    if(!active()||!exposure||!ticket||exposure.ticket!==ticket)return false
    const {at,warning}=exposure
    exposure=null
    const elapsed=now()-at
    if(warning||elapsed<0||elapsed>10000||!validShot(image)){
      publish('missed',warning||'没有收到有效照片，可重拍。')
      return false
    }
    photo=image
    publish('decoding','正在确认照片…')
    return true
  }
  function verify(image,element){
    if(!active()||state.stage!=='decoding'||!photo||photo!==image)return false
    if(!element?.complete||!element.isConnected||element.getAttribute('src')!==image||
      !(element.naturalWidth>0&&element.naturalHeight>0)){
      clear()
      publish('missed','照片未能显示，请重拍。')
      return false
    }
    decoded=element
    publish('preview')
    return true
  }
  function samePhoto(image){
    return photo===image&&!!decoded?.isConnected&&decoded.getAttribute('src')===image&&
      decoded.complete&&decoded.naturalWidth>0&&decoded.naturalHeight>0
  }
  function skip(){
    if(state.stage!=='preview'||!active())return
    clear()
    publish('skipped','这次只看照片，没有改动地点记忆。')
  }
  async function save(image){
    if(!active()||state.stage!=='preview'||!samePhoto(image))return false
    publish('saving','正在本机记录…')
    const stillHere=()=>active()&&state.stage==='saving'&&samePhoto(image)
    let result=null
    try{result=await memory.remember(id,card,place.id,stillHere)}catch{/* failed lock */}
    if(!stillHere())return false
    if(!result){publish('preview','没有记下，请重新确认。');return false}
    clear()
    publish('saved',result.temporary?'仅本页暂记，刷新后会失效。':'地点已记在本机，重逢时可以再聊起它。')
    return true
  }
  return {read,subscribe,place,tick,backToLens,shutter,finish,verify,skip,save,cancel}
}
