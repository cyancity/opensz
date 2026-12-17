// A connected person can exchange cards before the companion meshes have
// loaded. Sample from the mounted street, never from a previous frame or trip.
// Both paths go through the same consent, duplicate and rate checks in circle.
export function createStreetPulse(){
  let street=null,last=-Infinity
  function enter(){
    const token={}
    street=token
    last=-Infinity
    return ()=>{if(street===token)street=null}
  }
  function sample(circle,walking,now,hidden,backup=false){
    if(!street||hidden||now-last<(backup?360:82)||circle.read().stage!=='live')return false
    last=now
    circle.publish(walking(now))
    return true
  }
  return {enter,sample}
}
export const streetPulse=createStreetPulse()
