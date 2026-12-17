import {streetFloorAt} from '../geo/streetFloor.js'
import {Y} from '../geo/surfaceLevels.js'
import {paintedCrossings,BAR_WIDTH,BAR_LENGTH} from '../geo/crossingLayout.js'
import {crossingLegs} from './signalLayout.js'

// Crossing footways can be several centimetres above the base asphalt.
// Split only at height changes, keeping every horizontal endpoint identical
// to the stop segment consumed by the car. No extra material or draw pass.
function strip(add,x,z,yaw,width,length,at) {
  const dx=Math.sin(yaw), dz=Math.cos(yaw), n=Math.ceil(length/.09)
  let start=-length/2, height
  for (let i=0;i<=n;i++) {
    const t=length*(i/n-.5)
    const sample=t+length/(2*n)
    const h=i===n ? null : Math.max(Y.zebra,at(x+sample*dx,z+sample*dz)+.0018)
    if (h===height) continue
    if (i) {
      const mid=(start+t)*.5
      add(x+mid*dx,height,z+mid*dz,yaw,width,.001,t-start)
    }
    start=t
    height=h
  }
}

export function streetBars(add,legs=crossingLegs(),at=streetFloorAt) {
  for (const {x,z,dx,dz,yaw,span,count} of paintedCrossings(legs)) {
    for (let i=0;i<count;i++) {
      const t=span*(i/(count-1)-.5)
      add(x-dz*t,Y.zebra,z+dx*t,yaw,BAR_WIDTH,.001,BAR_LENGTH)
    }
  }
  for(const {stop} of legs){
    if (stop) strip(add,stop.x,stop.z,stop.yaw,.085,stop.length,at)
  }
}
