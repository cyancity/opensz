import {drive} from '../../drive/store.js'
import {trafficLanes} from '../avenue/mobileCollision.js'
import {trafficPose,TYPES} from '../avenue/trafficFlow.js'
import {crossingGap} from '../autopilot/clearanceTraffic.js'
import {halfLength,halfWidth} from './vehicleFootprint.js'
import {METERS_PER_U as M} from '../geo/scale.js'

// One active driver only. The broad phase retains references for at most
// 100 ms. Always read current car poses and speeds, even when stopped.
export function createTrafficProbe(){
  return {lanes:null,candidates:[],age:Infinity,pose:{},pool:[],flow:{motion:[]},v:{speed:0}}
}

function collect(q,lanes,x,z,range){
  q.age=0
  q.x=x;q.z=z;q.lanes=lanes
  if(!lanes){q.candidates.length=0;return}
  let n=0
  for(const row of lanes){
    const road=row.road
    if(road&&(road.west>x+range||road.east<x-range||road.zMin>z+range||road.zMax<z-range))continue
    for(const car of row.cars){
      if(Math.abs(car.x-x)>range)continue
      const candidate=q.candidates[n++]??={}
      candidate.car=car
      candidate.row=row
    }
  }
  q.candidates.length=n
}

// Quantities here are metres. Project the leading faces of both vehicles,
// including the width a turning bus exposes. A car clearing the path before
// we get there should not leave the accelerator latched off.
function leader(q,dx,dz,s,c,length,width,speed,turn=0){
  const ahead=dx*q.sn+dz*q.cs
  if(ahead<=0||ahead>q.range+length)return
  const side=dx*q.cs-dz*q.sn
  const dot=s*q.sn+c*q.cs,across=s*q.cs-c*q.sn
  const depth=length*Math.abs(dot)+width*Math.abs(across)
  const limit=q.width+width*Math.abs(dot)+length*Math.abs(across)
  const gap=ahead-depth-q.nose
  const along=speed*dot,lateral=speed*across
  const time=Math.min(2,Math.max(0,gap)/Math.max(1,q.speed-along))
  // Look a short way into the driver's own turn. Never project a brief
  // steering input across multiple lanes all the way to the horizon.
  const distance=Math.min(Math.max(0,ahead-depth),q.speed*1.2)
  const bend=.5*distance*Math.max(-.6,Math.min(.6,q.curve*distance))
  if(Math.abs(side)>limit&&Math.abs(side-bend)>limit){
    // Large-angle cross traffic is handled by the two-body sweep below.
    if(Math.abs(across)>=.4||Math.abs(side+lateral*time-bend)>limit)return
    // On an avenue bend the tangent of a neighbouring lane can point
    // across ours. Do not treat that extrapolation as a merge beyond the
    // two-second window. Keep the buffer and the full lookahead for actual
    // lateral manoeuvres, including bus bays and explicit lane changes.
    if(!turn&&gap>2*Math.max(1,q.speed-along)+1.55)return
  }else if(Math.abs(lateral)>.5&&side*lateral>=0&&
    Math.abs(side+lateral*Math.max(0,time-.3)-bend)>limit&&gap>2)return
  // Reserve standstill space. Moving leaders get only their own emergency
  // stopping distance as credit, never permission to close a zero gap.
  const free=gap-1.55
  const budget=free>0&&along>0?free+Math.min(free,along*along/16):free
  if(budget<q.best){
    q.best=budget
    q.followSpeed=dot>.65?Math.max(0,along):0
  }
}

function level(v,y){
  return !Number.isFinite(y)||!Number.isFinite(v.groundY)||Math.abs(y-v.groundY)<=.45
}

// The caller combines the returned braking budget (m) with the red light
// and pedestrian budgets. No route is selected, no steering is taken over.
export function trafficGap(q,v,dt,range){
  q.followSpeed=0
  q.best=Infinity
  if(v.speed<0)return Infinity
  const lanes=trafficLanes()
  const x=v.x/M,z=v.z/M
  q.age+=dt
  // Two seconds of cross traffic, a bus corner and one refresh interval.
  const radius=(Math.max(range,36)+10)/M
  if(lanes!==q.lanes||q.age>=.1||Math.abs(q.x-x)+Math.abs(q.z-z)>1)
    collect(q,lanes,x,z,radius)
  q.speed=v.speed
  q.sn=Math.sin(v.yaw);q.cs=Math.cos(v.yaw)
  q.curve=v.speed>2?(v.yawRate||0)/v.speed:0
  q.range=range
  q.nose=halfLength(v)
  q.width=halfWidth(v)+.12
  for(const p of drive.vehicles){
    // A parking exclusion volume without a vehicle kind is not a driver.
    if(p===v||(p.kind!=='car'&&p.kind!=='moto')||!level(v,p.groundY))continue
    leader(q,p.x-v.x,p.z-v.z,Math.sin(p.yaw),Math.cos(p.yaw),halfLength(p),halfWidth(p),0)
  }
  const motion=q.flow.motion
  motion.length=0
  for(const {car,row} of q.candidates){
    if(Math.abs(car.x-x)>radius||!level(v,car.groundY??car.road?.groundY??row.road?.groundY))continue
    const p=trafficPose(car,row.dir,row.lane,q.pose)
    if(Math.abs(p.z-z)>radius)continue
    const s=Math.sin(p.yaw),c=Math.cos(p.yaw)
    const speed=car.v/Math.max(.1,Math.abs(s))
    const width=TYPES[car.kind].width*car.scale/2
    leader(q,(p.x-x)*M,(p.z-z)*M,s,c,car.half*M,width,speed*M,car.turn||car.kind==='bus')
    if(!(speed>0)||Math.abs(s*q.cs-c*q.sn)<.4)continue
    const m=q.pool[motion.length]??={}
    m.x=p.x;m.z=p.z;m.sn=s;m.cs=c;m.w=width/M;m.h=car.half;m.speed=speed
    motion.push(m)
  }
  if(motion.length){
    // Reuse the route driver's four-axis crossing test in street units.
    // A small launch speed also checks a moving crossing from standstill.
    q.v.speed=Math.max(2.2,v.speed)
    q.trafficR=q.width/M;q.reach=q.nose/M
    q.limit=(range+q.nose)/M
    const cross=crossingGap(q,x,z,q.sn,q.cs,range/M,0)*M-1.55
    if(cross<q.best){q.best=cross;q.followSpeed=0}
  }
  return q.best
}
