// Audio can take seconds to become seekable on a cold connection. Seeking
// immediately after changing src may be ignored, or seek into the old song.
// Keep only the current request and always discard it on a switch.
export function createPlayhead(now){
  let pending=null
  function set(element,ms){
    if(Number.isFinite(element.duration)&&ms>=element.duration*1000-500)return false
    if(Math.abs((element.currentTime||0)*1000-ms)<160)return true
    try{element.currentTime=ms/1000;return true}catch{return false}
  }
  function cue(element,ms,moving=false){
    if(!element||!Number.isSafeInteger(ms)||ms<0||ms>600000)return false
    if(Number.isFinite(element.duration)&&ms>=element.duration*1000-500)return false
    pending=null
    if(element.readyState<3){
      pending={ms,moving,since:now()}
      // The first playing event will correct for buffering time.
      if(element.readyState<1)return true
    }
    return set(element,ms)
  }
  function apply(element,final){
    if(!pending)return true
    const {ms,moving,since}=pending
    if(final)pending=null
    const target=ms+(moving?Math.max(0,Math.min(12000,now()-since)):0)
    return set(element,target)
  }
  return {cue,apply,clear(){pending=null}}
}
