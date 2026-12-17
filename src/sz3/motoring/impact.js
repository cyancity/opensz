import {p0Sample} from '../qualityProbe/samples.js'
import {impactTone,playImpact} from '../../audio/vehicleFx.js'
import {quality} from '../../perf/settings.js'
import {wearFor} from '../carCondition.js'
import {vibrateTouch} from '../touch/preferences.js'

// now is monotonic milliseconds. Contacts are scene coordinates (5 m/u).
// A sustained push or several colliders reporting a single contact share one pulse.
const pulses=new WeakMap()
const quietGap=240
let mediaWindow,reduced
function quiet(){
  if(mediaWindow!==globalThis.window){
    mediaWindow=globalThis.window
    reduced=mediaWindow?.matchMedia?.('(prefers-reduced-motion: reduce)')
  }
  return !!(reduced?.matches||globalThis.document?.hidden)
}

// Fixed ring, shared by all impacts. CPU trajectories keep the shader small,
// and only the compact live prefix of the point batch is submitted for drawing.
const capacity=80
const pool=Array.from({length:capacity},()=>({
  start:0,end:0,leaf:false,seed:0,x:0,y:0,z:0,floor:0,vx:0,vy:0,vz:0,
}))
let cursor=0,until=0
export const impactParticles={
  positions:new Float32Array(capacity*3),
  motion:new Float32Array(capacity*3),
  params:new Float32Array(capacity*3),
}
export function clearImpactParticles(){
  cursor=until=0
  for(const p of pool)p.end=0
}

function scatter(v,now,strength,details){
  const kind=details.kind,leaf=kind==='tree'
  if(!leaf&&kind!=='pole'&&!(strength>=.51&&
      (kind==='traffic'||kind==='wall'||kind==='facility')))return
  const tier=Math.max(0,Math.min(3,quality.effects|0))
  const amount=leaf||kind==='pole'?1:.64
  const n=Math.ceil((6+tier*5)*(.55+.45*strength)*amount)
  const dir=v.gear<0?1:-1
  let nx=details.nx,nz=details.nz
  const length=Math.hypot(nx,nz)
  if(Number.isFinite(length)&&length>.001){nx/=length;nz/=length}
  else{nx=dir*Math.sin(v.yaw||0);nz=dir*Math.cos(v.yaw||0)}
  const bumper=.1*(v.spec?.length||4.4)
  const x=Number.isFinite(details.x)?details.x:v.x*.2-nx*bumper
  const z=Number.isFinite(details.z)?details.z:v.z*.2-nz*bumper
  const floor=(v.groundY??.061)+(v.y||0)*.2
  if(!Number.isFinite(x+z+floor+nx+nz))return
  for(let i=0;i<n;i++){
    const p=pool[cursor]
    cursor=(cursor+1)%capacity
    // Low-discrepancy spread keeps a small low-tier burst readable.
    const a=i*2.399963+now*.002
    const seed=(i*.754877666+now*.0017)%1
    const side=Math.sin(a),out=Math.cos(a)
    const speed=.62+.64*strength
    const drift=leaf?.12+.11*out:.54+.56*Math.abs(out)
    const spread=side*(leaf?.43:1.08)
    p.start=now
    p.end=now+(leaf?1260+seed*590:225+seed*242)
    p.seed=seed
    p.leaf=leaf
    p.floor=floor+.008
    p.x=x+(leaf?.24*side:.012*nx)
    p.z=z+(leaf?.24*out:.012*nz)
    p.y=floor+(leaf?.51+.36*seed:.09+.085*seed)
    p.vx=(nx*drift+nz*spread)*speed
    p.vz=(nz*drift-nx*spread)*speed
    p.vy=leaf?.025+.18*seed:(.13+.81*seed)*speed
    if(p.end>until)until=p.end
  }
}

// Returns the strength to send to artFx.hit, or 0 for a duplicate/noise.
// No damage, HP, velocity or pause ownership here. The driver consumes the
// absolute hitStopUntil deadline without stopping UI, controls or the camera.
export function flashScreen(art,strength){
  art.hit(strength)
  if(import.meta.env?.DEV)p0Sample?.flash()
}

export function impactFeedback(v,closing,now,details={}){
  if(!v||typeof v!=='object'||!Number.isFinite(closing)||
      closing<1.8||!Number.isFinite(now)||now<0||globalThis.document?.hidden)return 0
  let pulse=pulses.get(v)
  if(pulse&&now>=pulse.last&&now-pulse.last<quietGap){
    pulse.last=now
    return 0
  }
  if(!pulse){
    pulse={last:0,start:0,duration:0,strength:0}
    pulses.set(v,pulse)
  }
  const strength=Math.min(1,.35+wearFor(closing)/22)
  const tone=impactTone(strength)
  const heavy=tone==='tear',medium=tone==='crunch'
  pulse.last=pulse.start=now
  pulse.strength=strength
  pulse.duration=0
  playImpact(strength)
  if(quiet())return strength
  vibrateTouch(heavy?80:medium?55:30)
  if(details?.kind!=='pedestrian'||v.spec){
    pulse.duration=heavy?300:medium?220:150
    if(heavy)v.hitStopUntil=now+60
    if(details?.kind)scatter(v,now,strength,details)
  }
  if(import.meta.env?.DEV)p0Sample?.impact({fx:true,shakeMs:pulse.duration,kind:details.kind,strength,stopMs:Math.max(0,(v.hitStopUntil||0)-now)})
  return strength
}

// Signed vertical camera displacement in scene units. A short compression and
// weaker recoil use elapsed time, not frame count. Never integrate this offset.
export function impactKick(v,now=performance.now()){
  const p=pulses.get(v)
  if(!p||!p.duration||!Number.isFinite(now))return 0
  const t=(now-p.start)/p.duration
  if(t<0||t>=1)return 0
  if(quiet()){p.duration=0;return 0}
  return .036*p.strength*Math.sin(11*t)*(1-t)**2
}

export function fillImpactParticles(now){
  if(now>=until||!Number.isFinite(now))return 0
  if(quiet()){clearImpactParticles();return 0}
  const {positions,motion,params}=impactParticles
  let j=0
  for(let i=0;i<capacity;i++){
    const p=pool[i]
    if(now>=p.end||now<p.start)continue
    const age=(now-p.start)/(p.end-p.start)
    const t=(now-p.start)*.001
    // Leaves encounter drag and flutter. Sparks follow a short ballistic path.
    const gravity=p.leaf?.98:1.962
    const y=p.y+p.vy*t-.5*gravity*t*t
    if(y<p.floor)continue
    const d=p.leaf?t/(1+t*.75):t
    const wave=p.leaf?.068*Math.sin(11*t)*Math.sin(p.seed*6.28+4*t):0
    positions[j]=p.x+p.vx*d+wave
    positions[j+1]=y
    positions[j+2]=p.z+p.vz*d-.75*wave
    motion[j]=p.vx
    motion[j+1]=p.vy-gravity*t
    motion[j+2]=p.vz
    params[j]=age
    params[j+1]=p.leaf?1:0
    params[j+2]=p.seed
    j+=3
  }
  return j/3
}
