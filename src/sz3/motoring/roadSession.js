import {p0Sample} from '../qualityProbe/samples.js'
import {resolveVehicle} from '../collision/vehicleContact.js'
import {hitPedestrians,nearestPedestrian,wouldHitPedestrian} from '../avatar/crowdMotion.js'
import {makeRoadJudge} from '../roadRules/sensor.js'
import {curbContact,markPedestrian,watchDeparture} from './incidents.js'
import {brakeBeforeContact,crossesTraffic,pedestrianSweep} from './driveProposal.js'

// One sampler follows the current driver, never the set of parked vehicles.
// Route and collision detection stay independent of React and disk storage.
export function roadSession(hitPlayer,recordOffense){
  let vehicle=null,judge=null,result=null
  let frame=null,impact=0
  const details={}
  function select(v){
    if(v===vehicle)return
    if(vehicle){
      vehicle.controls=null
      vehicle.paused=false
      vehicle.incident=null
      vehicle.kerb=null
    }
    vehicle=v
    frame=null
    impact=0
    if(v&&!judge)judge=makeRoadJudge()
    judge?.reset()
    result=null
  }
  // useDriver calls this before integration, once per render frame. Traffic
  // may have pushed the car since the last accepted road step (even without
  // damage). Start from that resolved position, never sweep the push again.
  function switchTo(v){
    const same=v===vehicle
    select(v)
    if(!v)return
    impact=v.impact||0
    if(same){
      v._px=v.x;v._pz=v.z;v._pyaw=v.yaw
    }
    frame={elapsed:0}
  }
  function advance(v,dt,state,time){
    select(v)
    if(!v||v.paused)return
    const origin={x:v._px??v.x,z:v._pz??v.z,yaw:v._pyaw??v.yaw,impact}
    if(frame){
      if(frame.elapsed===0)Object.assign(frame,origin)
      frame.elapsed+=dt
    }
    const prevX=origin.x/5,prevZ=origin.z/5
    const speed=v.speed,speedKmh=Math.round(Math.abs(speed)*3.6)
    const auto=v.autoDriving,proposedX=v.x,proposedZ=v.z
    let body
    if(auto){
      body=pedestrianSweep(v,origin,speed)
      if(v.collided||v.pendingImpact>0||body&&(
        wouldHitPedestrian(body)||crossesTraffic(v,frame??origin,frame?.elapsed??dt))){
        brakeBeforeContact(v,origin)
        return
      }
    }else if(v.pendingImpact>0){
      hitPlayer({driving:true,kind:'parked',speed:v.pendingImpact})
      v.pendingImpact=0
    }
    // resolveVehicle writes back the pose, rebound, planting and impact.
    // Keep all its speculative writes private until the road judge agrees.
    const next=auto?{kind:v.kind,spec:v.spec,x:v.x,z:v.z,yaw:v.yaw,vx:v.vx,vz:v.vz,speed,
      _px:origin.x,_pz:origin.z,_pyaw:origin.yaw,_planting:v._planting,_curb:v._curb}:v
    const collision=resolveVehicle(next,dt,details)
    const corrected=Math.abs(next.x-proposedX)+Math.abs(next.z-proposedZ)>1e-8
    if(auto){
      if(details.kind||collision>0||corrected){
        brakeBeforeContact(v,origin)
        return
      }
    }else if(collision>.8){
      details.driving=true
      details.speed=collision
      hitPlayer(details)
    }
    const x=next.x/5,z=next.z/5
    const nearPeople=!!v.drifting&&!!nearestPedestrian(x,z,3.2)
    const sample=judge.step({x,z,prevX,prevZ,yaw:next.yaw,speed,dt,day:state.day,minute:state.minute,
      kind:next.kind,spec:next.spec,prevYaw:origin.yaw,now:time,drift:v.drifting,nearPeople})
    // Last line of defence between sensor updates. A proposed move across
    // a stop line or kerb is rejected, never committed as a driver action.
    if(auto&&(sample.barrier||sample.events.length)){
      brakeBeforeContact(v,origin)
      judge.reset()
      return
    }
    if(auto){
      v._px=v.x;v._pz=v.z;v._pyaw=v.yaw
      v._planting=next._planting;v._curb=next._curb
    }
    impact=v.impact||0
    result=sample
    v.limitKmh=result.limitKmh
    const edge=v.kerb
    if(edge&&((x-edge.x)*edge.nx+(z-edge.z)*edge.nz>.16||
      (x-edge.x)**2+(z-edge.z)**2>1))v.kerb=null
    if(result.barrier){
      if(result.barrier.yaw!=null){
        v._pyaw=v.yaw=result.barrier.yaw
        v.yawRate=0
      }
      const normal=curbContact(v,result.barrier)
      if(!v.kerb&&normal>.8)hitPlayer({...result.barrier,driving:true,speed:normal,kind:'curb'})
      v.kerb=result.barrier
    }
    // A start-in-solid recovery translates both ends without an impact.
    // Count only the driver's travel, never the extra depenetration distance.
    // Slides and curb stops instead use the clipped endpoint.
    if(!auto){
      const recovered=corrected&&!details.kind&&!result.barrier
      const end=recovered?{x:proposedX,z:proposedZ,yaw:v.yaw,spec:v.spec,kind:v.kind}:v
      body=pedestrianSweep(end,origin,speed)
    }
    // Accepted sweeps also release old latches after separation.
    const people=body&&hitPedestrians(body)
    if(people?.length){
      hitPlayer({kind:'pedestrian',driving:true,speed:Math.abs(speed)})
      if(import.meta.env?.DEV)p0Sample?.contact()
      markPedestrian(v)
      for(const person of people)recordOffense('pedestrian',{speedKmh})
    }else if(watchDeparture(v,dt)){
      recordOffense('flee',{speedKmh})
    }else for(const kind of result.events){
      recordOffense(kind,{speedKmh,limitKmh:result.limitKmh,blocked:!!result.barrier})
    }
  }
  return {switchTo,advance,get sample(){return result}}
}
