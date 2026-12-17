// Distances in this module use scene units. Only velocity is in m/s.
// A hard stop and a subsequent departure are different incidents. Sampling
// distance as well as elapsed time avoids filing a second report in a long frame.
export function watchDeparture(v,dt){
  const mark=v.incident
  if(!mark)return false
  mark.elapsed+=Math.min(.1,Math.max(0,dt))
  if(Math.abs(v.speed)<.55){
    v.incident=null
    return false
  }
  if(mark.elapsed<3||(v.x-mark.x)**2+(v.z-mark.z)**2<8**2)return false
  v.incident=null
  return true
}
export function markPedestrian(v){
  v.incident={x:v.x,z:v.z,elapsed:0}
  // The driver has time to brake. The pedestrian controller owns the fall.
  v.speed*=.36;v.vx*=.36;v.vz*=.36
}

export function impactOffense(v,details,closing,now){
  const {kind,x,z,driverClosing}=details
  if(!(closing>=1.35))return null
  if(kind==='traffic'){
    // Another car hitting a stationary player is not deliberate ramming.
    if(!(driverClosing>=4&&driverClosing>=.55*closing&&v.throttle>.2))return null
    const list=(v.roadStrikes||[]).filter(t=>now-t<=20000)
    if(!list.length||now-list[list.length-1]>=1550)list.push(now)
    v.roadStrikes=list
    if(list.length<3)return null
    v.roadStrikes=[]
    return 'repeatedCrash'
  }
  if(kind!=='tree'&&kind!=='pole'&&kind!=='facility')return null
  if(v.lastFixture&&now-v.lastFixture.at<3000&&
    (x-v.lastFixture.x)**2+(z-v.lastFixture.z)**2<.64){
    v.lastFixture.at=now
    return null
  }
  v.lastFixture={x,z,at:now}
  return 'facility'
}

// Return the normal closing speed, so that grazes keep their tangent velocity
// and only the contact impulse contributes to vehicle wear.
export function curbContact(v,{x,z,nx,nz}){
  const speed=Math.max(0,-v.vx*nx-v.vz*nz)
  v.x=v._px=x*5;v.z=v._pz=z*5
  const change=speed+Math.min(2.6,Math.max(0,speed-1)*.18)
  v.vx+=change*nx;v.vz+=change*nz
  v.speed=v.vx*Math.sin(v.yaw)+v.vz*Math.cos(v.yaw)
  return speed
}
