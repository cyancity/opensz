import {halfWidth,halfLength} from '../motoring/vehicleFootprint.js'
import {canRideOver,castPlanar} from './grid.js'
import {normalAt} from './slide.js'
import {driveCandidates} from './world.js'

// Street build measurements in millimetres: rear and front offsets from
// nominal half-length, then corner radius and side trim. Width excludes mirrors, like
// the parked-car and pedestrian contacts. vehicleHull.test measures the
// meshes from the driving registry, not the more detailed showroom shell.
const trims=new Map([
  ['city-hatch',[-32,19,350,2]],['city-crossover',[-10,-3,408,11]],
  ['gpt-evija',[7,35,245,7]],['gpt-m4-f82',[25,22,338,8]],
  ['gpt-992-gt3',[62,52,224,8]],['gpt-964-rs',[0,10,291,8]],
  ['gpt-emira',[56,68,230,25]],['gpt-aventador-svj',[-10,29,318,8]],
  ['gpt-revuelto',[20,43,303,0]],
])

function rounded(w,rear,front,r,height){
  const x=w-r,a=-rear+r,b=front-r
  return {w,rear,front,radius:r,height,bound:Math.hypot(x,Math.max(-a,b))+r,
    rect:true,x0:-x,x1:x,z0:a,z1:b,p:[[-x,a],[x,a],[x,b],[-x,b]]}
}

// Old fixtures without a spec and motorcycles retain the original capsule.
const legacy=rounded(.188,.463,.463,.188,.33)
const moto=rounded(.09,.221,.221,.09,.24)
const profiles=new WeakMap()
export function vehicleHull(v){
  if(v.kind==='moto')return moto
  const spec=v.spec
  if(!(spec?.length>0&&spec.width>0))return legacy
  let hull=profiles.get(spec)
  if(hull)return hull
  const trim=trims.get(spec.id)
  const w=halfWidth(v)/5+(trim?.[3]||0)/5000,l=halfLength(v)/5
  const front=l+(trim?.[1]||0)/5000,rear=l+(trim?.[0]||0)/5000
  const radius=Math.min(w,front,rear,(trim?.[2]||320)/5000)
  hull=rounded(w,rear,front,radius,spec.height>0?spec.height/5:.33)
  profiles.set(spec,hull)
  return hull
}

// As in the static world, 1 u = 5 m. Leave room for a tangential slide
// of the proposed step and the 5 mm separation at a wall.
export function scanBody(list,hull,x,z,travel){
  const reach=hull.bound+travel+.002
  driveCandidates(list,x-reach,z-reach,x+reach,z+reach,hull.height)
}

// A stationary overlap can enclose a thin edge even if every corner is
// outside the obstacle. Test all four perimeter segments plus containment.
export function bodyClear(list,hull,x,z,s,c){
  const r=hull.radius
  for(let j=0;j<list.length;j++){
    const shape=list[j]
    if(canRideOver(shape,hull===moto))continue
    const px=shape.r?shape.x:shape.p[0][0],pz=shape.r?shape.z:shape.p[0][1]
    const u=(px-x)*c-(pz-z)*s,w=(px-x)*s+(pz-z)*c
    if(castPlanar(hull,u,w,u,w,r+(shape.r||0))<1)return false
    if(shape.r)continue
    let ax=x+c*hull.x0+s*hull.z1,az=z-s*hull.x0+c*hull.z1
    for(let i=0;i<4;i++){
      const p=hull.p[i]
      const bx=x+c*p[0]+s*p[1],bz=z-s*p[0]+c*p[1]
      if(castPlanar(shape,ax,az,bx,bz,r)<1)return false
      ax=bx;az=bz
    }
  }
  return true
}

