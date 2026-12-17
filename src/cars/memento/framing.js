import {Vector3} from 'three'
import {gardens,guide} from '../terrace.js'

const limit=(v,a,b)=>Math.min(b,Math.max(a,v))
const radians=Math.PI/180
export const seated=s=>s.pose===6
export const crown=s=>s.height*.01-(seated(s)?Math.max(.13,s.height*.0053-.61):0)

// Metres, +Z is the front of an avatar. Keep the camera looking across both
// people instead of stacking one behind the other. Do not touch either pose.
function bearing(a,b){
  if(!b)return a.yaw
  const base=Math.atan2(b.x-a.x,b.z-a.z)+Math.PI/2
  const facing=Math.cos(a.yaw-base)+Math.cos(b.yaw-base)
  return facing<0?base+Math.PI:base
}
function blocked(u,v,o,r){
  const dx=v.x-u.x,dz=v.z-u.z
  const t=limit(((o.x-u.x)*dx+(o.z-u.z)*dz)/(dx*dx+dz*dz||1),0,1)
  return Math.hypot(u.x+t*dx-o.x,u.z+t*dz-o.z)<r
}
function rank(point,subjects){
  let cost=0
  for(const actor of subjects){
    if(blocked(actor,point,guide,1.58))cost+=7
    for(const [i,[x,z,w]] of gardens.entries()){
      if(i!==1&&blocked(actor,point,{x:x+w*(i===0?-.31:.32),z},.28))cost+=5
    }
    if(blocked(actor,point,{x:15.72,z:-6.32},4.9))cost+=8
    if(seated(actor)&&Math.cos(actor.yaw-Math.atan2(point.x-actor.x,point.z-actor.z))<.05)cost+=6
  }
  return cost
}

export function tripod(subjects,aspect,orbit=0){
  const [a,b]=subjects
  if(!a||subjects.length>2||!Number.isFinite(aspect)||aspect<=0)return null
  const width=(b?Math.hypot(b.x-a.x,b.z-a.z):0)+1.35
  const height=Math.max(...subjects.map(crown))
  const x=b?(a.x+b.x)/2:a.x,z=b?(a.z+b.z)/2:a.z
  const y=height*.53
  const desired=Math.max((height+.27)/.79,width/(aspect*.80))
  const fov=limit(2*Math.atan(desired/10)/radians,37,73)
  const distance=desired*.5/Math.tan(fov*.5*radians)
  const base=bearing(a,b)+limit(orbit,b?-.53:-Math.PI,b?.53:Math.PI)
  let best,score=Infinity
  for(const offset of (b?[0,Math.PI,.24,-.24,Math.PI+.24,Math.PI-.24]:[0,.43,-.43,.88,-.88,Math.PI])){
    const yaw=base+offset
    const point={x:x+Math.sin(yaw)*distance,y:height*.90+.09,z:z+Math.cos(yaw)*distance}
    const cost=rank(point,subjects)+Math.abs(offset)*.5
    if(cost<score){score=cost;best={point,target:{x,y,z},fov}}
    if(!cost)break
  }
  return best
}

export function aim(camera,placement){
  if(!placement)return false
  const {point,target,fov}=placement
  camera.position.copy(point)
  camera.fov=fov
  camera.near=.08
  camera.lookAt(target.x,target.y,target.z)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  return true
}

// Validate the actual camera each time, including after an orientation
// change. This is a framing check, not a claim about the final pixel count.
export function inside(camera,subject){
  const v=new Vector3(),side=new Vector3().setFromMatrixColumn(camera.matrixWorld,0)
  for(const y of [.025,crown(subject)+.09]){
    for(const sign of [-1,1]){
      v.set(subject.x,subject.y+y,subject.z).addScaledVector(side,.34*sign).project(camera)
      if(!(Math.abs(v.x)<.99&&Math.abs(v.y)<.99&&v.z>=-1&&v.z<=1))return false
    }
  }
  return true
}

export function cameraBackup(){
  let current=null,near=0,fov=0
  const position=new Vector3()
  let quaternion
  function restore(){
    if(!current)return
    current.position.copy(position)
    current.quaternion.copy(quaternion)
    current.near=near
    current.fov=fov
    current.updateProjectionMatrix()
    current.updateMatrixWorld(true)
    current=null
  }
  return {restore,save(camera){
    restore()
    current=camera
    position.copy(camera.position)
    quaternion??=camera.quaternion.clone()
    quaternion.copy(camera.quaternion)
    near=camera.near;fov=camera.fov
  }}
}
