import {RISE} from './skidSegments.js'

// Geometry and smoke share measured wheel pivots. Positions below are
// converted from the vehicle's metres to the street's 5 m scene units.
export const SMOKE_LIFE=1.56
const COUNT=128
const clamp=x=>Math.min(1,Math.max(0,x))
export const smokeRate=level=>level>=3?36:level>=2?24:level>=1?16:10
export function makeSmoke(){
  return {
    cloudIndex:Uint16Array.from({length:COUNT*2},(_,i)=>i%COUNT),
    fog:new Float32Array(COUNT*3),mist:new Float32Array(COUNT*4),vapour:new Float64Array(COUNT),
    outflow:new Int8Array(COUNT*2),
    smoke:0,puff:0,smokeBudget:COUNT,seed:0,lastSmoke:-Infinity,haze:-1,hazeStart:0,hazeCount:0,
    source:{car:null,x:0,z:0,vx:0,vz:0,speed:0,stamp:-Infinity,yaw:0,heat:0,until:0},
  }
}
export function firstPuff(t){return (t.puff+COUNT-t.smoke)%COUNT}

function puff(t,local,x,z,s,c,power,now,floor,ground,contact,drag,norm){
  const i=t.puff,j=i*3,k=i*4
  // Reuse both ribbon contacts on common frames. In between, sample
  // each *rounded* world location separately, including on ramps.
  const u=t.fog[j]=contact?contact.x:Math.fround((x+c*local.lx+s*local.lz)*.2)
  const w=t.fog[j+2]=contact?contact.z:Math.fround((z-s*local.lx+c*local.lz)*.2)
  // At birth the lower half of the sprite intersects the contact plane.
  t.fog[j+1]=(contact?contact.y:(floor?.(u,w)??ground??.061)+RISE)+.018
  const side=local.lx<0?-1:1
  t.seed=(t.seed+.61803398875)%1
  t.mist[k]=now;t.mist[k+1]=power;t.mist[k+2]=t.seed
  // Store the world-space direction of this jet once. Old particles do
  // not stick to the wheels or change direction with a countersteer.
  t.mist[k+3]=i%2?1:-1
  t.outflow[i*2]=Math.round((c*side-drag*s)*norm)
  t.outflow[i*2+1]=Math.round((-s*side-drag*c)*norm)
  t.vapour[i]=now
  t.puff=(i+1)%COUNT
  t.smoke=Math.min(t.smokeBudget,t.smoke+1)
  t.hazeCount++
}

function remember(a,v,now){
  a.car=v;a.x=v.x;a.z=v.z;a.yaw=v.yaw;a.stamp=now
  a.vx=v.vx||0;a.vz=v.vz||0;a.speed=v.speed
}

// The rubber ribbon requires measurable travel. Smoke follows wheel heat
// instead, so a throttle pulse, split frame or short re-grip cannot cut it.
export function sampleSmoke(t,v,now,level,floor,continuous,axle,wallMs=now*1000){
  t.haze=-1;t.hazeCount=0
  const hz=smokeRate(level)
  t.smokeBudget=Math.min(COUNT,Math.ceil(SMOKE_LIFE*hz)*2)
  if(t.smoke>t.smokeBudget)t.smoke=t.smokeBudget
  while(t.smoke&&now-t.vapour[firstPuff(t)]>=SMOKE_LIFE)t.smoke--
  if(!t.smoke)t.puff=0
  const a=t.source
  if(!v?.driving||v.paused||v.kind==='moto'||v.condition<=0||Math.abs(v.y||0)>.11||
    v.hold||v.launchHold||v.launchReady||v.autoDriving||v.hitStopUntil>wallMs){
    a.car=null;a.heat=0
    return
  }
  const spinning=v.powerSlide>0&&v.driveSlip>2.5&&v.throttle>.15
  const slipDrive=Math.abs(v.speed)>1.55&&v.powerSlide>0&&v.driveSlip>1.2&&v.throttle>.15
    ?clamp((v.driveSlip-.4)/2.2):0
  const intensity=Math.max((v.skidIntensity||0)*(v.drifting?1:.86),
    spinning?clamp((v.driveSlip-1)/6):0,slipDrive)
  if((!spinning&&!(Math.abs(v.speed)>1.55))||(intensity<=.11&&(a.car!==v||now>=a.until))){
    a.car=null;a.heat=0
    return
  }
  const elapsed=now-a.stamp,dx=v.x-a.x,dz=v.z-a.z,dist=dx*dx+dz*dz
  const turn=Math.atan2(Math.sin(v.yaw-a.yaw),Math.cos(v.yaw-a.yaw))
  if(!continuous(a,v,elapsed,dist,turn)){
    remember(a,v,now)
    a.heat=clamp(intensity);a.until=now+.32
    return
  }
  if(intensity>.11)a.until=now+.32
  if((now-t.lastSmoke)*hz<1-1e-7)return
  if(!spinning&&dist<.0001&&Math.abs(turn)<.006){
    remember(a,v,now)
    return
  }
  // A short residual veil across a wheel reversal, never an indefinite
  // smoke generator on a coasting or parked car.
  const heat=Math.max(clamp(intensity),a.heat*Math.exp(-elapsed*3.0))
  const rear=v.rearWheelWorld?.length===2?v.rearWheelWorld:axle
  // The tread ejects smoke along the wheel, even during countersteer.
  // A scrub spreads sideways. With wheelspin the rearward component
  // dominates, keeping the two jets close to the tracks on small circles.
  const drag=.68+Math.min(5,.32*Math.max(0,v.driveSlip||0))
  const norm=127/Math.sqrt(1+drag*drag)
  const steps=Math.min(level>=3?3:level>=2?2:1,Math.max(1,Math.floor(elapsed*hz+1e-7)))
  t.hazeStart=t.puff
  for(let i=1;i<=steps;i++){
    const u=i/steps,yaw=i===steps?v.yaw:a.yaw+u*turn,s=Math.sin(yaw),c=Math.cos(yaw)
    const x=i===steps?v.x:a.x+dx*u,z=i===steps?v.z:a.z+dz*u
    const strength=a.heat+(heat-a.heat)*u
    const stamp=now-elapsed*(1-u)
    t.haze=t.puff
    const samePose=i===steps&&t.car===v&&t.stamp===now
    puff(t,rear[0],x,z,s,c,strength,stamp,floor,v.groundY,samePose&&t.left,drag,norm)
    puff(t,rear[1],x,z,s,c,strength,stamp,floor,v.groundY,samePose&&t.right,drag,norm)
  }
  t.lastSmoke=now
  a.heat=heat
  remember(a,v,now)
}
