import {streetTerrain,walkable} from '../../maps/streetGrid.js'
import {drive} from '../../drive/store.js'
import {parkedAt} from '../contact.js'
import {solidAt,sweepAt} from '../collision/world.js'
import {blockedByTraffic} from '../avenue/mobileCollision.js'
import {walkerRules} from '../avenue/walkSafety.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {touchesBike} from '../cycling/session.js'
import {personRadius} from './crowdMotion.js'

// Same parked footprint as parkedAt at foot height, and the existing
// driving buffer. Retain the two outward axes for an already trapped walker.
function inside(v,x,z,driving,out){
  const dx=x-v.x*.2,dz=z-v.z*.2
  if(Math.abs(dx)>.8||Math.abs(dz)>.8)return false
  const sn=Math.sin(v.yaw),cs=Math.cos(v.yaw),bike=v.kind==='moto'
  const w=driving?(bike?.16:.27):(bike?.09:.203)+personRadius
  const l=driving?(bike?.3:.55):(bike?.23:.485)+personRadius
  const u=dx*cs-dz*sn,t=dx*sn+dz*cs
  const across=w-Math.abs(u),along=l-Math.abs(t)
  if(!(across>0&&along>0))return false
  if(out){
    const a=u<0?-1:1,b=t<0?-1:1
    out.vehicle=v
    out.nx=across<along?a*cs:b*sn
    out.nz=across<along?-a*sn:b*cs
    out.tx=across<along?b*sn:a*cs
    out.tz=across<along?b*cs:-a*sn
  }
  return true
}
function occupied(x,z,out,except){
  const current=drive.vehicle
  if(inVehicle()&&current!==except&&inside(current,x,z,true,out))return true
  for(const v of drive.vehicles){
    if(v!==current&&v!==except&&inside(v,x,z,false,out))return true
  }
  return false
}
function blocked(x,z){
  return solidAt(x,z,personRadius)||touchesBike(x,z,personRadius)||parkedAt(x,z,personRadius)||
    (inVehicle()&&inside(drive.vehicle,x,z,true))
}
export const safety=walkerRules(walkable,blocked,streetFloorAt)
// A car can arrive after spawn. Only allow incremental separation from
// that particular car. Keep the normal pavement, step and fixture checks.
const pavement=walkerRules(walkable,(x,z)=>solidAt(x,z,personRadius),streetFloorAt)
safety.overlap=occupied
safety.stepOut=(p,path,n,contact)=>{
  if(!pavement.place(p,path))return false
  const dx=p.x-n.x,dz=p.z-n.z
  const outward=dx*contact.nx+dz*contact.nz
  if(outward<0||(!outward&&dx*contact.tx+dz*contact.tz<=0))return false
  return !occupied(p.x,p.z,null,contact.vehicle)&&
    !occupied(n.x+dx*.5,n.z+dz*.5,null,contact.vehicle)
}
export function freeStep(x,z,h){
  const r=.071
  return streetTerrain(x,z)&&!solidAt(x,z,r,h)&&!touchesBike(x,z,r,h)&&!parkedAt(x,z,r,h)&&!blockedByTraffic(x,z,r,h)
}
export function inVehicle(){return drive.mode==='drive'&&!!drive.vehicle}
export function canTalk(x,z,n){
  return sweepAt(x,z,n.x,n.z,.014,.284,.27)>=1
}
