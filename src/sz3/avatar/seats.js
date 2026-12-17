import {openings} from './benchSpace.js'
import {SHELTERS,roadZ,slopeAt,WALK_Y} from '../avenue/axis.js'
import {endSeat,seating,urban} from '../avenue/boulevardDetails.js'

// Use the same local origin, road slope, slats and back panel as addShelter.
// Feet point towards the kerb. Never reach through the rear glass panel.
export const benches=[]
export const endSeats=[]
for(const d of [-1,1])for(const [sx,name] of SHELTERS){
  const x=sx+d*2,z=roadZ(x,d)+d*3.08
  const a=-Math.atan(slopeAt(x,d)),sn=Math.sin(a),cs=Math.cos(a)
  const board=(kind,u,{offset,width,depth})=>({
    name,kind,width,depth,x:x+u*cs+offset*d*sn,z:z-u*sn+offset*d*cs,
    yaw:d>0?a+Math.PI:a,floor:WALK_Y,height:seating.height,
  })
  for(const u of seating.positions)benches.push(board('bench',u,seating))
  if(urban(x))for(const side of [-1,1])endSeats.push(board('end',side*endSeat.u,endSeat))
}
const seats=benches.concat(endSeats)
const radius=.071,margin=.074,reach=.29

// Check the whole transition above the top. The back glass, bridge footings
// and posts remain solid. At the kerb-side landing the feet need open floor.
function clear(x,z,sx,sz,seat,sn,cs,distance,blocked){
  if(!blocked)return true
  if(blocked(sx+sn*.118,sz+cs*.118,.057))return false
  const steps=Math.max(1,Math.ceil(Math.sqrt(distance)/.05))
  for(let i=0;i<=steps;i++){
    const t=i/steps
    if(blocked(x+(sx-x)*t,z+(sz-z)*t,radius,seat.height))return false
  }
  return true
}
export function seatNear(x,z,blocked,peers){
  let result=null,nearest=Infinity,priority=0
  for(const seat of seats){
    const dx=x-seat.x,dz=z-seat.z
    if(Math.abs(dx)>.65||Math.abs(dz)>.65)continue
    const sn=Math.sin(seat.yaw),cs=Math.cos(seat.yaw)
    const front=dx*sn+dz*cs,along=dx*cs-dz*sn
    const half=seat.width*.5,edge=seat.depth*.5
    if(front< -edge)continue
    const gap=Math.max(0,Math.abs(along)-half)**2+Math.max(0,Math.abs(front)-edge)**2
    // A jump may land on the top or on its rounded contact fringe. Where
    // the boards touch, prefer the surface directly below the player's feet.
    const rank=gap===0?3:gap<=radius*radius?2:front>=edge?1:0
    if(!rank||rank<priority)continue
    // Deep end plinths are solid. Keep the pelvis one half slat-bank back
    // from their front edge so the knees and shins clear the vertical face.
    const forward=edge-seating.depth*.5
    for(const u of openings(peers,seat,forward,along,half-margin,sn,cs)){
      const sx=seat.x+u*cs+forward*sn,sz=seat.z-u*sn+forward*cs
      const distance=(sx-x)**2+(sz-z)**2
      if(((rank===1||Math.abs(u-along)>margin+radius)&&distance>reach*reach)||(rank===priority&&distance>=nearest))continue
      if(!clear(x,z,sx,sz,seat,sn,cs,distance,blocked))continue
      priority=rank
      nearest=distance
      result={...seat,x:sx,z:sz}
      break
    }
  }
  return result
}
