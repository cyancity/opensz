import {subscribeAudioSettings} from '../mixer.js'
import {radio} from './index.js'

// Hold one focus token for a playing score, including the intentional rests
// between notes. A silent animation, a failed decode or just reading the
// cover has no token. Re-evaluate only on mixer changes or source endings.
export function previewFocus(audible,focus=radio.focus){
  let release,unsubscribe
  function refresh(){
    if(!unsubscribe)return
    if(audible())release??=focus('preview')
    else{release?.();release=null}
  }
  function start(){
    unsubscribe??=subscribeAudioSettings(refresh)
    refresh()
  }
  function stop(){
    unsubscribe?.()
    unsubscribe=null
    release?.()
    release=null
  }
  return {start,refresh,stop}
}
