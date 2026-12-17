import {cafeAccess, cafeTables, gardens, terraceAction, terraceMove} from '../terrace.js'

const free = {paid:false}
const access = pass => pass?.paid === true ? {paid:true} : free
export const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z)
const valid = p => Number.isFinite(p?.x) && Number.isFinite(p?.z)
const clear = (p,friends) => friends.every(f => distance(p,f.state) >= .8)

export function roofFriends(peers) {
  const seen = new Set()
  return (Array.isArray(peers) ? peers : []).filter(peer => {
    const s = peer?.state
    if (s?.scene !== 'roof' || !valid(s) || Math.abs(s.x)>22 || Math.abs(s.z)>16 ||
        peer.id == null || seen.has(peer.id)) return false
    seen.add(peer.id)
    return true
  })
}

// Zero movement skips collision checks. Take a tiny step onto the candidate
// on a throwaway point, using the same barriers and pass as frameTerraceWalk.
export function walkable(point,pass) {
  if (!valid(point) || Math.abs(point.x)>22 || Math.abs(point.z)>16) return false
  const probe = {x:point.x-.01,z:point.z}
  terraceMove(probe,.01,0,access(pass))
  return Math.abs(probe.x-point.x)<1e-7
}

export function beside(walk,friend,friends,pass) {
  const center = friend.state
  if (cafeAccess(center.x,center.z,access(pass))) return null
  const angle = Math.atan2(walk.z-center.z,walk.x-center.x)
  for (const radius of [1.2,1.65,2]) {
    for (let i=0;i<16;i++) {
      const offset = Math.ceil(i/2)*(i%2 ? 1 : -1)*Math.PI/8
      const x = center.x+radius*Math.cos(angle+offset)
      const z = center.z+radius*Math.sin(angle+offset)
      const point = {x,z}
      if (clear(point,friends) && walkable(point,pass)) return point
    }
  }
  return null
}

// Derive the actual chair coordinates and yaw from the interaction, not the
// mesh. Each chair has several places to approach it or safely stand up.
const chairs = []
function addChair(x,z,side,cafe) {
  const approaches = []
  let seat
  for (const dx of [0,-.65,.65,-1,1]) {
    const point = {x:x+dx,z:z+side*1.9}
    const pass = {paid:cafe}
    if (!walkable(point,pass)) continue
    const target = terraceAction(point,pass).seat
    if (!target || Math.abs(x-target.x)>.01 || (seat && distance(target,seat)>.01)) continue
    seat = target
    approaches.push(point)
  }
  if (seat) chairs.push({seat,approaches,cafe})
}
for (const [x,z,width,side=-1] of gardens) {
  for (const sign of [-1,1]) addChair(x+sign*width*.21,z,side,false)
}
for (const [x,z] of cafeTables) {
  for (const side of [-1,1]) addChair(x,z,side,true)
}

const matches = (a,b) => valid(a) && valid(b) && distance(a,b)<.01

export function vacantSeat(walk,friends,pass,preferred) {
  const ticket = access(pass)
  const current = terraceAction(walk,ticket).seat
  let best = null
  for (const chair of chairs) {
    if ((chair.cafe && !ticket.paid) || !clear(chair.seat,friends)) continue
    const ready = matches(chair.seat,current) && clear(walk,friends) && walkable(walk,ticket)
    const point = ready ? walk : chair.approaches.find(p => clear(p,friends))
    if (!point) continue
    const score = matches(chair.seat,preferred) ? -1 : distance(walk,point)
    if (!best || score < best.score) {
      best = {seat:chair.seat,cafe:chair.cafe,point:{x:point.x,z:point.z},score,ready}
    }
  }
  return best
}

// Only explicit actions can change the local walk. Recheck the actual E
// target at click time so a stale suggestion can never claim another chair.
export function sitDown(walk,friends,pass,expected) {
  const seat = terraceAction(walk,access(pass)).seat
  if (!matches(seat,expected) || !clear(seat,friends) ||
      !clear(walk,friends) || !walkable(walk,pass)) return false
  const {x,z,yaw,pitch} = walk
  Object.assign(walk,seat,{pitch:.07,seat:{x,z,yaw,pitch}})
  walk.keys.clear()
  return true
}

export function standUp(walk,friends,pass) {
  const back = walk.seat
  if (!back) return false
  const chair = chairs.find(c => matches(c.seat,walk))
  const point = [back,...(chair?.approaches ?? [])].find(p =>
    walkable(p,pass) && clear(p,friends) && matches(terraceAction(p,access(pass)).seat,walk))
  if (!point) return false
  Object.assign(walk,{x:point.x,z:point.z,yaw:back.yaw,pitch:back.pitch,seat:null})
  walk.keys.clear()
  return true
}

export function bearing(walk,point,metres=distance(walk,point)) {
  const angle = Math.atan2(point.x-walk.x,walk.z-point.z)-walk.yaw
  const index = Math.round(angle*4/Math.PI)
  return '↑↗→↘↓↙←↖'[(index%8+8)%8]+' '+metres.toFixed(1)+' 米'
}
