import {eyeLevel} from '../avatar/appearance.js'
import {postcards} from '../postcard/runtime.js'
import {framePortrait} from '../portrait.js'

const tilt=.14

// Fit the neutral view only. Preserve the full angle of a manual drag.
export function photoOrbit(lens,portrait,dt,aspect,fov,head,eye,standing){
  if(!lens)return {distance:framePortrait(portrait,dt,aspect),anchor:head-.008,angle:portrait.pitch}
  const angle=tilt-lens.pitch
  // Landmark guides assume the original face orbit, including its reach.
  if(!standing||lens.guest||lens.pair||postcards.getState().active){
    return {distance:.53,anchor:head-.064,angle}
  }

  const height=eye*180/eyeLevel
  const hair=height*1.045,forehead=height*.065,toe=height*.12
  // The shutter moves to the right in short landscape viewfinders (hands.css).
  const pixels=globalThis.window?.innerHeight
  const side=aspect>1&&(pixels?pixels<=560:aspect>=2)
  const top=side?.17:aspect<1?.14:.11
  const bottom=side?.085:aspect<1?.17:.16
  const half=Math.tan(fov*Math.PI/360)
  // Intersect the upper and lower framing rays at the lens. Shoe tips
  // project closer to the camera than the crown, especially in portrait.
  const up=Math.tan(Math.atan((1-2*top)*half)-tilt)
  const down=Math.tan(Math.atan((1-2*bottom)*half)+tilt)
  const radius=(hair+forehead*up+toe*down)/(up+down)
  const pivot=(radius-toe)*down-radius*Math.tan(tilt)
  // Allow shoulder room on unusually narrow screens.
  const distance=Math.max(radius/Math.cos(tilt),height*(.21/(aspect*half)+.12))
  // A lower pivot must not put the lens under the pavement on an upward drag.
  const anchor=head-eye+Math.max(pivot,.02-distance*Math.sin(angle))
  return {distance,anchor,angle}
}
