// Metres are five times street coordinates. A place is a short section of
// the actual bench, not a network reservation. Friends never own the seat.
export const separation=.144 // 72 cm between seated centres
export function seated(peer){
  const s=peer?.state
  return s?.scene==='street'&&s.pose===6&&peer.online!==false&&
    Number.isFinite(s.x)&&Number.isFinite(s.z)&&Number.isFinite(s.y)
}

// Project nearby hips onto this board. Candidates include the two sides
// of every occupied interval, so narrow spaces between two friends work.
export function openings(peers,seat,forward,along,limit,sn,cs){
  const desired=Math.min(limit,Math.max(-limit,along))
  if(!peers?.length)return [desired]
  const blocked=[]
  const candidates=[desired]
  for(const peer of peers){
    if(!seated(peer))continue
    const p=peer.state,x=p.x-seat.x,z=p.z-seat.z
    if(Math.abs(p.y-seat.floor)>.067)continue
    const side=x*cs-z*sn
    const front=x*sn+z*cs-forward
    if(Math.abs(front)>=separation||Math.abs(side)>limit+separation)continue
    const gap=Math.sqrt(separation*separation-front*front)
    blocked.push([side,gap])
    if(side-gap>=-limit)candidates.push(side-gap)
    if(side+gap<=limit)candidates.push(side+gap)
  }
  return candidates.filter(x=>blocked.every(([at,gap])=>Math.abs(at-x)>=gap-1e-6))
    .sort((a,b)=>Math.abs(a-along)-Math.abs(b-along))
}
