// Ambient pedestrians only. Players, driving and guided crossings retain their
// own collision and signal rules. Distances are scene units (1 u = 5 metres).
import { stationFootway } from '../../maps/verifiedFootways.js'
import { AXES, START, END, EDGE, WALK_Y, CURB_RETURN, roadZ, turnAt, junctionAt, hasArm } from './axis.js'
import { ALL_ROADS, SIDEWALKS, Y, offsetPolyline } from '../streetData.js'
import { inSceneBounds } from '../geo/scale.js'
import { outsideFuhua } from '../geo/CoreStreets/layout.js'
import { dropAt } from '../roadRules/pickup.js'

const CLEARANCE = .18 // allow for the walk cycle and manoeuvring buses
const BODY = .052
const CELL = 10
const key = (i,j) => i*4096+j

// Offset paths from parallel service roads and side streets can run right
// across another carriageway. Index the road segments once, not moving cars.
function indexRoads() {
  const grid = new Map()
  for (const {pts,w,t} of ALL_ROADS) {
    if (t === 'pedestrian' || AXES.includes(pts)) continue
    const r = w/2 + CLEARANCE
    for (let i=1;i<pts.length;i++) {
      const [x,z]=pts[i-1], [u,v]=pts[i]
      const dx=u-x, dz=v-z
      const segment={x,z,dx,dz,inv:1/(dx*dx+dz*dz || 1),r2:r*r}
      const right=Math.floor((Math.max(x,u)+r)/CELL)
      const bottom=Math.floor((Math.max(z,v)+r)/CELL)
      for (let a=Math.floor((Math.min(x,u)-r)/CELL);a<=right;a++) {
        for (let b=Math.floor((Math.min(z,v)-r)/CELL);b<=bottom;b++) {
          const k=key(a,b)
          let list=grid.get(k)
          if (!list) grid.set(k,list=[])
          list.push(segment)
        }
      }
    }
  }
  return grid
}
const roads = indexRoads()

// Positive values are the rendered pavement height. Zero rejects the sample.
export function pedestrianGround(x,z) {
  if (!inSceneBounds(x,z) || turnAt(x,z,CLEARANCE)) return 0
  if (x>=START-1.3 && x<=END+1.3 && z>=-230 && z<=-45) {
    const north=roadZ(x,-1)-EDGE, south=roadZ(x,1)+EDGE
    // Keep out of both carriageways, the planted median and the central
    // junction box, including the overhang of a bus at the wrap seam.
    if (z>=north-CLEARANCE && z<=south+CLEARANCE) return 0
    if (x>=START && x<=END && z>=north-2 && z<=south+2) {
      const stop=junctionAt(x,CLEARANCE-CURB_RETURN)
      if (stop && hasArm(stop,z<north ? -1 : 1)) return 0
      // The raised sidewalk in Avenue.jsx supersedes the old OSM service-road
      // footprint underneath. Do not erase the footway on the western curves.
      return WALK_Y
    }
  }
  if (!outsideFuhua({x,z}) || dropAt(x,z,CLEARANCE)) return 0
  const list=roads.get(key(Math.floor(x/CELL),Math.floor(z/CELL)))
  if (list) for (let i=0;i<list.length;i++) {
    const r=list[i], dx=x-r.x, dz=z-r.z
    const t=Math.max(0,Math.min(1,(dx*r.dx+dz*r.dz)*r.inv))
    if ((dx-r.dx*t)**2+(dz-r.dz*t)**2<=r.r2) return 0
  }
  return Y.paving
}

// Interpolating the two vertex normals avoids an instantaneous sideways jump
// when a walker with a non-zero lateral offset reaches a polyline corner.
export function walkPath(pts) {
  const cum = new Float64Array(pts.length)
  for (let i=1;i<pts.length;i++) {
    cum[i]=cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])
  }
  return {pts,cum,len:cum.at(-1),outer:offsetPolyline(pts,1)}
}

const avenuePaths = AXES.map((line,i) => ({
  pts:line.map(([x,z])=>[x,z+(i ? 1 : -1)*(EDGE+1.18)])
}))
export const pedestrianPaths = SIDEWALKS.concat({pts:stationFootway},avenuePaths).map(p=>walkPath(p.pts)).filter(p=>p.len>2)

export function walkerRules(walkable, solidAt, floorAt) {
  // Stage one is cheap and static. Final placement includes the actual lateral
  // offset and current solid fixtures, including dynamically registered ones.
  const candidate = (x,z) => walkable(x,z) && pedestrianGround(x,z)>0
  function ground(x,z) {
    const y=walkable(x,z) && pedestrianGround(x,z)
    return y && !solidAt(x,z,BODY) ? y : 0
  }
  function place(n,path,spawning=false) {
    const {pts,cum,outer}=path
    let lo=0, hi=cum.length-1
    while (lo+1<hi) {
      const mid=(lo+hi)>>1
      if (cum[mid]<=n.s) lo=mid
      else hi=mid
    }
    const a=pts[lo], b=pts[hi], u=outer[lo], v=outer[hi]
    const t=(n.s-cum[lo])/(cum[hi]-cum[lo] || 1)
    const cx=a[0]+(b[0]-a[0])*t, cz=a[1]+(b[1]-a[1])*t
    let x=cx+(u[0]+(v[0]-u[0])*t-cx)*n.lat
    let z=cz+(u[1]+(v[1]-u[1])*t-cz)*n.lat
    let y=ground(x,z)
    if (!y && spawning) {
      x=cx; z=cz
      y=ground(x,z)
      if (y) n.lat=0
    }
    if (!y) return false
    if (!spawning) {
      // Normal steps are at most .037 u. Very short source segments can turn
      // sharply; never hop across a forbidden strip to an otherwise valid end.
      const dx=x-n.x,dz=z-n.z
      if (dx*dx+dz*dz > .09**2) return false
      if (dx*dx+dz*dz > BODY*BODY && !ground(n.x+dx*.5,n.z+dz*.5)) return false
    }
    // 安全筛选保留禁行哨兵值。渲染时再查询已铺设的路面，覆盖偏移路径末端和街角。
    n.x=x; n.z=z; n.y=floorAt?floorAt(x,z):y
    n.yaw=Math.atan2(b[0]-a[0],b[1]-a[1])+(n.dir===1 ? 0 : Math.PI)
    return true
  }
  function advance(n,path,dt) {
    const previous=n.s, dir=n.dir
    n.s=Math.max(0,Math.min(path.len,previous+dir*n.speed*dt))
    if (n.s===0 || n.s===path.len) n.dir=-dir
    if (place(n,path)) return
    n.s=previous
    n.dir=-dir
    // Reverse at the last safe position. Never snap across a lane or fall
    // back to the centreline during movement.
    if (!place(n,path)) n.placed=false
  }
  return {candidate,place,advance}
}
