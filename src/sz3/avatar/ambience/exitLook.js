import {onVerifiedWalk} from '../../../maps/verifiedFootways.js'
import {expoGate} from '../../geo/expoMetro.js'

// exitPanels places the two faces either side of this centre. Local +X
// runs south along the pavement, +Z points out of the entrance.
const c=Math.cos(expoGate.yaw),s=Math.sin(expoGate.yaw)
const boardX=expoGate.x+expoGate.boardSide*.95*c+.5*s
const boardZ=expoGate.z-expoGate.boardSide*.95*s+.5*c

export function exitApproach(x,z){
  if(Math.abs(x-expoGate.x)>1.2||!onVerifiedWalk(x,z))return null
  const u=(x-expoGate.x)*c-(z-expoGate.z)*s
  return u>=-1.4&&u<=5 ? u : null
}

// There is no stopping pocket outside the verified 1.7 m strip. Start
// clear of the first bike (3.93 minus .57), and finish south of the kiosk
// even at the fastest ordinary walking speed (.369 u/s).
export function exitLook(n,u=exitApproach(n.x,n.z)){
  if(u==null||u<.90||u>3.18||Math.cos(n.course)*s-Math.sin(n.course)*c<.98)return null
  return Math.atan2(boardX-n.x,boardZ-n.z)
}

// Each steering loop reuses one neighbour array. Keep the single reader
// local to that simulation, without retaining a walker after a respawn.
const readers=new WeakMap()
export function readExit(n,u,now,others){
  const r=n.routine
  const face=exitLook(n,u)
  if(face==null)return false
  if(!r.mode){
    if(r.sawExit||u<2.22||others.length)return false
    const reader=readers.get(others)
    if(reader?.readingExit&&reader.stop>now)return false
    readers.set(others,r)
    r.readingExit=r.sawExit=true
    r.mode=1
    r.start=now
    r.stop=now+3.4
  }
  r.face=face
  return true
}
