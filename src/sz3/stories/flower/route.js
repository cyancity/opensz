import {walkable} from '../../../maps/streetGrid.js'
import {LOC_MAP,nearestLocation} from '../../locations.js'
import {solidAt,sweepAt} from '../../collision/world.js'
import {mallGround,plazaGates} from '../../geo/wongteeLayout.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {directionTo} from '../../hud/markers.js'
import {nearbyGesture} from '../soundwalk/sites.js'

const counter=LOC_MAP.shop_wongtee
const windowSite={name:'皇庭南门花店',target:counter.pos,tip:'在南门外找「花间」的斜橱窗，正对花束站好。'}
export const stops=Object.freeze({
  paper:windowSite,grip:windowSite,
  turn:{name:'南门弧形门楣',target:[-1.25,-48.50],reach:.86,tip:'沿橱窗向东走约 12 米，到南门的弧线下试拿。'},
  offer:{name:'皇庭南门前庭',target:plazaGates[0].map(v=>v/5),reach:.86,tip:'从门楣往南走约 13 米。到前庭就好，不必过马路。'},
})

export function reached(stage,[x,z],blocked=false){
  const point=stops[stage]
  if(!point||blocked||![x,z].every(Number.isFinite))return false
  const dist=Math.hypot(x-point.target[0],z-point.target[1])
  if(dist>(point.reach??counter.counter.reach)||!walkable(x,z)||solidAt(x,z,.071))return false
  if(Math.abs(streetFloorAt(x,z)-mallGround/5)>.0001)return false
  if(point===windowSite)return nearestLocation(x,z,3.5**2)===counter.id
  return sweepAt(x,z,...point.target,.071)===1
}

export function guide(stage,pos,yaw,blocked=''){
  const spot=stops[stage]
  if(!spot)return null
  const {target,name,tip}=spot
  const m=Math.round(5*Math.hypot(target[0]-pos[0],target[1]-pos[1]))
  const arrow=directionTo(pos,target,yaw)
  const distance=m<1000?m+' 米':(m/1000).toFixed(1)+' 公里'
  const ready=reached(stage,pos,blocked)
  const near=m<4&&spot===windowSite?'对准花店正面':arrow.label+' · '+distance
  return {name,tip,ready,glyph:ready?'◎':arrow.glyph,label:blocked||(ready?'已到达':near)}
}

// A nearby gesture can inspire a local preview, never an acceptance or a
// record about that peer. No other participant is needed to finish either path.
export function suggestion(getPeers,pos){
  const cue=nearbyGesture(getPeers,pos)
  if(!cue)return ''
  if(cue==='wave')return 'left'
  if(cue==='like')return 'right'
  return 'near'
}
