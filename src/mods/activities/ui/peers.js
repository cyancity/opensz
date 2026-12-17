import {poseNames,gestureNames} from '../../../sz3/social/pose.js'
import {clearPath} from './route.js'

// Only the currently offered peer occupies the local slot. Never export the
// room identifier to the activity, save it, or read names or chat content.
export function peerSlot() {
  let current=null, generation=0
  return function scan(getPeers,{pos,yaw,stepFloor},free) {
    let rows
    try { rows=getPeers?.() } catch { rows=[] }
    let chosen=null, person=null, present=false
    const [x,z]=pos
    if (Array.isArray(rows)) for (const row of rows.slice(0,64)) {
      const p=row?.state, id=row?.id
      if (p?.scene!=='street' || row.online===false || ![p.x,p.z].every(Number.isFinite) ||
          !(typeof id==='string' && id.length || Number.isSafeInteger(id))) continue
      present=true
      const pose=poseNames[p.pose] ?? p.pose, gesture=gestureNames[p.gesture] ?? p.gesture
      if (p.car || !['idle','walk','run'].includes(pose) || ['sit','crouch'].includes(gesture) ||
          !Number.isFinite(yaw) ||
          (p.y!=null && (!Number.isFinite(p.y) || Math.abs(p.y-stepFloor)>.06))) continue
      const dx=p.x-x, dz=p.z-z, d=Math.hypot(dx,dz)
      const distance=d*5
      if (distance<.8 || distance>2 || (person && distance>=person.distance)) continue
      const front=Math.min(1,(dx*Math.sin(yaw)+dz*Math.cos(yaw))/d)
      if (front<.5 || !clearPath(pos,p,stepFloor,free)) continue
      chosen=id
      person={id:'0',distance,front,clear:true,upright:true,together:true}
    }
    if (current!==chosen) {
      generation++
      current=chosen
    }
    return {present,person:person && {...person,generation}}
  }
}
