import {personRadius,playerRadius,recoveryTime,spawnRadius} from './crowdMotion.js'
import {routine,pauseHere,cancelPause} from './ambience/rhythm.js'
import {crowdPaths,createQueueRelease} from './queueRelease.js'
import {createPathExit,lateralSpeed} from './crowdExit.js'
import {SIDEWALK_W,sampleAlong,SPAWN_POINT,SPAWN_YAW} from '../streetData.js'

export {bindPedestrians,residentStyle} from './crowdMotion.js'
export {crowdPaths}

const gap=personRadius*2,playerGap=personRadius+playerRadius,lateralLimit=.67
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const sq=(x,z)=>x*x+z*z
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v)}
const turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*Math.min(1,k)
const key=(x,z)=>((x*73856093)^(z*19349663))&2047

export function crowdCandidates(safety){
  const candidates=[]
  for(let sw=0;sw<crowdPaths.length;sw++){
    const path=crowdPaths[sw]
    for(const {x,z,seg,t} of sampleAlong(path.pts,4)){
      if(!safety.candidate(x,z))continue
      const s=path.cum[seg]+t*(path.cum[seg+1]-path.cum[seg])
      candidates.push({x,z,sw,s})
    }
  }
  return candidates
}

export function trySpawn(n,c,safety,index,walkers,active,px,pz,initial,viewYaw){
  const path=crowdPaths[c.sw]
  n.sw=c.sw
  n.s=clamp(c.s+(Math.random()-.5)*3.81,0,path.len)
  n.dir=Math.random()<.5?-1:1
  const spread=path.approach ? .12 : SIDEWALK_W/2-.355
  n.lat=n.dir*(.105+Math.random()*spread)
  return safety.place(n,path,true)&&canSpawn(n,index,walkers,active,px,pz,SPAWN_POINT,initial,viewYaw??SPAWN_YAW)
}

export function canSpawn(n,index,walkers,count,px,pz,origin,initial,viewYaw){
  const dx=n.x-px,dz=n.z-pz,d2=sq(dx,dz)
  if(sq(n.x-origin.x,n.z-origin.z)<=spawnRadius**2||d2<=(initial?.72:8.25))return false
  // Keep the space between the lens and the new player clear as well.
  if(initial&&d2<3.7){
    const sn=Math.sin(viewYaw),cs=Math.cos(viewYaw)
    if(dx*sn+dz*cs>0&&Math.abs(dx*cs-dz*sn)<.4)return false
  }
  const space=d2<18*18?.33:gap+.04
  for(let j=0;j<count;j++){
    const other=walkers[j]
    if(index!==j&&other.placed&&sq(n.x-other.x,n.z-other.z)<space*space)return false
  }
  return true
}

export function resetPedestrian(n,index,minute){
  n.placed=true
  n.generation=(n.generation??0)+1
  n.course=n.yaw
  n.homeLat=n.lat
  n.down=n.answer=n.wave=n.fall=n.away=n.steerTime=n.steer=n.chat=0
  n.touching=n.paused=false
  n.routine=routine(n,index,minute)
}

