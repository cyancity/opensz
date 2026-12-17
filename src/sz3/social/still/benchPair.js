import {seated,separation} from '../../avatar/benchSpace.js'
import {benches} from '../../avatar/seats.js'

// The wire pose has no seat identifier. Verify both hips against one real
// slat, excluding the end plinth, the adjacent bench and another floor.
export function benchPair(pose,peers) {
  const seat=pose?.seat
  if(!peers?.length||pose?.id!=='sit'||seat?.kind!=='bench'||pose.photo||
      !(pose.weight>=.995&&pose.time>=.45)||!Number.isFinite(seat.x+seat.z+seat.yaw+seat.floor))return null
  const sn=Math.sin(seat.yaw),cs=Math.cos(seat.yaw)
  const board=benches.find(b=>{
    const dx=seat.x-b.x,dz=seat.z-b.z
    return Math.abs(b.yaw-seat.yaw)<.001&&Math.abs(b.floor-seat.floor)<.002&&
      Math.abs(dx*sn+dz*cs)<.004&&Math.abs(dx*cs-dz*sn)<b.width/2
  })
  if(!board)return null
  let nearest=null,distance=Infinity
  for(const p of peers){
    if(!seated(p))continue
    const {x,y,z}=p.state
    const dx=x-board.x,dz=z-board.z
    const side=Math.abs(dx*cs-dz*sn),along=Math.abs((x-seat.x)*cs-(z-seat.z)*sn)
    if(Math.abs(dx*sn+dz*cs)>.012||Math.abs(y-board.floor)>.04||side>board.width/2-.06||
       along<separation-.008||along>=distance)continue
    distance=along
    // Do not retain a participant, name, or network pose.
    nearest={seat,x:(x+seat.x)/2,z:(z+seat.z)/2,span:along,sn,cs}
  }
  return nearest
}

// Choose the side with the clearest sightline before the camera moves.
// A person crossing farther out on the pavement will be behind the lens.
// Keep the angle stable for the whole shot, not chasing every passing head.
export function clearAngle(pair,visit){
  let straight=0,left=0,right=0
  const {x,z,sn,cs,seat,span}=pair
  visit(x-1,z-1,x+1,z+1,(px,pz,py)=>{
    const dx=px-x,dz=pz-z,front=dx*sn+dz*cs,side=dx*cs-dz*sn
    if(front<.07||front>.84||Math.abs(py-seat.floor)>.12)return
    const radius=.105+span*.5*Math.max(0,1-front/.6)
    const miss=shift=>Math.max(0,radius-Math.abs(side-shift))
    straight+=miss(0)
    left+=miss(-.48*front)
    right+=miss(.48*front)
  })
  return Math.min(left,right)+.012<straight ? left<right?-.45:.45 : 0
}

// These untransformed dimensions already exclude the phone safe area. A
// parked vehicle can occupy the first slot, moving the other two one step up.
// Keep the original row on very short screens rather than covering the HUD.
export function roomToStack(top,size,vehicle){
  return size>=44&&top-(size+12)*(vehicle?2:1)>=140
}

// The prompt is local to a street visit. It may wait for another tip but
// will never reappear after dismissal, timeout, or a completed interaction.
export function benchPrompt(){
  let since=0,shown=false,done=false
  return {
    update(now,ready){
      if(done)return false
      if(!ready){if(shown)done=true;return false}
      if(!shown){since=now;shown=true}
      if(now-since>=5800)done=true
      return !done
    },
    dismiss(){done=true},
  }
}
