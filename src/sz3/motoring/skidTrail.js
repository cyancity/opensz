import {MAX_DRIVE_FRAME} from '../../drive/physics.js'
import {RISE,makeSegments,segmentWheel,padWheel} from './skidSegments.js'
import {makeSmoke,sampleSmoke} from './tyreSmoke.js'
export {firstPuff,SMOKE_LIFE} from './tyreSmoke.js'

// One slot contains both tyres. Extra cuts draw from a bounded burst:
// in any 60 seconds at most 48 * 60 + 128 slots can be spent.
export const PRINT_LIFE=60
const HZ=48,BURST=128,COUNT=HZ*PRINT_LIFE+BURST+4,S=.2
export function createTrailClock(){return {now:0}}
export function stepTrailClock(clock,dt,paused=false){
  if(!paused&&Number.isFinite(dt)&&dt>0)clock.now+=Math.min(dt,.5)
  return clock.now
}
// Accept consecutive samples down to 2 Hz with a little frame jitter.
// Longer unobserved intervals are discontinuities, even at plausible speed.
const MAX_GAP=.51
const axle=[{lx:-.77,lz:-1.34},{lx:.77,lz:-1.34}]
const clamp=t=>Math.min(1,Math.max(0,t))
const tyre=()=>({x:0,z:0,y:0,dx:0,dz:0,power:0})
export function makeTrails(){
  const index=new Uint16Array(COUNT*12*2)
  for(let i=0;i<COUNT*2;i++){
    const n=i*4,j=i*6
    index[j]=n;index[j+1]=n+1;index[j+2]=n+2
    index[j+3]=n+2;index[j+4]=n+1;index[j+5]=n+3
  }
  // Repeat only the immutable indices. A wrapped ring can then be drawn
  // in chronological order with a single range and no per-frame copies.
  index.set(index.subarray(0,COUNT*12),COUNT*12)
  return {
    ...makeSmoke(),index,positions:new Float32Array(COUNT*8*3),params:new Float32Array(COUNT*8*3),
    births:new Float64Array(COUNT),left:tyre(),right:tyre(),pairs:0,next:0,
    segments:makeSegments(),prevLeft:tyre(),prevRight:tyre(),written:0,
    credit:BURST,refill:0,cost:1,yaw:0,speed:0,vx:0,vz:0,
    car:null,x:0,z:0,stamp:-Infinity,power:0,dirty:-1,last:-Infinity,
  }
}
export function oldest(t){return (t.next+COUNT-t.pairs)%COUNT}
export function trailStatus(t,now){
  return {pairs:t.pairs,smoke:t.smoke,age:t.pairs?now-t.births[oldest(t)]:0,
    latest:t.pairs?now-t.last:0}
}
function trim(t,now){
  while(t.pairs&&now-t.births[oldest(t)]>=PRINT_LIFE)t.pairs--
  if(!t.pairs)t.next=0
}

function wheel(w,x,z,local,cs,sn,width,power,floor,ground){
  w.x=Math.fround((x+cs*local.lx+sn*local.lz)*S)
  w.z=Math.fround((z-sn*local.lx+cs*local.lz)*S)
  w.y=(floor?.(w.x,w.z)??ground??.061)+RISE
  w.dx=cs*width;w.dz=-sn*width;w.power=power
}

function ribbon(t,now,limit,floor){
  const left=segmentWheel(t,t.prevLeft,t.left,0,limit,now,floor)
  const right=segmentWheel(t,t.prevRight,t.right,12,limit,now,floor)
  const count=Math.max(left,right)
  if(left<count)padWheel(t,t.left,0,left,count,now)
  if(right<count)padWheel(t,t.right,12,right,count,now)
  for(let i=0;i<count;i++){
    t.births[t.next]=now
    t.next=(t.next+1)%COUNT
  }
  t.written+=count;t.pairs+=count
  t.credit-=count
}

// Long render frames advance only MAX_DRIVE_FRAME of physics. Reject jumps
// even within the distance envelope if the motion disagrees with velocity.
function continuous(t,v,elapsed,dist,turn){
  if(t.car!==v||elapsed<=0||elapsed>MAX_GAP)return false
  const dt=Math.min(elapsed,MAX_DRIVE_FRAME)
  if(Math.abs(turn)>.12+3*dt)return false
  const speed=Math.max(Math.abs(v.speed),Math.abs(t.speed))
  if(dist>(.4+(speed+2)*dt)**2)return false
  if(elapsed>.075&&t.vx*t.vx+t.vz*t.vz>1&&v.vx*v.vx+v.vz*v.vz>1){
    if((v.vx-t.vx)**2+(v.vz-t.vz)**2>(.5+32*dt)**2)return false
    const dx=v.x-t.x-(t.vx+v.vx)*.5*dt,dz=v.z-t.z-(t.vz+v.vz)*.5*dt
    if(dx*dx+dz*dz>.65**2)return false
  }
  return true
}

