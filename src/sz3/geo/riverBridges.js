// 1 u = 5 m. The terrain exporter only records a horizontal river/road
// intersection. Its legacy y=1 is a placeholder, not a surveyed elevation.
import {RIVERS,riverSpans,parapet} from '../../maps/streetGrid.js'
import {Y} from './surfaceLevels.js'
import {U_PER_METER as S} from './scale.js'

export {parapet}
const slices=4 // per half span
const minimum=14.5*S // at most 1.5% grade on the approach
const join=Y.curb+.015*S
const buried=Y.ground-.01*S

// At a skew crossing the far corner reaches shore later than the axis.
// Project both deck edges onto the local bank normal before burying the
// tip. This is a mesh/height adjustment only, never a wider water permit.
function approach(b){
  const water=RIVERS.find(r=>r.name===b.river)
  if(!water)return minimum
  let nearest=Infinity,run=0
  for(let i=1;i<water.pts.length;i++){
    const [x,z]=water.pts[i-1],dx=water.pts[i][0]-x,dz=water.pts[i][1]-z
    const len=Math.hypot(dx,dz)
    if(!len)continue
    const t=Math.min(1,Math.max(0,((b.x-x)*dx+(b.z-z)*dz)/(len*len)))
    const gap=Math.hypot(b.x-x-t*dx,b.z-z-t*dz)
    if(gap>=nearest)continue
    const along=Math.abs(b.s*dz-b.c*dx)/len,across=Math.abs(b.c*dz+b.s*dx)/len
    if(along<.45)continue // the map only generates crossings over 0.5 rad
    nearest=gap
    run=(water.width/2+gap+across*b.w/2)/along-b.len/2
  }
  return Math.max(minimum,run*(join-buried)/(join-Y.water-.02*S))
}

function profile(b){
  const half=b.len/2,step=half/slices,apron=approach(b)
  const sections=[]
  // Shallow vertical curve. Interpolate the very same chords as the mesh.
  for(let i=0;i<=slices;i++){
    sections.push({at:i*step,y:join+half*.0075*(1-(i/slices)**2)})
  }
  // Tuck the landward tip below the existing ground, not flush with a tile.
  sections.push({at:half+apron,y:buried})
  return {...b,half,step,apron,sections,bound:Math.hypot(half+apron,b.w/2)}
}

export const riverBridges=riverSpans.map(profile)

export function sectionHeight(b,along){
  const d=Math.abs(along)
  if(d>b.half+b.apron)return 0
  const i=Math.min(slices,Math.floor(d/b.step))
  const a=b.sections[i],c=b.sections[i+1]
  return a.y+(c.y-a.y)*((d-a.at)/(c.at-a.at))
}

export function bridgeHeightAt(x,z){
  for(const b of riverBridges){
    const dx=x-b.x,dz=z-b.z
    if(Math.abs(dx)>b.bound||Math.abs(dz)>b.bound)continue
    if(Math.abs(dx*b.c-dz*b.s)>b.w/2)continue
    const y=sectionHeight(b,dx*b.s+dz*b.c)
    if(y>Y.ground)return y
  }
  return 0
}

// Exclude only procedurally sampled street poles and trees touching the slab
// or the immediate drive-through space outside the ends of the parapets.
export function bridgeFixture(x,z,r){
  for(const b of riverBridges){
    const dx=x-b.x,dz=z-b.z
    if(Math.abs(dx)>b.bound||Math.abs(dz)>b.bound)continue
    const side=Math.abs(dx*b.c-dz*b.s),d=Math.abs(dx*b.s+dz*b.c)
    if(side<b.w/2+r && d<b.half+r)return true
    if(side<b.w/2-.5+r && d<b.half+2.5*S+r)return true
  }
  return false
}
