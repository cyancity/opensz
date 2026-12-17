import {crossings,dropLanes,HALF,medianZ} from '../geo/CoreStreets/layout.js'

// Exact convex quads from CoreStreets/geometry.serviceLanes. Coordinates here
// are metres; callers supply scene units (one unit is five metres). Tapered
// mouths leave real walking space that a constant-width capsule would erase.
const plates=[]
for(const {rim} of dropLanes){
  for(let i=1;i<rim.length;i++){
    const q=[rim[i-1](-1),rim[i](-1),rim[i](1),rim[i-1](1)]
    const edges=q.map(([x,z],j)=>{
      const [u,v]=q[(j+1)%4],dx=u-x,dz=v-z
      return {x,z,dx,dz,inv:1/(dx*dx+dz*dz||1)}
    })
    const x=q.map(p=>p[0]),z=q.map(p=>p[1])
    plates.push({edges,l:Math.min(...x),r:Math.max(...x),n:Math.min(...z),s:Math.max(...z)})
  }
}
const left=Math.min(...plates.map(p=>p.l)),right=Math.max(...plates.map(p=>p.r))
const north=Math.min(...plates.map(p=>p.n)),south=Math.max(...plates.map(p=>p.s))

// A zero margin keeps the original curb/driver classification. Pedestrians
// also check the closest point on each *segment*, including rounded corners.
export function dropAt(x,z,margin=0){
  x*=5
  z*=5
  // Unit conversion can move a rim vertex outside its own AABB by one ulp.
  const m=margin*5,extent=m+1e-9
  if(x<left-extent||x>right+extent||z<north-extent||z>south+extent)return false
  for(const p of plates){
    if(x<p.l-extent||x>p.r+extent||z<p.n-extent||z>p.s+extent)continue
    let inside=true
    for(const e of p.edges){
      const u=x-e.x,v=z-e.z
      if(e.dx*v-e.dz*u< -1e-7){
        inside=false
        if(!m)break
      }
      if(m>0){
        const t=Math.max(0,Math.min(1,(u*e.dx+v*e.dz)*e.inv))
        if((u-e.dx*t)**2+(v-e.dz*t)**2<=m*m)return true
      }
    }
    if(inside)return true
  }
  return false
}

// The four 4.84 m wide striped crossings are centred on the penultimate
// OSM nodes. Allow through movement here, never waiting or gathering.
const stripes=crossings.map(c=>{
  const z=c.points.at(-2)[1]
  return {x:c.xAt(z),z}
})
export function pickupPassage(x,z,margin=0){
  if(!dropAt(x,z,margin))return true
  return stripes.some(p=>Math.abs(5*x-p.x)<=2.42-5*margin&&Math.abs(5*z-p.z)<=3.1+5*margin)
}

// The usual "near enough" threshold spans 3.9 m. A target just beyond
// the opposite kerb must not strand the walker on the last traffic lane.
export function canEndNearby(x,z){
  if(dropAt(x,z,.18))return false
  x*=5
  z*=5
  if(x<left||x>right||z<north-35||z>south)return true
  if(Math.abs(z-medianZ(x))>=HALF+.5)return true
  return !crossings.some(c=>Math.abs(c.xAt(z)-x)<=2.65)
}

// Between the through road and a lay-by are three long, narrow islands.
// Each path advances east (x increases). Only the two outside islands have
// marked crossings; the centre one joins the main road at both tips.
const islands=dropLanes.map(({path})=>{
  const l=path[0][0],r=path.at(-1)[0]
  return {l,r,path,exits:stripes.filter(p=>p.x>=l&&p.x<=r)}
})
export const southSide=([x,z])=>z*5>medianZ(x*5)+HALF
export function pickupIsland(x,z){
  if(dropAt(x,z))return null
  x*=5
  z*=5
  if(x<left||x>right||z<north-4||z>south||z<medianZ(x)+HALF)return null
  for(const lane of islands){
    if(x<lane.l||x>lane.r)continue
    for(let i=1;i<lane.path.length;i++){
      const [u,v]=lane.path[i]
      if(u<x)continue
      const [a,b]=lane.path[i-1]
      return z<b+(x-a)*(v-b)/(u-a)?lane:null
    }
  }
  return null
}

// Never route along a through lane to get around a traffic island.
export function islandPassage(x,z,margin=0){
  x*=5
  z*=5
  if(x<left-1||x>right+1||z<north-20||z>south)return true
  const offset=z-medianZ(x)
  if(offset<0||offset>HALF+.25)return true
  for(const c of crossings)if(Math.abs(x-c.xAt(z))<=2.42-5*margin)return true
  return false
}

// A 0.25 u routing grid is coarser than some usable sections of the
// shoulder. Try the actual painted crossings with the approaches held
// parallel to the road, validating every segment against live obstacles.
export function islandCrossing(point,lane,clear){
  const x=point[0]*5
  const order=lane.exits.slice().sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))
  for(const {x:u} of order)for(const v of [15.4,14.95,15.8]){
    const approach=[x/5,(medianZ(x)+v)/5]
    const curb=[u/5,(medianZ(u)+v)/5]
    const bank=[u/5,(medianZ(u)+25)/5]
    if(clear(point,approach)&&clear(approach,curb)&&clear(curb,bank)){
      return [point,approach,curb,bank]
    }
  }
  return null
}

// When approaching northbound, the last OSM node before the main road
// can be in the middle of the pickup lane. Split that same segment on the
// pavement so waitForCrossing only starts checking red there. Existing
// in-lane nodes and bends stay intact. The opposite direction already
// waits on the north footway.
const waits=crossings.map(c=>{
  const x=c.atOffset(HALF+1.25)
  return {x:x/5,z:(medianZ(x)+HALF+1.25)/5}
})
export function insertPickupWaits(from,path){
  let [x,z]=from
  for(let i=0;i<path.length;i++){
    const [u,v]=path[i]
    if(z-v>Math.abs(u-x)&&z*5>north-4&&v*5<south){
      for(const hold of waits){
        if(z<=hold.z||v>=hold.z)continue
        const a=x+(u-x)*(hold.z-z)/(v-z)
        if(Math.abs(a-hold.x)>.53||v*5>=medianZ(5*a)+HALF||dropAt(a,hold.z,.18))continue
        path.splice(i++,0,[a,hold.z])
        break
      }
    }
    x=u
    z=v
  }
  return path
}
