import {bindArrival} from './arrival.js'
import {arrivalScene} from './arrivalScene.js'

// Interaction coordinates are street units (5 m/u). The crowd owns its
// mutable walkers. HUD, dialogue and driving only receive detached records.
export const personRadius=.06
export const playerRadius=.066
export const spawnRadius=2/5
export const recoveryTime=2.65
let active=null
let detach=null

// Reuse the arrival's seeded build, clothing and dye for the street actor.
export function residentStyle(n,roster){
  const person=roster.assign(n)
  return person?arrivalScene.style(person):null
}

export function bindPedestrians(state,scene=arrivalScene){
  detach?.()
  active=state
  const stop=globalThis.window?.addEventListener&&state.advance&&state.free&&state.canTalk
    ?bindArrival(state,window,scene,spawnRadius):null
  function release(){
    if(detach!==release)return
    stop?.()
    active=null
    detach=null
  }
  detach=release
  return release
}
function record(n,i){
  const idle=n.friendId!=null&&n.paused?'waiting':'walking'
  const person={id:String(i),generation:n.generation,x:n.x,z:n.z,y:n.y,yaw:n.yaw,
    height:.36*(n.style?.scale||1),status:n.down?'recovering':n.answer?'waving':n.chat?'talking':idle,
    look:n.style?.look??null}
  if(n.friendId!=null)person.friendId=n.friendId
  if(n.residentId!=null)person.residentId=n.residentId
  return Object.freeze(person)
}
// Inspect current poses (including a walker who has just fallen). The steering
// grid is a snapshot from the beginning of the frame, before avoidance.
export function visitPedestriansIn(x0,z0,x1,z1,visit){
  if(!active)return
  for(let i=0;i<active.active;i++){
    const n=active.walkers[i]
    if(n.placed && n.x>=x0 && n.x<=x1 && n.z>=z0 && n.z<=z1)visit(n.x,n.z,n.y)
  }
}

export function getPedestrians(){
  const out=[]
  if(active)for(let i=0;i<active.active;i++){
    const n=active.walkers[i]
    if(n.placed)out.push(record(n,i))
  }
  return Object.freeze(out)
}

// Only the dev-only cityQa adapter may request a local fixture. It installs
// __cityQA after checking the actual isolated save key. No global, URL-only
// command, or production gameplay hook is installed here.
function qaEnabled(){
  if(typeof window==='undefined')return !!globalThis.process?.env?.NODE_TEST_CONTEXT
  if(!import.meta.env?.DEV||typeof window.__cityQA?.read!=='function')return false
  const {hostname,search}=window.location
  const query=new URLSearchParams(search)
  return (hostname==='localhost'||hostname==='127.0.0.1')&&query.get('qa')==='1'&&
    /^(?:city[-_]?)?qa(?:\d+|[-_][a-z0-9_-]+)?$/i.test(query.get('profile')??'qa')
}
export function placeQAPedestrian({x,z,y=.096,yaw=0,holdMs=800}={}){
  if(!active||!qaEnabled()||![x,z,y,yaw].every(Number.isFinite))return null
  const state=active
  // Reuse one loaded actor so QA exercises the real collision, animation and
  // LOD batches. Never add a hidden collider or modify the public paths.
  for(let i=0;i<state.active;i++){
    const n=state.walkers[i]
    if(!n.placed||n.down||n.answer||n.chat||n.friendId!=null||n.residentId!=null)continue
    const generation=(n.generation??0)+1
    const hold=Number.isFinite(holdMs)?Math.max(100,Math.min(4000,holdMs)):800
    Object.assign(n,{generation,x,y,z,yaw,face:yaw,chat:hold/1000,paused:true,
      touching:false,wave:0,fall:0,fallback:false,keep:Math.max(22,n.keep||0)})
    // The arbitrary road position has no valid sidewalk path parameter.
    // Retire it after the hold, or after recovery if a collision occurred.
    function release(){
      if(active!==state||state.walkers[i]!==n||n.generation!==generation)return
      if(n.down>0){setTimeout(release,120);return}
      n.placed=false
    }
    setTimeout(release,hold+50)
    return record(n,i)
  }
  return null
}
function closest(x,z,range,yaw){
  if(!active||!(range>0)||!Number.isFinite(x+z))return -1
  let best=range*range,index=-1
  const facing=Number.isFinite(yaw),sn=facing?Math.sin(yaw):0,cs=facing?Math.cos(yaw):0
  for(let i=0;i<active.active;i++){
    const n=active.walkers[i]
    if(!n.placed||n.down)continue
    const dx=n.x-x,dz=n.z-z,d=dx*dx+dz*dz
    if(d>best||(facing&&dx*sn+dz*cs<Math.sqrt(d)*.12))continue
    if(active.canTalk&&!active.canTalk(x,z,n))continue
    index=i;best=d
  }
  return index
}
export function nearestPedestrian(x,z,range=1.6){
  const i=closest(x,z,range)
  return i<0?null:record(active.walkers[i],i)
}
// Recycled slots cannot inherit a live conversation. A short lease lets the
// person walk away if the HUD is suspended or torn down unexpectedly.
export function keepSpeaker(person,x,z,range=1.6){
  const i=Number(person?.id)
  if(!active||!Number.isInteger(i)||i<0||i>=active.active)return false
  const n=active.walkers[i]
  if(!n.placed||n.down||n.generation!==person.generation)return false
  if(!range){n.chat=0;return false}
  if(Math.hypot(n.x-x,n.z-z)>range||(active.canTalk&&!active.canTalk(x,z,n)))return false
  n.metGeneration=n.generation
  n.chat=.8;n.face=Math.atan2(x-n.x,z-n.z)
  return true
}
export function waveBack(x,z,yaw,range=1.6,person=null,onReply=null){
  const i=person?(keepSpeaker(person,x,z,range)?Number(person.id):-1):closest(x,z,range,yaw)
  if(i<0)return null
  const n=active.walkers[i]
  // Repeated greetings shouldn't restart the wind-up and freeze the walker.
  n.metGeneration=n.generation
  if(!(n.answer>0))n.answer=2.68
  n.face=Math.atan2(x-n.x,z-n.z)
  onReply?.(record(n,i))
  return String(i)
}

