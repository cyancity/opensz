import {bindPassenger} from '../motoring/cabin/sharing.js'
import {radio} from '../../audio/radio/index.js'
import {songs} from '../../audio/radio/songs.js'
import {convoy} from './pair/convoy.js'
import {ride} from './pair/street.js'
import {createCircle} from './circle.js'
import {walking} from './worldFrame.js'
import {streetPulse} from './streetPulse.js'
import {inRoomUrl} from './link.js'
export const circle=createCircle({ride:{...ride,convoy},music:{radio,songs},url:inRoomUrl(location,import.meta.env?.VITE_OPENSZ_ROOM==='1')})
const detach=bindPassenger(()=>{
  const {pair}=circle.read()
  return pair?.role==='driver'&&pair.phase==='riding'
})
if(import.meta.hot)import.meta.hot.dispose(detach)
export function publishStreet(now,backup){
  streetPulse.sample(circle,walking,now,document.hidden,backup)
}
export function refreshSession(roof){
  circle.expire()
  if(!roof)publishStreet(performance.now(),true)
}
export const live=()=>circle.read().stage==='live'
export let roofGesture=null
export function gestureOnRoof(id){roofGesture=id}
