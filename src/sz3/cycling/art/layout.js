import {Quaternion, Vector3} from 'three'

// Centimetres in the unscaled bicycle. Rider left is +X, forward is +Z.
export const cm=1/500, radius=33, rear=-55, front=53, stem=45
export const seatY=78, seatZ=-19, crankY=29, crankZ=-7, crankR=16
export const gripX=24, gripY=103, gripZ=31, pedalX=13, deck=1.4
const X=new Vector3(1,0,0), Z=new Vector3(0,0,1)
const pitch=new Quaternion()

// Roll around the tyre contact line. Pitch around the rear axle so a
// wheelie never lifts the rear tyre or pushes it through the surface.
export function attitude(q,offset,{lean=0,lift=0}){
  q.setFromAxisAngle(Z,lean)
  offset.set(0,radius,rear).applyQuaternion(q)
  q.multiply(pitch.setFromAxisAngle(X,-lift))
  offset.sub(pivot.set(0,radius,rear).applyQuaternion(q))
}
const pivot=new Vector3()

export function pedalPoint(out,side,angle){
  return out.set(side*pedalX,crankY-side*crankR*Math.cos(angle),crankZ-side*crankR*Math.sin(angle))
}

export function gripPoint(out,side,turn){
  const x=side*gripX,z=gripZ-stem,c=Math.cos(turn),s=Math.sin(turn)
  return out.set(x*c-z*s,gripY,stem+z*c+x*s)
}
