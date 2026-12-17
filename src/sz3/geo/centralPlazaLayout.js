// © OpenStreetMap contributors · ODbL · https://www.openstreetmap.org/copyright
// OSM footway coordinates from /api/0.6/map, projected in the same frame as
// futian-osm.json. Geometry and collision share these axes. All inputs in m.
import { U_PER_METER as S } from './scale.js'
import osm from '../../sz/futian-osm.json' with { type: 'json' }

import { plazaAxis, perimeter } from './metricAxis.js'
import { EXPO_LEVEL } from './expoLayout.js'
export { plazaAxis, perimeter }
export { expoGround } from './expoLayout.js'

const officeEdges = [[8,9,'office'],[6,8,'garden'],[5,6,'hotel'],[4,5,'south'],[0,1,'north'],[1,4,'east']]
const mallEdges = [[0,4,'west'],[4,14,'south'],[14,18,'east'],[18,27,'north']]
export function plazaFronts(row,mall) {
  const edge=perimeter(row)
  return (mall ? mallEdges : officeEdges).map(([a,b,face]) => {
    const axis=edge(a,b)
    const mid=axis.length/2
    const marker=mall && face!=='south' ? mid+({west:-19,east:17,north:-31})[face] : null
    const entries=[]
    if (mall) entries.push(face==='south' ? [81.74,17.6,'link'] : [mid,16.8,'link'])
    else if (face==='garden') entries.push([21.3,16.8,'hall'], [65.8,18.4,'lobby'])
    else if (face==='hotel'||face==='south') entries.push([mid,16.6,'lobby'])
    else if (face!=='east') entries.push([axis.length*0.51,16.1,'centre'])
    return {a,axis,face,entries,marker}
  })
}
export const PLAZA_V = 10.8 // Provisional V elevation, not an OSM layer in metres.
function crossing(name,ways,a,b,width,kind,{start=PLAZA_V,end=start,leg=0}={}) {
  const axis=plazaAxis(a,b), l=axis.length
  const split=kind==='north', covered=kind==='side'
  const rails=split ? 4.72 : width/2-0.11
  const piers=[]
  if (split) {
    for(const x of [4.4,l-4.4]) for(const d of [-1,1]) piers.push([x,d*(width/2-1.12)])
  } else {
    const xs=leg===1 ? [4.4,l-5.5] : leg===2 ? [6,35,64,93,l-4] : [4.4,l-4.4]
    for (const x of xs) piers.push([x,0])
  }
  const rise=(end-start)/l
  const deckAt=x=>start+rise*Math.min(l,Math.max(0,x))
  const at=(x,y,z)=>axis.at(x,y+deckAt(x)-start,z)
  // The mapped centreline stops at the threshold, a short distance before
  // the OSM curtain-wall polygon. Close the joint with a level landing slab.
  const lip=leg===2 ? 1.99 : 0.3
  return { name,ways,...axis,at,axis,kind,leg,width,rails,split,covered,
    piers,deck:start,deckAt,lip,clear:split?3:width-0.22 }
}

// V level. At the north approaches the paired mapped edges outline two
// walking strips, flanking a central skylight. Clear widths follow the
// property owner's 2014 report, pp. 37–38, 76. See centralPlaza.md.
export const PLAZA_BRIDGES = [
  crossing('福华路西廊',[775171585,775171579],[-74.9,-469.95],[-73.75,-403.7],11.6,'north'),
  crossing('福华路东廊',[781186717,781186718],[48.5,-471.5],[49.55,-405.5],11.8,'north'),
  crossing('中心五路',[241487260],[72.4,-325.6],[144.6,-326.6],2.22,'side'),
  crossing('中心四路',[241487259],[-86.3,-323.5],[-157.5,-322.5],2.22,'side'),
]

// Preserve both vertices of the two side stairs and the kink at their
// junction with each southbound bridge, including their differing azimuths.
export const EXPO_LINKS=[
  {way:241493911,steps:269978212,name:'福华三路西桥',
    p:[[-55.6,-241.1],[-55.2,-178.4],[-52.2,-57.4]],exit:[-86.4,-178]},
  {way:241493912,steps:269978204,name:'福华三路东桥',
    p:[[45.7,-241.8],[46.9,-179.9],[47.1,-58.9]],exit:[79.5,-180.5]},
]
export const EXPO_SIDE_STEPS=[]
for (const {way,steps,name,p:[a,b,c],exit} of EXPO_LINKS) {
  const l1=plazaAxis(a,b).length,l2=plazaAxis(b,c).length
  const hinge=PLAZA_V+(EXPO_LEVEL-PLAZA_V)*l1/(l1+l2)
  PLAZA_BRIDGES.push(
    crossing(name,[way],a,b,3.22,'south',{end:hinge,leg:1}),
    crossing(name,[way],b,c,3.22,'south',{start:hinge,end:EXPO_LEVEL,leg:2}))
  EXPO_SIDE_STEPS.push({...plazaAxis(b,exit),way:steps,height:hinge,width:3.22})
}

