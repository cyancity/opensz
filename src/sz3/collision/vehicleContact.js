import {bodyClear,onPlanting,scanBody,sweepBody,vehicleHull} from './vehicleHull.js'
import {streetTerrain} from '../../maps/streetGrid.js'
import {expoGround} from '../geo/centralPlazaLayout.js'
const hit={shape:null,nx:0,nz:0},slide={},soft={},nearby=[]
const land=(x,z)=>streetTerrain(x,z)&&expoGround(x,z)<=.001
const open=(x,z,s,c,hull)=>land(x,z)&&bodyClear(nearby,hull,x,z,s,c)
// Start at 1 mm. The old first ring (20 cm) can skip a narrow free lane.
const recovery=[.0002,.0005,.001,.002,.004,.008,.016,.024,.032,
  ...Array.from({length:16},(_,i)=>(i+1)*.04)]
// Prefer the four body axes to avoid a sideways nudge when backing off a wall.
const directions=[0,8,4,12,2,6,10,14,1,3,5,7,9,11,13].map(i=>i*Math.PI/8)
// Positions are in game units until the final writeback. Keep the last *pose*
// including heading. Restoring position alone can leave a rotated nose in a pole.
export function resolveVehicle(v,dt,details){
  if(details)details.kind=null
  const bike=v.kind==='moto',hull=vehicleHull(v)
  let x=v.x/5,z=v.z/5,px=v._px/5,pz=v._pz/5
  const prev=v._pyaw??v.yaw,ps=Math.sin(prev),pc=Math.cos(prev)
  let s=Math.sin(v.yaw),c=Math.cos(v.yaw),impact=0
  const travel=Math.hypot(x-px,z-pz)
  scanBody(nearby,hull,px,pz,travel)
  // roadSession also probes with a copy lacking autoDriving. It rejects any
  // reported contact, even below the threshold for a bump or between frames.
  const crossing=(v.autoDriving||details) &&
    sweepBody(nearby,hull,px,pz,prev,x,z,v.yaw,soft,true)<1
  if(v.autoDriving && (crossing || onPlanting(nearby,x,z,s,c,bike))){
    if(details)Object.assign(details,{kind:'curb',x:px,z:pz,nx:0,nz:0})
    v.x=v._px;v.z=v._pz;v.yaw=prev
    v.vx=v.vz=v.speed=v.yawRate=0
    return 0
  }
  if(!open(px,pz,ps,pc,hull)){
    // A parked vehicle, angle change or traffic solver may start in overlap.
    // Recover to the nearest free point, keeping the same side of the road.
    scanBody(nearby,hull,px,pz,travel+.64)
    outer:for(const r of recovery)for(const angle of directions){
      const a=prev+angle,dx=Math.sin(a)*r,dz=Math.cos(a)*r
      if(open(px+dx,pz+dz,ps,pc,hull)){
        px+=dx;pz+=dz;x+=dx;z+=dz
        break outer
      }
    }
  }
  let t=sweepBody(nearby,hull,px,pz,prev,x,z,v.yaw,hit)
  let nx=hit.nx,nz=hit.nz
  if(t<1&&details){
    details.kind=hit.shape.impactKind||(hit.shape.r?'pole':'wall')
    details.x=hit.x;details.z=hit.z
    details.nx=nx;details.nz=nz
  }
  if(t<1||!open(x,z,s,c,hull)){
    const dx=x-px,dz=z-pz
    if(t===1){
      t=0
      const d=Math.max(1e-9,Math.hypot(dx,dz))
      nx=-dx/d;nz=-dz/d
    }
    // Project the remaining movement along the wall. Re-test the entire body
    // including both ends before accepting the slide.
    const into=Math.min(0,dx*nx+dz*nz)
    const approach=Math.max(0,-(v.vx*nx+v.vz*nz))
    // Never push farther back than the starting plane: in a close-fitting
    // gap even 5 mm of separation can hit the opposite wall and cancel a slide.
    const correction=Math.min(-into,.001-into*(1-t))
    const tx=x+nx*correction,tz=z+nz*correction
    if(open(tx,tz,s,c,hull)&&sweepBody(nearby,hull,px,pz,prev,tx,tz,v.yaw,slide)===1){x=tx;z=tz}
    else{
      v.yaw=prev;v.yawRate=0;s=ps;c=pc
      if(open(tx,tz,s,c,hull)&&sweepBody(nearby,hull,px,pz,prev,tx,tz,prev,slide)===1){x=tx;z=tz}
      else{x=px;z=pz}
    }
    // 低速挪车只消去法向穿透，重撞沿法线回弹，切向仍可沿墙离开。
    const impulse=approach+Math.min(3.6,Math.max(0,approach-1.8)*.21)
    v.vx+=nx*impulse;v.vz+=nz*impulse
    if(details&&!details.kind)Object.assign(details,{kind:'wall',x,z,nx,nz})
    v.speed=v.vx*Math.sin(v.yaw)+v.vz*Math.cos(v.yaw)
    if(approach>.8){
      impact=approach
      v.collided=true
      v.impact=Math.max(v.impact||0,Math.min(.8,approach/16))
    }
  }
  const foliage=onPlanting(nearby,x,z,s,c,bike)
  if(details&&!details.kind&&(crossing||foliage)){
    Object.assign(details,{kind:'curb',x,z,nx:0,nz:0})
  }
  if(foliage&&!v._planting&&t===1){
    const speed=Math.abs(v.speed),excess=speed-1.1
    if(excess>0){
      // 挪车越缘时逐渐接入阻力，避免在绿篱分段边界反复损失 18% 车速。
      const load=Math.min(1,excess/2),retain=1-.18*load
      v.impact=Math.max(v.impact||0,Math.min(.32,speed*.017*load))
      // 轮胎刚压上时的冲击按超出蠕行的速度计，沿用高速上限，避免被轻阻力再次削弱。
      impact=Math.max(impact,Math.min(excess,speed*.63))
      v.speed*=retain;v.vx*=retain;v.vz*=retain
    }
  }
  v._planting=foliage
  v._curb=(v._curb||0)+((foliage?.036:0)-(v._curb||0))*(1-Math.exp(-16*Math.min(dt,.05)))
  v._px=v.x=x*5;v._pz=v.z=z*5;v._pyaw=v.yaw
  return impact
}
