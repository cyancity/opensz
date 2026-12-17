import { plazaAxis } from './metricAxis.js'

// © OpenStreetMap contributors, ODbL. 2026-12-16, local metres.
// https://www.openstreetmap.org/copyright — docs/look/wongtee/README.md
// Walls start and end at the mall. The closing segment is the shopfront.
export const courts = [
  { side:-1, wallId:241487262, bridgeId:775171569, width:6.2,
    wall:[[-85.2,-243.2],[-96.4,-243.2],[-110.3,-243],[-113.6,-246.8],
      [-117.8,-251.7],[-118.6,-312.8],[-118.9,-334.5],[-119.9,-402.9],[-98.8,-403.3],[-87.5,-403.4]],
    bridge:[[-118.9,-334.5],[-86.5,-334.9]],
    path:[[-98.8,-403.3],[-97.5,-313.2],[-96.9,-277],[-96.4,-243.2]],
    stairs:[
      {way:775171665,p:[[-118.6,-312.8],[-97.5,-313.2]]},
      {way:775171667,p:[[-113.6,-246.8],[-96.9,-277]]},
    ]},
  { side:1, wallId:241128795, bridgeId:775171570, width:6.2,
    wall:[[71.2,-405.8],[97.1,-406.5],[98,-322.6],[110.2,-322.8],[111.3,-252.3],[105.6,-246.8],[73.5,-246.6]],
    bridge:[[99,-360.1],[72.2,-336.4]],
    path:[],stairs:[]},
]
export const COURT_LEVEL = -5.1 // Visual estimate, relative to the survey datum.

// The level-1 bridge is flush with the sidewalk, unlike the higher V gallery.
// Clip both collision and rail segments by its two parallel parapets.
function clipCourt(wall,bridge,width,sign) {
  const axis=plazaAxis(...bridge)
  const dist=([x,z])=>sign*((z-axis.a[1])*axis.u-(x-axis.a[0])*axis.v)-width/2
  const poly=[],rails=[]
  for (let i=0;i<wall.length;i++) {
    const a=wall[i],b=wall[(i+1)%wall.length],da=dist(a),db=dist(b)
    if(da>=0)poly.push(a)
    if(da<0&&db<0)continue
    const from=da<0,to=db<0
    let cut
    if(from||to) {
      const t=da/(da-db)
      cut=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
      poly.push(cut)
    }
    if(i<wall.length-1)rails.push([from?cut:a,to?cut:b])
  }
  return {poly,rails}
}
// Intersect a line parallel to the walk with both sides of the actual cut.
// A rectangular east deck would overshoot the doorway on one side and
// leave a triangular opening of nearly three metres on the other.
export function bridgeSpan(c,d) {
  const {a,u,v}=c.axis
  const dist=([x,z])=>u*(z-a[1])-v*(x-a[0])-d
  const along=([x,z])=>u*(x-a[0])+v*(z-a[1])
  const ends=[]
  for(let i=0;i<c.wall.length;i++){
    const p=c.wall[i],q=c.wall[(i+1)%c.wall.length]
    const dp=dist(p),dq=dist(q)
    if((dp>0)===(dq>0))continue
    ends.push(along(p)+(along(q)-along(p))*dp/(dp-dq))
  }
  return [Math.min(...ends),Math.max(...ends)]
}
for(const c of courts){
  c.axis=plazaAxis(...c.bridge)
  c.facade=plazaAxis(c.wall.at(-1),c.wall[0])
  c.halves=[-1,1].map(d=>clipCourt(c.wall,c.bridge,c.width,d))
  c.guards=[]
  c.pots=[]
  for(const sign of [-1,1]){
    const d=sign*(c.width/2-.08)
    const [lo,hi]=bridgeSpan(c,d)
    const at=t=>{
      const [x,,z]=c.axis.at(t,0,d)
      return [x,z]
    }
    c.guards.push(plazaAxis(at(lo),at(hi)))
    for(let k=1;k<=5;k++){
      const x=lo+k*(hi-lo)/6
      c.pots.push([x,sign*(c.width/2-.31)])
    }
  }
}

export const roofWalks = [
  [775171601,[[-67.9,-403.8],[-66.9,-323.8],[-66.3,-282.1],[-58.5,-273.5],[-55.9,-247.9],[-55.6,-241.1]]],
  [775171602,[[-55.9,-247.9],[-39.2,-253.9],[-19.5,-257.7],[-5.4,-258.5],[12.7,-257.7],[30.1,-254.8],[45.6,-250.5]]],
  [775171603,[[43.7,-405.4],[43.9,-396],[50.1,-396.1],[55.7,-396.2],[55.5,-405.6]]],
  [775171604,[[50.1,-396.1],[51.2,-325.3],[51.8,-282],[45.3,-271.8],[45.6,-250.5],[45.7,-241.8]]],
  [775171605,[[-6.3,-310.1],[-.8,-306.6],[2.3,-301.2],[4.6,-295.3],[4.7,-283.3],[0,-272.6],[-5.5,-266.3]]],
  [775171606,[[-5.5,-266.3],[-12.3,-273.3],[-16.8,-283.6],[-17.1,-293.8],[-15.1,-300.8],[-11.5,-306.6],[-6.3,-310.1]]],
  [775171607,[[-5.5,-266.3],[-5.4,-258.5]]],
  [775171608,[[-6.3,-310.1],[-6.3,-319.2]]],
  [775171611,[[-86.3,-323.5],[-66.9,-323.8]]],
  [775171612,[[51.2,-325.3],[72.4,-325.6]]],
]

// Aerial view facing north, aligned by the two south bridge thresholds.
// These are estimates, not surveyed planters. Leave 853337024 (sidewalk)
// and 692087647 (south door) clear of every column, bed and curb.
export const stoneBeds=[-1,1].map(d=>[
  [12.3,-233],[12.3,-234.8],[18,-235.15],[31,-234.95],[35,-232.3],[31,-231.62],[19.8,-231.68]
].map(([x,z])=>[-5+d*x,z]))
export const forecourtPalms=[-1,1].flatMap(d=>[23.6,27,30.7,39.6,45.2,59,65,71.5,78,84.5].map((x,i)=>
  [-5+d*x,i<3?-233.31:-225.85-.014*d*x,6.3+.45*Math.cos(i+d)]))
export const forecourtLamps=[[-36,-225.7],[-26,-225.7],[16,-225.7],[26,-225.7]]

// Smooth upper parapet follows the sampled lower wall (way 193921211,
// nodes 7..16). The sign is deliberately generic, without any original ad.
export const southArc=Array.from({length:37},(_,i)=>{
  const x=-41.5+i*70.9/36,r=63.4
  return [x,-248.05+r-Math.sqrt(r*r-(x+6.05)**2)-.019*(x+6.05)]
})
