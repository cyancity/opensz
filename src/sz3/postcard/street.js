import {streetTerrain} from '../../maps/streetGrid.js'
import {pedestrianGround} from '../avenue/walkSafety.js'
import {solidAt,sweepAt} from '../collision/world.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {dropLanes} from '../geo/CoreStreets/layout.js'

// The forecourt's three extra service roads are drawn over the footway and
// are not in ALL_ROADS. Bound each rendered quad by a capsule in metres.
// Include the 0.9 m pedestrian margin even at the tapered entries and bends.
const lanes=dropLanes.flatMap(({path,rim})=>path.slice(1).map(([u,v],i)=>{
  const [x,z]=path[i],dx=u-x,dz=v-z
  const width=j=>Math.hypot(...rim[j](1).map((a,k)=>a-path[j][k]))
  const r=Math.max(width(i),width(i+1))+.9
  return {x,z,dx,dz,inv:1/(dx*dx+dz*dz||1),r2:r*r,
    left:Math.min(x,u)-r,right:Math.max(x,u)+r,top:Math.min(z,v)-r,bottom:Math.max(z,v)+r}
}))

export function nearPickupLane(x,z){
  x*=5;z*=5
  for(const s of lanes){
    if(x<s.left||x>s.right||z<s.top||z>s.bottom)continue
    const t=Math.max(0,Math.min(1,((x-s.x)*s.dx+(z-s.z)*s.dz)*s.inv))
    if((x-s.x-t*s.dx)**2+(z-s.z-t*s.dz)**2<=s.r2)return true
  }
  return false
}

// Use the same collision surfaces and footway masks as walking. Bridge
// decks, moving vehicles, a jump and a high orbit are not camera stations.
export function streetFrame({x,z,camera,selfie=false,active=true,peers=[]}){
  if(!camera||![x,z].every(Number.isFinite))return null
  const floor=streetFloorAt(x,z)
  const safe=streetTerrain(x,z)&&!!pedestrianGround(x,z)&&!nearPickupLane(x,z)&&!solidAt(x,z,.068)
  const eye=camera.position
  const clear=([tx,ty,tz])=>sweepAt(eye.x,eye.z,tx,tz,.014,eye.y-floor,ty-floor)>=1
  return {x,z,floor,camera,active,selfie,peers,safe,clear}
}
