import {useEffect,useState} from 'react'
import {isRestricted,reasonText} from './law.js'
import {wantsTouch} from '../touch/input.js'

export {isRestricted}

// 面板打开时游戏帧可能暂停。只刷新显示，过期时不重放任何操作。
export function useLimit(state){
  const [,refresh]=useState(0)
  const now=Date.now()
  const until=isRestricted(state,now)?state.law.lockedUntil:0
  useEffect(()=>{
    if(!until)return
    let timer
    function wake(){
      clearTimeout(timer)
      const left=until-Date.now()
      refresh(n=>n+1)
      if(left>0)timer=setTimeout(wake,left%1000||1000)
    }
    wake()
    document.addEventListener('visibilitychange',wake)
    return ()=>{
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',wake)
    }
  },[until])
  if(!until)return null
  const seconds=Math.ceil((until-now)/1000)
  const time=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
  return {reason:reasonText(state.law.reason),time}
}

// 旧面板可能仍传入限制步行或下车的说明，统一以停驾状态为准。
export function InlineLimit({limit}){
  if(!limit)return null
  return <small>{limit.reason} · 暂停驾驶　<span role="timer">{limit.time}</span></small>
}

export function boardingHint(){
  return wantsTouch()?'点「上车」':'按 F 上车'
}
