// Shenzhen Stock Exchange, local metres. Dimensions and measurement
// conventions are documented in docs/look/exchange/README.md.
import { plazaAxis } from './metricAxis.js'

export const ATRIUM_M=17
export const CANTILEVER_EW_M=36
export const CANTILEVER_NS_M=22

// Derive the rotation and midpoint from the four corners of the upper
// tower. WGS84 export rounds opposite sides separately. Avoid averaging in
// the duplicate closing vertex, which would move the midpoint by >5 m.
export function exchangeAxes(ring) {
  const corners=ring.slice(0,4)
  const [x,z]=[0,1].map(i=>corners.reduce((sum,p)=>sum+p[i]/4,0))
  const edges=corners.map(([x,z],i)=>{
    const [u,v]=corners[(i+1)%4]
    return [u-x,v-z]
  })
  const east=edges.find(([u,v])=>u>Math.abs(v))
  const axis=plazaAxis([x,z],[x+east[0],z+east[1]])
  const half=direction=>edges.reduce((sum,[dx,dz])=>
    sum+Math.abs(direction?dx*axis.u+dz*axis.v:dz*axis.u-dx*axis.v),0)/4
  return {...axis,halfWidth:half(true),halfDepth:half(false)}
}

export function exchangeCanopyRing(tower) {
  const {at,halfWidth,halfDepth}=exchangeAxes(tower)
  // East and west cantilevers are measured from the OUTER braced tube
  // around the atria, not directly from the tower perimeter.
  const w=halfWidth+ATRIUM_M+CANTILEVER_EW_M,d=halfDepth+CANTILEVER_NS_M
  return [[-w,-d],[w,-d],[w,d],[-w,d],[-w,-d]].map(([u,v])=>{
    const [x,,z]=at(u,0,v)
    return [x,z]
  })
}