// Entry time for a segment against a circle. A point already on the edge
// can still leave tangentially. Infinity means there is no inward contact.
function circle(x,z,dx,dz,r){
  const b=x*dx+z*dz,a=dx*dx+dz*dz,c=x*x+z*z-r*r
  if(c<0)return 0
  if(b>=0||!a||b*b<a*c)return Infinity
  return c/(-b+Math.sqrt(Math.max(0,b*b-a*c)))
}
function freeAlong(state,x,z,ox,oz,h){
  if(!state.free)return true
  const steps=Math.max(1,Math.ceil(Math.hypot(x-ox,z-oz)/.045))
  for(let i=1;i<=steps;i++)if(!state.free(ox+(x-ox)*i/steps,oz+(z-oz)*i/steps,h))return false
  return true
}
// Resolve after static movement. Project residual travel onto the tangent,
// and check any changed path against the same solid/traffic invariants.
export function avoidPeople(pos,oldX,oldZ,foot=0){
  const state=active
  if(!state||!state.active||foot>.44)return false
  const r=personRadius+playerRadius
  let x=oldX,z=oldZ,dx=pos[0]-x,dz=pos[1]-z,changed=false
  for(let pass=0;pass<4;pass++){
    let hit=null,t=1
    for(let i=0;i<state.active;i++){
      const n=state.walkers[i]
      if(!n.placed||foot>=(n.fall>.7?.117:.36*(n.style?.scale||1)))continue
      const rx=x-n.x,rz=z-n.z
      if(Math.abs(rx)>r+Math.abs(dx)||Math.abs(rz)>r+Math.abs(dz))continue
      const k=circle(rx,rz,dx,dz,r)
      if(k<t){t=k;hit=n}
    }
    if(!hit)break
    changed=true
    x+=dx*t;z+=dz*t
    let nx=x-hit.x,nz=z-hit.z
    const d=Math.hypot(nx,nz)
    if(d<1e-8){nx=Math.cos(hit.yaw);nz=-Math.sin(hit.yaw)}
    else{nx/=d;nz/=d}
    x=hit.x+nx*(r+.00015);z=hit.z+nz*(r+.00015)
    const project=Math.min(0,dx*nx+dz*nz)
    dx=(dx-project*nx)*(1-t)
    dz=(dz-project*nz)*(1-t)
    if(pass===3)dx=dz=0
  }
  if(!changed)return false
  if(freeAlong(state,x+dx,z+dz,oldX,oldZ,foot)){
    pos[0]=x+dx;pos[1]=z+dz
  }else if(freeAlong(state,x,z,oldX,oldZ,foot)){
    pos[0]=x;pos[1]=z
  }else{pos[0]=oldX;pos[1]=oldZ}
  return true
}