export function addCentralPlazaColliders(grid) {
  for (const [name,mall] of [['星河发展中心大厦',false],['领展中心城',true]]) {
    const row=osm.buildings.find(b=>b.n===name)
    if (!row) continue
    for (const {axis,entries,marker} of plazaFronts(row,mall)) {
      if (marker!==null) {
        const [x,,z]=axis.at(marker,0,0.64)
        grid.box(x*S,z*S,5.42*S,1.5*S,13.74*S,axis.yaw)
      }
      for (const [middle,width] of entries) {
        const [x,,z]=axis.at(middle,0,1.36)
        grid.box(x*S,z*S,(width+0.8)*S,2.72*S,6.43*S,axis.yaw,4.39*S)
        const [u,,v]=axis.at(middle,0,0.25)
        grid.box(u*S,v*S,(width+0.4)*S,0.59*S,4.49*S,axis.yaw)
      }
    }
  }
  for (const bridge of PLAZA_BRIDGES) {
    const {length,width,rails,deckAt,covered,split,yaw,at,lip} = bridge
    function solid(x,z,w,depth,top,base=0) {
      const [px,,pz] = at(x,0,z)
      grid.box(px*S,pz*S,w*S,depth*S,top*S,yaw,base*S)
    }
    // A shallow grade is divided into short prisms, within 4 cm of the
    // continuous mesh. Their tops never intrude above the walking envelope.
    const count=bridge.leg?Math.ceil(length/4):1
    for (let i=0;i<count;i++) {
      const a=i===0?-0.3:i*length/count
      const b=i===count-1?length+lip:(i+1)*length/count
      const deck=deckAt(b)
      solid((a+b)/2,0,b-a,width,deck,deck-1.45)
      const half=width/2
      for(const d of [-1,1]) solid((a+b)/2,d*(half+rails)/2,b-a,half-rails,deck+1.27,deck)
    }
    for(const [x,z] of bridge.piers) solid(x,z,0.92,0.92,deckAt(x)-1.12)
    const y=deckAt(0)
    if (covered) solid(length/2,0,length,width,y+4.15,y+3.47)
    if (split) solid(length/2,0,length-3,3.26,y+0.66,y)
  }
  // Only the low ends of the side stairs are on the street. Keep the
  // underside of the upper runs clear, with railings at both sides.
  for(const steps of EXPO_SIDE_STEPS) {
    for(const part of stairSegments(steps)) {
      const {start,end,top,low}=part
      const [x,,z]=steps.at((start+end)/2,0,0)
      grid.box(x*S,z*S,(end-start)*S,steps.width*S,top*S,steps.yaw,Math.max(0,low-0.84)*S)
    }
  }
}

// The side flights descend from the bend in each south bridge. Endpoints
// and incline are mapped. Four flights and individual tread widths are an
// approximation between them. Do not enable public access from these data.
export function stairSegments(s) {
  const out=[]
  const run=(s.length-s.width/2-3*1.7)/4
  for (let k=0;k<4;k++) {
    const start=s.width/2+(run+1.7)*k
    const top=s.height*(1-k/4), low=s.height*(1-(k+1)/4)
    out.push({start,end:start+run,top,low})
    if (k<3) out.push({start:start+run,end:start+run+1.7,top:low,low})
  }
  return out
}

export function plazaBridgeSupport(x,z,radius,maxFoot) {
  if (maxFoot<EXPO_LEVEL*S) return 0
  for(const b of PLAZA_BRIDGES) {
    const dx=x/S-b.a[0],dz=z/S-b.a[1],r=radius/S
    const u=b.u*dx+b.v*dz
    if (u< -r-0.3 || u>b.length+r+b.lip || Math.abs(b.u*dz-b.v*dx)>b.width/2+r) continue
    const h=b.deckAt(u)*S
    if (h<=maxFoot) return h
  }
  return 0
}
