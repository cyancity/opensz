import {walkable} from '../../maps/streetGrid.js'
import {drive} from '../../drive/store.js'
import {pedestrianGround} from '../avenue/walkSafety.js'
import {WALK_Y} from '../avenue/axis.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {SPAWN_POINT,Y} from '../streetData.js'
import {getState,sz,toast} from '../store.js'
import {walkerStyle} from './crowd.js'
import {outfitById} from './lookbook.js'
import {dressResident} from './ambience/signature.js'

const uniforms=new Map([
  ['会务统筹','summit'],['软件工程师','developer'],['花艺师','gallery'],['摄影师','pier'],
  ['车站志愿者','metro'],['咖啡师','north'],['书店编辑','editor'],['骑手','cycle'],
])
const regularLooks=[...uniforms.values()]
export function arrivalStyle({id,look,role}){
  // The card carries the outfit, but not the ambient walker's random dye or build.
  let seed=Number(id)
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const selected=outfitById(look)?.id??uniforms.get(role)??regularLooks[Number(id)]
  return dressResident(walkerStyle(Number(id),random,selected),id,look)
}

// pedestrianGround excludes junctions, lane margins and medians. Also require
// a rendered footway or plaza, and the live solid, parked and moving car tests.
export function arrivalFloor(state,x,z){
  if(!walkable(x,z)||!pedestrianGround(x,z))return 0
  const y=streetFloorAt(x,z)
  if(y!==WALK_Y&&(y<Y.sidewalk||y>Y.paving))return 0
  if(!state.free(x,z,0))return 0
  return y
}

export const arrivalScene={
  origin:SPAWN_POINT,
  position:()=>sz.pos,
  ground:arrivalFloor,
  style:arrivalStyle,
  notify:toast,
  now:()=>Date.now(),
  yaw:()=>sz.viewYaw==null?sz.yaw:sz.viewYaw+Math.PI,
  paused:()=>globalThis.document?.hidden||getState().panel||getState().portrait||drive.photoActive,
  unavailable:()=>drive.mode!=='walk'||getState().ride||getState().hp<=0,
}
