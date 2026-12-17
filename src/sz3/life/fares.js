import {TRANSIT,stepDistance} from './contracts.js'

export const closestStop=pos=>TRANSIT.reduce((a,b)=>stepDistance(a,pos)<stepDistance(b,pos)?a:b)
export function railFare(km) {
  if(km<=4)return 2
  if(km<=12)return 2+Math.ceil((km-4)/4)
  if(km<=24)return 4+Math.ceil((km-12)/6)
  return 6+Math.ceil((km-24)/8)
}
// 以直线距离和绕行系数估算游戏里程。无候时费、返空费和附加费。
export const taxiFare=(km,night=false)=>Math.round((10+Math.max(0,km-2)*2.7)*(night?1.3:1))
export function quote(s,from,target,kind='metro'){
  const taxi=kind==='taxi'
  const stop=TRANSIT.includes(target)?target:closestStop(target.pos)
  const origin=closestStop(from)
  const km=stepDistance(target,from)*.005*(taxi?1.26:1.15)
  const railKm=stepDistance(stop,origin.pos)*.005*1.15
  const normal=taxi?taxiFare(km,s.minute>=1380||s.minute<360):railFare(railKm)
  const discount=!taxi&&s.ridePass
  const arrival=TRANSIT.includes(target)
  return {kind,target,from:[...from],origin,stop,arrival,km,normal,
    fare:discount?0:normal,discount,
    available:taxi?stepDistance(target,from)>1.85:origin!==stop||arrival&&stepDistance(stop,from)>12,
    duration:Math.round(2400+Math.min(1900,km*560)),walk:taxi||arrival?0:stepDistance(target,stop.pos)}
}