function slab(x,z,dx,dz,w,l){
  if((dx===0&&Math.abs(x)>w)||(dz===0&&Math.abs(z)>l))return Infinity
  const ax=dx?(-w-x)/dx:-Infinity,bx=dx?(w-x)/dx:Infinity
  const az=dz?(-l-z)/dz:-Infinity,bz=dz?(l-z)/dz:Infinity
  const t=Math.max(0,Math.min(ax,bx),Math.min(az,bz))
  return t<=Math.min(1,Math.max(ax,bx),Math.max(az,bz))?t:Infinity
}
// Sweep against the true rounded footprint of a rectangular vehicle plus a
// pedestrian capsule. A moving car can cross more than one body per frame.
function carTime(x,z,dx,dz,w,l,r){
  let t=Math.min(slab(x,z,dx,dz,w+r,l),slab(x,z,dx,dz,w,l+r))
  for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2)
    t=Math.min(t,circle(x+i*w,z+j*l,dx,dz,r))
  return t
}
// In the car's frame a fixed walker follows a straight line unless the
// heading changes. Subdivide only turns, bounding chord error by M*h²/8
// (M bounds the second derivative of the relative position, in u).
function traceWalker(n,body,turn,swept){
  const {x,z,fromX=x,fromZ=z,yaw,fromYaw=yaw,halfWidth:w,halfLength:l}=body
  const rx=n.x-fromX,rz=n.z-fromZ,dx=fromX-x,dz=fromZ-z
  let sn=Math.sin(fromYaw),cs=Math.cos(fromYaw)
  let ox=rx*cs-rz*sn,oz=rx*sn+rz*cs
  const travel=Math.hypot(dx,dz)
  const curvature=(Math.hypot(rx,rz)+travel)*turn*turn+2*travel*Math.abs(turn)
  const steps=Math.max(1,Math.ceil(Math.sqrt(curvature/.0008)))
  for(let k=1;k<=steps;k++){
    const f=k/steps,angle=fromYaw+turn*f
    if(turn){sn=Math.sin(angle);cs=Math.cos(angle)}
    const ex=(rx+dx*f)*cs-(rz+dz*f)*sn,ez=(rx+dx*f)*sn+(rz+dz*f)*cs
    const t=carTime(ox,oz,ex-ox,ez-oz,w,l,personRadius)
    if(t>1){ox=ex;oz=ez;continue}
    const u=ox+(ex-ox)*t,v=oz+(ez-oz)*t
    let a=u-Math.min(w,Math.max(-w,u)),b=v-Math.min(l,Math.max(-l,v))
    const mag=Math.hypot(a,b)
    if(mag>1e-7){a/=mag;b/=mag}
    else if(Math.abs(u)-w>Math.abs(v)-l)a=u<0?-1:1
    else b=v<0?-1:1
    const at=(k-1+t)/steps
    if(turn){sn=Math.sin(fromYaw+turn*at);cs=Math.cos(fromYaw+turn*at)}
    const nx=a*cs+b*sn,nz=b*cs-a*sn
    // A summoned car may already overlap. Tangential or separating motion,
    // including the angular velocity of this face, is not a strike.
    if(at===0&&swept){
      const roundoff=Number.EPSILON*(Math.abs(x)+Math.abs(z)+Math.abs(fromX)+Math.abs(fromZ))
      if(dx*nx+dz*nz+turn*(u*b-v*a)>=-roundoff)return {separating:true}
    }
    return {nx,nz,t:at}
  }
  return null
}

// A preview must not release even an unrelated walker's contact latch.
// It also protects a recovering walker and covers the first slow substep.
export function wouldHitPedestrian(body){
  return scanVehicle(body,null)
}
export function hitPedestrians(body){
  const hits=[]
  scanVehicle(body,hits)
  return hits
}
function scanVehicle(body,hits){
  const {x,z,fromX=x,fromZ=z,yaw,fromYaw=yaw,halfWidth:w,halfLength:l,speed}=body
  if(!active||!(w>0&&l>0)||!Number.isFinite(x+z+fromX+fromZ+yaw+fromYaw+w+l+speed))return false
  // Omitted origin is a point query. An explicit zero-length sweep can
  // instead mean the car was stopped by a wall after speed was sampled.
  const swept=body.fromX!==undefined||body.fromZ!==undefined
  const turn=Math.atan2(Math.sin(yaw-fromYaw),Math.cos(yaw-fromYaw))
  const pad=Math.hypot(w,l)+personRadius
  const left=Math.min(x,fromX)-pad,right=Math.max(x,fromX)+pad
  const back=Math.min(z,fromZ)-pad,front=Math.max(z,fromZ)+pad
  for(let i=0;i<active.active;i++){
    const n=active.walkers[i]
    if(!n.placed)continue
    const hit=n.x>=left&&n.x<=right&&n.z>=back&&n.z<=front&&traceWalker(n,body,turn,swept)
    if(!hit){if(hits)n.touching=false;continue}
    if(hit.separating)continue
    if(!hits)return true
    if(n.touching||n.down||Math.abs(speed)<.1)continue
    const {nx,nz,t}=hit
    n.touching=true
    n.answer=n.wave=n.chat=0
    n.down=recoveryTime
    n.knockX=nx;n.knockZ=nz
    n.impact=Math.min(.43,.09+Math.abs(speed)*.024)
    n.face=Math.atan2(-nx,-nz)
    hits.push({id:String(i),x:n.x,z:n.z,nx,nz,speed:Math.abs(speed),t})
  }
  return false
}
