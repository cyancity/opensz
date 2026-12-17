import {useEffect,useState} from 'react'
import {gameLink} from '../../sz3/life/profiles.js'
import {onSceneLink} from '../../sz3/social/sceneRoute.js'
import {openTogether,useTogether} from '../../sz3/social/Bridge.jsx'
import {ContinueLabel,useRoofHint} from '../../sz3/social/InviteTime.jsx'
import {pocket} from '../../sz3/hand/state.js'
import {roofDrinks} from './gestures.js'
import {roofFriends,sitDown,standUp} from './places.js'
import Reunion from './Reunion.jsx'

export {FriendsScene} from '../../sz3/social/Bridge.jsx'
export {MementoButton,MementoFrame} from '../memento/Memento.jsx'
export function ReturnLink({avenue=false}){
  return <a className={avenue?undefined:'rg-exit'} href={gameLink('sz',avenue?{stop:'avenue'}:{})} onClick={onSceneLink}>
    {avenue?'前往深南大道 ↗':<>返回福田 <span>↗</span></>}
  </a>
}

let meeting=null
const cups=roofDrinks(pocket)
const livePeers=()=>meeting?.circle.frames('roof')??[]
const blockedSeat={current:null}
export function claimSeat(p,interaction,pass,notice){
  if(!meeting||!['sit','stand'].includes(interaction.type))return false
  const friends=roofFriends(livePeers())
  if(!friends.length)return false
  if(interaction.type==='sit'){
    if(!sitDown(p,friends,pass,interaction.seat)&&!blockedSeat.current?.(p))notice('这里有点挤，换个空座吧')
  }else if(!standUp(p,friends,pass))notice('稍等一下，身边还没有空位')
  return true
}
export function RoofParty({controls,pass,panel}){
  const connected=useTogether()
  const [peers,update]=useState([])
  useEffect(()=>{
    let timer,disposed=false
    if(connected)import('../../sz3/social/runtime.js').then(m=>{
      if(disposed)return
      meeting=m
      const sample=()=>update(m.circle.frames('roof'))
      sample()
      timer=setInterval(sample,250)
    })
    return ()=>{disposed=true;clearInterval(timer);meeting=null}
  },[connected])
  if(!connected||panel||!meeting)return null
  return <Reunion controls={controls} peers={peers} cups={cups} member={meeting.circle.read().id}
    livePeers={livePeers} blockedSeat={blockedSeat} pass={pass} onGesture={meeting.gestureOnRoof}/>
}
export function InviteFriends({controls}){
  const hint=useRoofHint()
  if(useTogether())return null
  return <button className="rg-local rg-glass rg-invite" data-inbound={hint?.kind}
    aria-label={hint?'继续加入同行':'约朋友'} onClick={()=>{
    controls.current.walk.keys.clear()
    openTogether()
  }}>{hint?<ContinueLabel hint={hint}/>:'约朋友'}</button>
}
