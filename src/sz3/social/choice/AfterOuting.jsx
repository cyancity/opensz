import {useSyncExternalStore} from 'react'
import {drive} from '../../../drive/store.js'
import {snapshot} from '../../stories/bridge.js'
import {getState} from '../../store.js'
import {circle} from '../runtime.js'
import {nextMoment} from './nextMoment.js'

function read(scene){
  const m=circle.read()
  if(!m.outing?.count)return null
  return nextMoment({m,state:getState(),isCurrent:circle.choice.isCurrent,scene,
    peerScene:circle.relative(m.partner).scene,foreground:!document.hidden,
    busy:drive.mode==='drive',active:snapshot()})
}
const none=()=>null
const street=()=>read('street')
const roof=()=>read('roof')

// Stable objects let the phone skip peer frame updates. Use the cover's
// existing handler so reading this suggestion can never start a story.
export function useOutingStory(){
  return useSyncExternalStore(circle.subscribe,street,none)
}

export function AfterOuting({onRoof}){
  const hint=useSyncExternalStore(circle.subscribe,onRoof?roof:street,none)
  return hint?<p className="cc-after" data-after={hint.id}>
    {hint.line}
    {hint.name&&<small>手机 → 城市漫游 → 《{hint.name}》</small>}
  </p>:null
}
