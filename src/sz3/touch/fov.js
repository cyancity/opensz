import {wantsTouch} from './input.js'
const touch=wantsTouch()
export function responsiveFov(base,aspect,mobile=touch){
  if(!mobile&&aspect>=1.1)return base
  // Keep a wider horizontal cone on narrow screens, with a bounded vertical angle.
  const narrow=Math.min(1,Math.max(0,(1.24-aspect)/.8))
  const expansion=(mobile?6:0)+17*narrow*narrow*(3-2*narrow)
  return Math.max(base,Math.min(91,base+expansion))
}