// Reconstruct short sections between accepted poses. Interpolate only the
// observed motion, including the rear axle rotating around the car centre.
function draw(t,v,now,floor,steps,turn,power){
  const dt=Math.min(now-t.stamp,MAX_DRIVE_FRAME)
  const curve=steps>1&&t.vx*t.vx+t.vz*t.vz>1&&v.vx*v.vx+v.vz*v.vz>1
  const rear=v.rearWheelWorld?.length===2?v.rearWheelWorld:axle
  const width=Math.max(.105,Math.min(.157,(v.spec?.width||1.87)*.071))*S
  for(let i=1;i<=steps;i++){
    const u=i/steps,final=i===steps
    const yaw=final?v.yaw:t.yaw+turn*u,cs=Math.cos(yaw),sn=Math.sin(yaw)
    let x=final?v.x:t.x+(v.x-t.x)*u,z=final?v.z:t.z+(v.z-t.z)*u
    if(curve&&!final){
      // Bend the chord using the measured change in travel velocity, not
      // the nose direction. In a slide those directions differ markedly.
      const k=dt*u*(1-u)*.5
      x+=(t.vx-v.vx)*k
      z+=(t.vz-v.vz)*k
    }
    const strength=final?power:t.power+(power-t.power)*u
    const left=t.prevLeft,right=t.prevRight
    t.prevLeft=t.left;t.prevRight=t.right;t.left=left;t.right=right
    wheel(left,x,z,rear[0],cs,sn,width,strength,floor,v.groundY)
    wheel(right,x,z,rear[1],cs,sn,width,strength,floor,v.groundY)
    if(t.dirty>=0){
      const limit=Math.min(16,Math.floor(t.credit+1e-7)-(steps-i))
      ribbon(t,now,limit,floor)
    }
  }
}

// No per-frame allocations. Existing marks keep ageing in foreground time.
export function sampleTrails(t,v,now,quality=2,floor,wallMs=now*1000){
  t.dirty=-1;t.written=0
  trim(t,now)
  sampleRubber(t,v,now,floor)
  sampleSmoke(t,v,now,quality,floor,continuous,axle,wallMs)
}

function sampleRubber(t,v,now,floor){
  if(!v?.driving||v.paused||v.kind==='moto'||v.condition<=0||Math.abs(v.y||0)>.11||
    !(v.skidIntensity>.055)||!(Math.abs(v.speed)>1.55)){
    t.car=null
    return
  }
  const elapsed=now-t.stamp,dist=(v.x-t.x)**2+(v.z-t.z)**2
  const turn=Math.atan2(Math.sin(v.yaw-t.yaw),Math.cos(v.yaw-t.yaw))
  const join=continuous(t,v,elapsed,dist,turn)
  t.credit=Math.min(BURST,t.credit+Math.max(0,now-t.refill)*HZ)
  t.refill=now
  const available=Math.floor(t.credit+1e-7)
  // When a wheel follows a kerb for seconds, save enough slots to draw
  // both banks at the next sample instead of starving the second bank.
  const ready=available>=t.cost||elapsed>=MAX_DRIVE_FRAME&&available>0
  const emit=join&&now-t.last>=1/HZ-1e-7&&dist>=.17**2&&ready
  if(join&&!emit&&elapsed<MAX_DRIVE_FRAME)return
  const power=clamp(v.skidIntensity)*(v.drifting?1:.86)
  const steps=emit&&elapsed>.075?Math.min(available,Math.ceil(Math.min(elapsed,MAX_DRIVE_FRAME)/.045)):1
  if(emit)t.dirty=t.next
  draw(t,v,now,floor,steps,turn,power)
  t.car=v;t.x=v.x;t.z=v.z;t.stamp=now;t.power=power
  t.yaw=v.yaw;t.speed=v.speed;t.vx=v.vx||0;t.vz=v.vz||0
  if(!emit)return
  if(!t.written)t.dirty=-1
  t.cost=Math.max(1,Math.min(6,t.written))
  t.last=now
}
