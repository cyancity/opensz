import {crossingLegs} from '../../avenue/signalLayout.js'
import {arms,armPoint,crossings,crossingDepth} from '../../geo/CoreStreets/layout.js'

// An offset street marking may extend past the road mask. Reserve the
// actual painted stripes and the curb approach, not only the carriageway.
// Segments are in street units; the central Fuhua surveys are in metres.
const grid=new Map()
const cell=n=>Math.floor(n/8)
const key=(a,b)=>a*4096+b
function keepClear(x,z,u,v,r){
  const dx=u-x,dz=v-z,inv=1/(dx*dx+dz*dz||1)
  const line={x,z,dx,dz,inv,r2:r*r}
  const right=cell(Math.max(x,u)+r),bottom=cell(Math.max(z,v)+r)
  for(let a=cell(Math.min(x,u)-r);a<=right;a++){
    for(let b=cell(Math.min(z,v)-r);b<=bottom;b++){
      const k=key(a,b)
      if(!grid.has(k))grid.set(k,[])
      grid.get(k).push(line)
    }
  }
}

for(const {x,z,dx,dz,span} of crossingLegs()){
  const a=dz*span*.5,b=dx*span*.5
  keepClear(x-a,z+b,x+a,z-b,.63)
}
for(const {points} of crossings)for(let i=1;i<points.length;i++){
  const [x,z]=points[i-1],[u,v]=points[i]
  keepClear(x/5,z/5,u/5,v/5,.7)
}
for(const d of [-1,1])for(const j of arms(d)){
  const s=crossingDepth(j,d)
  const [x,z]=armPoint(j,d,s,-j.half),[u,v]=armPoint(j,d,s,j.half)
  keepClear(x/5,z/5,u/5,v/5,.55)
}

export function onCrossing(x,z){
  const lines=grid.get(key(cell(x),cell(z)))
  if(!lines)return false
  for(let i=0;i<lines.length;i++){
    const l=lines[i],a=x-l.x,b=z-l.z
    const t=Math.max(0,Math.min(1,(a*l.dx+b*l.dz)*l.inv))
    if((a-t*l.dx)**2+(b-t*l.dz)**2<l.r2)return true
  }
  return false
}