// Preserve the original soft planting sensor. It stays independent of the
// solid perimeter so a wider bumper cannot produce a new hedge impact.
export function onPlanting(list,x,z,s,c,bike){
  const half=bike?.131:.275,r=(bike?.09:.188)*.78
  const dx=s*half,dz=c*half
  for(let i=0;i<list.length;i++){
    const shape=list[i]
    if(canRideOver(shape,bike)&&castPlanar(shape,x-dx,z-dz,x+dx,z+dz,r)<1)return true
  }
  return false
}

// A rounded body can hit a wall by one of its corners, or a post/wall
// vertex can hit the middle of a car edge. Solve both directions with
// the same swept-circle primitive as the pedestrian world.
const normal={nx:0,nz:0}
function section(list,hull,x,z,s,c,u,w,s1,c1,hit,softOnly){
  const r=hull.radius
  let best=1
  for(let i=0;i<list.length;i++){
    const shape=list[i]
    if(canRideOver(shape,hull===moto)!==softOnly)continue
    if(!shape.r){
      for(let k=0;k<4;k++){
        const p=hull.p[k],a=p[0],b=p[1]
        const ax=x+c*a+s*b,az=z-s*a+c*b
        const bx=u+c1*a+s1*b,bz=w-s1*a+c1*b
        const t=castPlanar(shape,ax,az,bx,bz,r,best)
        if(t>=best)continue
        const tx=ax+(bx-ax)*t,tz=az+(bz-az)*t
        if(!normalAt(shape,tx,tz,normal))continue
        best=t
        hit.shape=shape;hit.nx=normal.nx;hit.nz=normal.nz
        hit.x=tx-r*hit.nx;hit.z=tz-r*hit.nz
      }
    }
    const count=shape.r?1:shape.p.length
    for(let k=0;k<count;k++){
      const px=shape.r?shape.x:shape.p[k][0],pz=shape.r?shape.z:shape.p[k][1]
      const ax=(px-x)*c-(pz-z)*s,az=(px-x)*s+(pz-z)*c
      const bx=(px-u)*c1-(pz-w)*s1,bz=(px-u)*s1+(pz-w)*c1
      const t=castPlanar(hull,ax,az,bx,bz,r+(shape.r||0),best)
      if(t>=best||!normalAt(hull,ax+(bx-ax)*t,az+(bz-az)*t,normal))continue
      const sn=s+(s1-s)*t,cs=c+(c1-c)*t,len=Math.hypot(sn,cs)
      best=t
      hit.shape=shape
      hit.nx=-(normal.nx*cs+normal.nz*sn)/len
      hit.nz=(normal.nx*sn-normal.nz*cs)/len
      hit.x=px+hit.nx*(shape.r||0);hit.z=pz+hit.nz*(shape.r||0)
    }
  }
  return best
}

// Steering follows the shortest angular arc through +/-pi. Split large
// changes so an intermediate bumper cannot rotate through a roadside post.
export function sweepBody(list,hull,ax,az,yaw,bx,bz,end,hit,softOnly=false){
  hit.shape=null
  if(!list.length)return 1
  const change=end-yaw
  const angle=Math.abs(change)<=Math.PI?change:Math.atan2(Math.sin(change),Math.cos(change))
  // Bound the additional chord error in the inverse (static vertex)
  // sweep when the car is both turning and moving rapidly.
  const n=Math.max(1,Math.ceil(Math.abs(angle)/.09),
    Math.ceil(Math.sqrt(Math.abs(angle)*Math.hypot(bx-ax,bz-az)/.006)))
  let x=ax,z=az,s=Math.sin(yaw),c=Math.cos(yaw)
  for(let i=1;i<=n;i++){
    const u=ax+(bx-ax)*i/n,w=az+(bz-az)*i/n
    const a=yaw+angle*i/n,s1=Math.sin(a),c1=Math.cos(a)
    const t=section(list,hull,x,z,s,c,u,w,s1,c1,hit,softOnly)
    if(t<1)return (i-1+t)/n
    x=u;z=w;s=s1;c=c1
  }
  return 1
}
