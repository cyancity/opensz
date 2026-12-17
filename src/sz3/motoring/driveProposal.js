import {trafficLanes} from '../avenue/mobileCollision.js'
import {trafficPose,TYPES} from '../avenue/trafficFlow.js'
import {halfLength,halfWidth,vehicleContact} from './vehicleFootprint.js'

// Street geometry is in u. The fleet, parked obstacles and the drivetrain
// all use metres. Convert only at the boundary with the crowd.
export function pedestrianSweep(v,origin,speed){
  const x=v.x/5,z=v.z/5,fromX=origin.x/5,fromZ=origin.z/5
  if((x-fromX)**2+(z-fromZ)**2>144)return null
  return {x,z,fromX,fromZ,fromYaw:origin.yaw,yaw:v.yaw,speed,
    halfWidth:halfWidth(v)/5,halfLength:halfLength(v)/5}
}

// The traffic solver runs once per render frame, after the driver's physics
// substeps. Sweep relative to the lane car from the start of that same frame.
// Never call its collision response as a probe: it also mutates the other car.
export function crossesTraffic(v,start,elapsed){
  const lanes=trafficLanes()
  if(!lanes||v.x===start.x&&v.z===start.z&&v.yaw===start.yaw)return false
  const reach=(halfWidth(v)+halfLength(v))/5
  const left=Math.min(start.x,v.x)/5-reach,right=Math.max(start.x,v.x)/5+reach
  const before={},after={},other={spec:{}},hit={}
  for(const {cars,dir,lane} of lanes){
    for(const c of cars){
      const travel=c.v*elapsed*dir
      const width=TYPES[c.kind].width*c.scale
      const pad=c.half+width/10
      if(Math.max(c.x,c.x+travel)<left-pad||Math.min(c.x,c.x+travel)>right+pad)continue
      trafficPose(c,dir,lane,before)
      trafficPose(c,dir,lane,after,c.x+travel)
      other.spec.width=width
      other.spec.length=c.half*10
      other.x=after.x*5
      other.z=after.z*5
      other.yaw=after.yaw
      const x=start.x+(after.x-before.x)*5,z=start.z+(after.z-before.z)*5
      if(vehicleContact(v,other,hit,x,z))return true
    }
  }
  return false
}

// Physics has integrated the input, including any parked-car bounce, but
// the substep hasn't been published. Restore the last accepted pose exactly.
export function brakeBeforeContact(v,origin){
  v.x=v._px=origin.x
  v.z=v._pz=origin.z
  v.yaw=v._pyaw=v.velYaw=origin.yaw
  v.vx=v.vz=v.speed=v.throttle=v.yawRate=0
  if(v.collided||v.pendingImpact>0){
    v.pendingImpact=0
    v.collided=false
    v.impact=origin.impact
  }
  v.autoBrake?.()
}
