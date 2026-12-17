import {seated,separation} from './benchSpace.js'
import {seatNear} from './seats.js'

// Two clients can choose the same free place between position packets.
// Resolve only that initial overlap. No standing position, route, save,
// animation command or user identifier is accepted from the other player.
export function createSeatArrival(){
  let anchor=null,fromX,fromZ,to=null,missed=0,start=0,done=false
  return function arrive(g,pos,id,others,blocked){
    if(anchor!==g.seat){
      anchor=g.seat
      to=null
      missed=0
      done=false
    }
    if(!anchor||done||g.id!=='sit'||g.photo)return
    if(!to){
      // A late join cannot shift someone who is already settled. The lower
      // room number stays put if both sit on precisely the same frame.
      if(g.time>1.3||!id){done=true;return}
      if(!others.length){missed=0;return}
      if(g.time<.12)return
      const clash=others.some(p=>p.id<id&&seated(p)&&Math.abs(p.state.y-anchor.floor)<.067&&
        Math.hypot(p.state.x-anchor.x,p.state.z-anchor.z)<separation-.008)
      if(!clash){missed=0;return}
      const [x,z]=pos
      const free=seatNear(x,z,blocked,others)
      if(!free||free.name!==anchor.name||free.kind!==anchor.kind||
          Math.hypot(free.x-anchor.x,free.z-anchor.z)>.25){
        if(!missed)missed=g.time
        if(g.time-missed>.24){done=true;return 'full'}
        return
      }
      to=free
      fromX=anchor.x
      fromZ=anchor.z
      start=g.time
    }
    const t=Math.max(0,Math.min(1,(g.time-start)/.24))
    const k=t*t*(3-2*t)
    anchor.x=fromX+(to.x-fromX)*k
    anchor.z=fromZ+(to.z-fromZ)*k
    if(t===1)done=true
  }
}
