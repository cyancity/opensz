// A short remnant of a path between a fixture and the end of a sidewalk
// can reflect an actor every few steps. Only consider a connection after
// repeated reversals, never when a route reaches its ordinary turning point.
const step=.04,run=16,short=.48
export const lateralSpeed=.239

// Invert walkSafety.place at the current feet, including its interpolated
// offset polyline. Reject singular corners, projections beyond the segment,
// or even a millimetre of sideways displacement. This is not a nearest snap.
function project(n,path,i,limit,out){
  const a=path.pts[i],b=path.pts[i+1],x=n.x,z=n.z
  if(x<Math.min(a[0],b[0])-1||x>Math.max(a[0],b[0])+1||
     z<Math.min(a[1],b[1])-1||z>Math.max(a[1],b[1])+1)return false
  const dx=b[0]-a[0],dz=b[1]-a[1],rx=x-a[0],rz=z-a[1]
  const l2=dx*dx+dz*dz
  if(l2<1e-8)return false
  const u=path.outer[i],v=path.outer[i+1]
  const mx=u[0]-a[0],mz=u[1]-a[1],tx=v[0]-b[0]-mx,tz=v[1]-b[1]-mz
  let t=(rx*dx+rz*dz)/l2,lat
  for(let k=0;k<4;k++){
    const ux=mx+t*tx,uz=mz+t*tz,det=dx*uz-dz*ux
    if(Math.abs(det)<1e-7)return false
    lat=(dx*rz-dz*rx)/det
    t=((rx-lat*ux)*dx+(rz-lat*uz)*dz)/l2
  }
  if(!(t>=0&&t<=1&&Math.abs(lat)<=limit))return false
  out.s=path.cum[i]+t*(path.cum[i+1]-path.cum[i])
  out.lat=lat
  out.dir=Math.sin(n.course)*dx+Math.cos(n.course)*dz>=0?1:-1
  return true
}

export function createPathExit(paths,safety,limit){
  const prior=new WeakMap(),p={},link={}
  let lastProbe=-1
  function clear(n,path,s,lat,dir,side=0){
    if(s+step*run*dir>path.len||s+step*run*dir<0)return false
    p.x=n.x;p.z=n.z;p.s=s;p.lat=side?n.lat:lat;p.dir=dir
    if(!safety.place(p,path)||!(Math.hypot(n.x-p.x,n.z-p.z)<.00001&&
       Math.abs(n.y-p.y)<.02))return false
    link.course=p.yaw
    for(let i=1;i<=side;i++){
      p.lat=n.lat+(lat-n.lat)*i/side
      if(!safety.place(p,path))return false
    }
    for(let i=1;i<=run;i++){
      p.s=s+dir*step*i
      if(!safety.place(p,path))return false
    }
    return true
  }
  function connect(n){
    for(let sw=0;sw<paths.length;sw++){
      const path=paths[sw]
      if(sw===n.sw||!path?.outer||path.approach)continue
      // The length bounds either coordinate of every vertex from the first.
      // Reject distant streets without a second map index or route scan.
      const start=path.pts[0],reach=path.len+1
      if(Math.abs(n.x-start[0])>reach||Math.abs(n.z-start[1])>reach)continue
      for(let i=0;i<path.pts.length-1;i++){
        if(!project(n,path,i,limit,link))continue
        const {s,lat,dir}=link
        if(!clear(n,path,s,lat,dir)&&!clear(n,path,s,lat,-dir))continue
        // Change only the route parameterization. The next ordinary walk
        // step still checks the player and neighbours before committing.
        n.sw=sw;n.s=s;n.lat=lat;n.dir=p.dir;n.course=link.course
        // No inherited bias towards the side that just led to a dead end.
        // The existing walk step eases towards the centre at its normal rate.
        n.homeLat=0
        n.steerTime=0
        return true
      }
    }
    return false
  }
  // A lone sidewalk can still have a free strip beside an obstruction.
  // Check the sideways step first, then let regular avoidance take it at
  // normal walking speed. Never write the proposed position into the actor.
  function skirt(n,path){
    for(let side=4;side<=12;side+=4)for(const turn of [-1,1]){
      const shift=turn*side*step,lat=n.lat+shift
      if(Math.abs(lat)>limit)continue
      if(!clear(n,path,n.s,lat,n.dir,side)&&!clear(n,path,n.s,lat,-n.dir,side))continue
      n.dir=p.dir;n.course=link.course
      n.steer=turn;n.steerTime=Math.abs(shift)/lateralSpeed;n.homeLat=lat
      return true
    }
    return false
  }
  return function exit(n,time){
    const path=paths[n.sw]
    if(!path?.outer||path.approach||n.friendId!=null||n.down||n.away)return false
    const old=prior.get(n)
    if(!old||old.sw!==n.sw||old.generation!==n.generation){
      prior.set(n,{sw:n.sw,s:n.s,generation:n.generation,time,after:0})
      return false
    }
    const stuck=time-old.time<4&&Math.abs(n.s-old.s)<short
    old.time=time;old.s=n.s
    // No world scan in the ordinary case. Limit exceptional work to one
    // search per crowd tick and give a blocked path time to clear.
    if(!stuck||time<old.after||lastProbe===time)return false
    old.after=time+2
    if(clear(n,path,n.s,n.lat,1)||clear(n,path,n.s,n.lat,-1))return false
    lastProbe=time
    return connect(n)||skirt(n,path)
  }
}
