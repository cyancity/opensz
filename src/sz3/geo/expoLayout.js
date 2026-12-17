// © OpenStreetMap contributors · ODbL · https://www.openstreetmap.org/copyright
// Stair and deck heights are documented in centralPlaza.md.
// Local dimensions in metres. Collision and the exported floor use game units.
import osm from '../../sz/futian-osm.json' with { type: 'json' }
import { U_PER_METER as S } from './scale.js'
import { plazaAxis, perimeter } from './metricAxis.js'
import { EXPO_RIDGE_M } from './landmarkParts.js'

export const EXPO = osm.buildings.find(b => b.n === '深圳会展中心')
export const EXPO_LEVEL = 7.5
export const EXPO_FLOOR = 0.34 // Existing local walking surface, .068 u
export const EXPO_NORTH = perimeter(EXPO)(11,13)
export const EXPO_RIDGE = plazaAxis(EXPO_RIDGE_M[0], EXPO_RIDGE_M[1])

// Three parallel runs w692087625..642 rise in three flights to n6496420840.
// Project the measured centre nodes onto a common axis for continuous landings.
const nodes = [[-1.9,-115.4],[-1.8,-108.2],[-1.7,-94.5],[-1.6,-86.4],
  [-1.5,-72.4],[-1.4,-64.2],[-1.3,-58.2],[-1.3,-56.5]]
export const EXPO_APPROACH = plazaAxis(nodes[0], nodes.at(-1))
const { a, u, v, length } = EXPO_APPROACH
const station = (x,z) => (x-a[0])*u + (z-a[1])*v
const points = nodes.map(([x,z]) => station(x,z))
export const EXPO_HALF = 20.5
export const EXPO_FLIGHTS = [0,2,4].map((j,i)=>({
  start:points[j], end:points[j+1], landing:i===2 ? length+0.6 : points[j+2],
  low:i*EXPO_LEVEL/3, high:(i+1)*EXPO_LEVEL/3,
  steps:16, // Individual risers and width are visual estimates.
}))

export function expoGround(x,z) {
  if (x < -5 || x > 5 || z < -23.3 || z > -11) return 0
  const px=x/S, pz=z/S
  if (Math.abs((pz-a[1])*u - (px-a[0])*v) > EXPO_HALF) return 0
  const t=station(px,pz)
  if (t<0 || t>length+0.6) return 0
  // Continuous envelope of the treads, avoiding visible camera jolts.
  for (const {start,end,low,high,landing} of EXPO_FLIGHTS) {
    if (t<end) return (low+(high-low)*(t-start)/(end-start))*S
    if (t<=landing) return high*S
  }
  return 0
}

// Plan orientation of the measured upper hall, relative to the OSM origin.
// Horizontal extents projected on those axes are rounded out to 10 cm.
// The three northern and two southern cut-outs remain open through the roof.
export const EXPO_PLAN = plazaAxis([0,0],[EXPO_RIDGE.u,EXPO_RIDGE.v])
export const EXPO_BAYS = [
  [-273,-149.9, -146.4,146.4,4],[-149.9,-123.8, -123.6,127.5,1],
  [-123.8,-61.1, -146.4,146.4,2],[-61.1,57.2, -56.55,146.4,4],
  [57.2,123.8, -146.4,146.4,2],[123.8,147.45, -123.6,127.5,1],
  [147.45,273, -146.4,146.4,4],
]
export const EXPO_DOOR = Math.hypot(EXPO_NORTH.a[0]+1.3,EXPO_NORTH.a[1]+56.4)
export const EXPO_SOIL = 15.8
export const EXPO_RAILS = [-16,16]

function box(grid,axis,x,z,w,d,top,base=0) {
  const [u,,v] = axis.at(x,0,z)
  grid.box(u*S,v*S,w*S,d*S,top*S,axis.yaw,base*S)
}
export function addExpoColliders(grid) {
  grid.polygon(EXPO.p.map(([x,z])=>[x*S,z*S]),EXPO.h*S)
  grid.polygon(EXPO_RIDGE_M.map(([x,z])=>[x*S,z*S]),60*S,35*S)
  const m=EXPO_DOOR
  // Doors occupy only the depth of the curtain wall. Keep the space in
  // front of the raised entry open, including the top landing.
  box(grid,EXPO_NORTH,m,0.36,41.6,0.75,12.5)
  box(grid,EXPO_NORTH,m,3.46,79.6,7.3,25.4,23.8)
  for(const d of [-1,1]) {
    box(grid,EXPO_NORTH,m+d*21.2,1.14,12.5,1.5,23.78,14.9)
    // Sloped planting strips form continuous retaining walls. They also
    // keep a pedestrian from popping onto the stairs from the ground below.
    for (const {start,end,landing,high} of EXPO_FLIGHTS) {
      box(grid,EXPO_APPROACH,(start+landing)/2,d*(EXPO_HALF+EXPO_SOIL/2),
        landing-start,EXPO_SOIL,high+0.54)
      box(grid,EXPO_APPROACH,(start+end)/2,d*EXPO_RAILS[1],end-start+0.6,0.09,high+0.99)
    }
  }
}
