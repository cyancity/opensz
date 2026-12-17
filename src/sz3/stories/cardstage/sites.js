import {walkable} from '../../../maps/streetGrid.js'
import {pedestrianGround} from '../../avenue/walkSafety.js'
import {solidAt,sweepAt} from '../../collision/world.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {directionTo} from '../../hud/markers.js'
import {gestureNames,poseNames} from '../../social/pose.js'

function place(name,x,z,floor,tip){
  return Object.freeze({name,target:Object.freeze([x,z]),prop:Object.freeze([x,z+.82]),floor,tip})
}
export const desk=place('会展中心 · 北门',0,-34,.0674,'展会兼职点旁的旧展务箱。领取纸板不需要接单。')
export const stage=place('北广场 · 台阶前',-.38,-27,.0662,'留在北门台阶前的平地，不必上楼。')
export const lamp=place('东侧试灯位',6.5,-27,.0662,'面对北门，沿台阶前的空地向东。')
export const returnDesk=place('会务服务台',11,-35,.0674,'沿北广场向东北走，不用过马路。试灯位也有备用拉帘。')
export const sites=Object.freeze({
  collect:desk,fold:stage,inspect:stage,closed:stage,paper:stage,
  light:lamp,player:lamp,finish:returnDesk,
})
export function onApron(x,z){
  return Number.isFinite(x)&&Number.isFinite(z)&&walkable(x,z)&&!!pedestrianGround(x,z)&&!solidAt(x,z,.071)
}
export const touchingStand=(site,x,z)=>Math.abs(site.prop[0]-x)<.296&&Math.abs(site.prop[1]-z)<.181
function beside(site,x,z){
  if(!site||Math.hypot(site.target[0]-x,site.target[1]-z)>.88||touchingStand(site,x,z))return false
  if(!onApron(x,z)||Math.abs(streetFloorAt(x,z)-site.floor)>.0005)return false
  return sweepAt(x,z,...site.prop,.02,.24,.2)>=1
}
export function atSite(id,[x,z],blocked=''){
  return !blocked&&!!(beside(sites[id],x,z)||id==='finish'&&beside(lamp,x,z))
}
export function routeHint(id,pos,heading,blocked=''){
  const s=sites[id]
  if(!s)return null
  const [x,z]=pos
  const ready=!blocked&&beside(s,x,z)
  const fallback=id==='finish'&&!blocked&&beside(lamp,x,z)
  const metres=Math.round(Math.hypot(x-s.target[0],z-s.target[1])*5)
  const {glyph,label}=directionTo(pos,s.target,heading)
  const distance=metres<1000?metres+' 米':(metres/1000).toFixed(1)+' 公里'
  const text=blocked||(ready?'已到场':metres<5?'移到箱前空地':label+' · '+distance)
  return {name:s.name,label:text,glyph:ready?'◎':glyph,ready:ready||fallback,fallback}
}

// A gesture provides a local interpretation, never a co-author, an edit
// or a message from another person. No room IDs are retained or returned.
export function companion(getPeers,[x,z]){
  if(typeof getPeers!=='function')return null
  try{
    const list=getPeers()
    if(!Array.isArray(list))return null
    let best=2.4,result=null
    for(const entry of list.slice(0,8)){
      const p=entry?.state
      if(p?.scene!=='street'||entry.online===false||p.car)continue
      if(![p.x,p.y,p.z].every(Number.isFinite)||Math.abs(p.y-streetFloorAt(x,z))>.09)continue
      const d=Math.hypot(p.x-x,p.z-z)
      if(d>best||!onApron(p.x,p.z)||['drive','jump','slide','stun'].includes(poseNames[p.pose]??p.pose))continue
      if(sweepAt(x,z,p.x,p.z,.016,.285,.285)<1)continue
      const g=gestureNames[p.gesture]??p.gesture
      result=g==='clap'?'clap':g==='wave'?'wave':'near'
      best=d
    }
    return result
  }catch{return null}
}
