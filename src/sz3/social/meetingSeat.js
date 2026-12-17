import {seatNear} from '../avatar/seats.js'

// 1.085 m in front of the hips, still inside the seating interaction reach.
const landing=.217
const sameHip=(seat,x,z)=>Math.hypot(seat.x-x,seat.z-z)<.012

// The public pose has no seat ID. Match the hips to a real slat or end
// plinth, not merely to a point within the player's sit interaction radius.
export function seatedAt(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))return null
  const seat=seatNear(x,z)
  return seat&&sameHip(seat,x,z) ? seat : null
}

// Use the physical board direction, never a supplied yaw or a search through
// the shelter. From this landing the same seat must still be reachable.
export function seatFront(point,blocked){
  const seat=point&&seatedAt(...point)
  if(!seat)return null
  const x=seat.x+landing*Math.sin(seat.yaw),z=seat.z+landing*Math.cos(seat.yaw)
  const check=seatNear(x,z,blocked)
  if(!check||check.kind!==seat.kind||check.name!==seat.name||
      !sameHip(check,seat.x,seat.z))return null
  return [x,z]
}