// The linked spatial hash stores frame-start positions. Its one-unit cells
// include the anticipation range plus both walkers' maximum step. The grid,
// neighbour scratch and proposal are reused across every actor and frame.
export function createSteering(capacity,paths,safety){
  const release=createQueueRelease()
  const exit=createPathExit(paths,safety,lateralLimit)
  const buckets=new Int16Array(2048),next=new Int16Array(capacity)
  const near=[],proposal={},contact={}
  let px=0,pz=0,protect=0,clock=0
  function gather(n,walkers){
    near.length=0
    const x=Math.floor(n.x),z=Math.floor(n.z)
    for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
      for(let id=buckets[key(i,j)];id!==-1;id=next[id]){
        const other=walkers[id]
        if(n!==other&&sq(other.x-n.x,other.z-n.z)<.69**2)near.push(other)
      }
    }
  }
  function clearToLook(n,walkers){
    gather(n,walkers)
    return !near.length&&!safety.overlap?.(n.x,n.z)
  }
  function propose(n,delta,lateral,dt,face=true,escape=false,look=0){
    const p=proposal,path=paths[n.sw]
    p.s=clamp(n.s+delta,0,path.len)
    p.lat=clamp(lateral,-lateralLimit,lateralLimit)
    p.x=n.x;p.z=n.z;p.dir=n.dir
    if(n.s===p.s&&p.lat===n.lat)return false
    const valid=escape?safety.stepOut(p,path,n,contact):safety.place(p,path)
    if(!valid)return false
    // If a player has just arrived by teleport, allow separation but never
    // a closer approach. The same rule protects the initial camera lead-in.
    const after=sq(p.x-px,p.z-pz)
    if(after<protect*protect&&after<=sq(n.x-px,n.z-pz))return false
    for(let j=0;j<near.length;j++){
      const other=near[j],d=sq(p.x-other.x,p.z-other.z)
      if(d<gap*gap&&d<=sq(n.x-other.x,n.z-other.z))return false
    }
    if(face)n.yaw=turn(n.yaw,Math.atan2(p.x-n.x,p.z-n.z)+look,dt*11)
    n.x=p.x;n.z=p.z;n.y=p.y;n.s=p.s;n.lat=p.lat;n.course=p.yaw
    return true
  }
  function reverse(n){
    n.dir*=-1;n.course+=Math.PI
    n.steerTime=0
  }
  // Try the nearest exit first, then walk towards the adjacent face if
  // the path's lateral limit blocks it. Stay on the same sidewalk spline.
  function stepOut(n,dt,x,z){
    const sn=Math.sin(n.course),cs=Math.cos(n.course),stride=n.speed*dt*n.dir
    const along=(sn*x+cs*z)*stride,lat=(sn*z-cs*x)*stride
    if(Math.abs(lat)>Math.abs(along)&&n.lat===Math.sign(lat)*lateralLimit)return false
    return propose(n,along,n.lat+lat,dt,true,true)
  }
  function recover(n,dt){
    n.down=Math.max(0,n.down-dt)
    const t=recoveryTime-n.down
    n.fall=smooth(t/.39)*(1-smooth((t-1.1)/1.42))
    n.paused=true
    n.yaw=turn(n.yaw,n.face,dt*13)
    if(t<.52){
      const sn=Math.sin(n.course),cs=Math.cos(n.course)
      const step=n.impact*dt*(1-t/.52)
      const along=(sn*n.knockX+cs*n.knockZ)*n.dir*step
      const lat=(sn*n.knockZ-cs*n.knockX)*n.dir*step
      // Displace the person only over legal pavement, never into a wall
      // or the adjacent carriageway, even on a high-speed contact.
      if(!propose(n,along,n.lat+lat,dt,false))propose(n,along,n.lat,dt,false)
    }
    if(!n.down){
      if(Math.sin(n.course)*n.knockX+Math.cos(n.course)*n.knockZ<0)reverse(n)
      n.away=3.4
      n.paused=false
    }
  }
  function walk(n,dt,look){
    const sn=Math.sin(n.course),cs=Math.cos(n.course)
    let range=.52,side=0,slow=1
    for(let j=protect?-1:0;j<near.length;j++){
      const other=near[j]
      const dx=(other?other.x:px)-n.x,dz=(other?other.z:pz)-n.z
      const ahead=dx*sn+dz*cs,left=dz*sn-dx*cs
      const clearance=other?gap+.074:protect+.074
      if(ahead<-.06||ahead>range||Math.abs(left)>clearance)continue
      side=left>.002?-1:1
      range=ahead
      slow=clamp((ahead-clearance*.4)*3,.31,1)
    }
    if(side){
      if(!n.steerTime)n.steer=side*n.dir
      n.steerTime=.53
    }else n.steerTime=Math.max(0,n.steerTime-dt)
    const drift=n.steerTime?n.steer*lateralSpeed*dt:clamp(n.homeLat-n.lat,-.099*dt,.099*dt)
    const stride=n.speed*(n.away>0?1.37:1)*dt*n.dir
    n.away=Math.max(0,n.away-dt)
    n.paused=false
    // Both approaches run with traffic, with the near lane to the left.
    if(look&&!n.steerTime&&propose(n,stride*(1-.45*look),n.lat+drift,dt,true,false,.84*look))return
    if(propose(n,stride*slow,n.lat+drift,dt))return
    if(n.steerTime&&propose(n,0,n.lat+drift,dt))return
    if(drift&&propose(n,stride*slow,n.lat,dt))return
    if(n.steerTime&&propose(n,0,n.lat-drift,dt)){
      n.steer*=-1
      return
    }
    if(safety.overlap?.(n.x,n.z,contact)&&
      (stepOut(n,dt,contact.nx,contact.nz)||stepOut(n,dt,contact.tx,contact.tz)||
       stepOut(n,dt,-contact.tx,-contact.tz)))return
    if(!exit(n,clock))reverse(n)
    n.paused=true
  }
  return function advance(walkers,count,dt,playerX,playerZ,grace=false,driving=false,seconds){
    if(!(dt>0))return
    clock+=dt
    px=playerX;pz=playerZ;protect=driving?0:grace?spawnRadius:playerGap
    buckets.fill(-1)
    for(let i=0;i<count;i++){
      const n=walkers[i]
      if(!n.placed)continue
      const slot=key(Math.floor(n.x),Math.floor(n.z))
      next[i]=buckets[slot];buckets[slot]=i
    }
    const observer=Number.isFinite(seconds)&&release.sample(seconds,px,pz,walkers,count,driving,clearToLook)
    for(let i=0;i<count;i++){
      const n=walkers[i]
      if(!n.placed)continue
      gather(n,walkers)
      const look=n===observer?release.glance(n,seconds,px,pz,driving,near):0
      if(n.down||n.chat||n.answer)cancelPause(n.routine)
      if(n.down){recover(n,dt);continue}
      if(n.chat>0)n.chat=Math.max(0,n.chat-dt)
      if(n.answer>0||n.chat>0){
        n.answer=Math.max(0,n.answer-dt)
        const elapsed=2.68-n.answer
        n.wave=smooth((elapsed-.22)/.36)*smooth(n.answer/.33)
        n.yaw=turn(n.yaw,n.face,dt*8)
        n.paused=true
        continue
      }
      if(pauseHere(n,dt,clock,px,pz,near,safety,driving)){
        n.paused=true
        n.yaw=turn(n.yaw,n.routine.face,dt*4)
        continue
      }
      walk(n,dt,look)
    }
  }
}
