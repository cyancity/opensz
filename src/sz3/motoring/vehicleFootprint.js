// Vehicle states and the physics solver use metres. A parked vehicle is an
// oriented box, not a wheelbase circle. Width excludes mirror extremities.
// Old saves and small test fixtures may not carry a specification.
export const halfWidth = v => v?.spec?.width > 0 ? v.spec.width*.5 : v?.kind==='moto' ? .45 : 1.015
export const halfLength = v => v?.spec?.length > 0 ? v.spec.length*.5 : v?.kind==='moto' ? 1.15 : 2.425

// Swept separating axes. Project this substep's translation onto both cars'
// side/forward axes, using the heading just integrated by the steering model.
// The latest entry is the first contact plane. Push back only along its
// normal, preserving tangential travel. A separating vehicle can drive away.
// Keep the shallowest projection as a recovery path for existing overlaps.
export function vehicleContact(a,b,out,fromX=a.x,fromZ=a.z,gap=0) {
  if (a===b) return null
  const dx=a.x-b.x,dz=a.z-b.z,vx=a.x-fromX,vz=a.z-fromZ
  const aw=halfWidth(a),al=halfLength(a),bw=halfWidth(b),bl=halfLength(b)
  const range=aw+al+bw+bl+gap
  if(Math.abs(dx)>range+Math.abs(vx)||Math.abs(dz)>range+Math.abs(vz))return null
  const ca=Math.cos(a.yaw??0),sa=Math.sin(a.yaw??0),cb=Math.cos(b.yaw??0),sb=Math.sin(b.yaw??0)
  const parallel=Math.abs(ca*cb+sa*sb),cross=Math.abs(sa*cb-ca*sb)
  let enter=-1,leave=1,depth=Infinity,nx=0,nz=0
  for(let i=0;i<4;i++){
    const c=i<2?ca:cb,s=i<2?sa:sb
    const x=i%2?s:c,z=i%2?c:-s
    const edge=gap+(i===0 ? aw+bw*parallel+bl*cross :
      i===1 ? al+bl*parallel+bw*cross :
      i===2 ? bw+aw*parallel+al*cross : bl+al*parallel+aw*cross)
    const end=dx*x+dz*z,delta=vx*x+vz*z,start=end-delta
    if((start>=edge&&end>=edge)||(start<=-edge&&end<=-edge))return null
    if(Math.abs(start)>=edge){
      const sign=start<0?-1:1
      const t=(edge*sign-start)/delta
      if(t>enter){
        enter=t
        depth=edge-sign*end
        nx=sign*x;nz=sign*z
      }
    }else if(enter<0&&edge-Math.abs(end)<depth){
      depth=edge-Math.abs(end)
      const sign=end<0?-1:1
      nx=sign*x;nz=sign*z
    }
    if(Math.abs(end)>=edge)leave=Math.min(leave,((end<0?-edge:edge)-start)/delta)
    if(enter>=leave)return null
  }
  if(!(depth>1e-9)||!Number.isFinite(depth))return null
  out.nx=nx;out.nz=nz;out.depth=depth
  return out
}

// A vehicle can be re-summoned, so read its live state, including yaw. Keep
// x/z for the existing fleet update. Only the driver is displaced on impact.
export function parkedObstacle(vehicle){
  const hit={nx:0,nz:0,depth:0}
  return {
    vehicle,x:vehicle.x,z:vehicle.z,
    contact(driver,fromX,fromZ){
      return driver.driving ? vehicleContact(driver,vehicle,hit,fromX,fromZ) : null
    },
  }
}

// A bay is in street units (5 m/u). A small gap avoids dropping a vehicle
// into permanent bumper contact. Check an actual door path separately.
export function bayOccupied(bay,entry){
  const car={x:bay.x*5,z:bay.z*5,yaw:bay.yaw,spec:entry.state.spec,kind:entry.state.kind}
  const hit={}
  for(const o of entry.obstacles){
    if(vehicleContact(car,o.vehicle??o,hit,car.x,car.z,.15))return true
  }
  return false
}
