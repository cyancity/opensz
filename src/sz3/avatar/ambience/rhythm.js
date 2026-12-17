import {SHELTERS,EDGE,roadZ,slopeAt,junctionAt} from '../../avenue/axis.js'
import {pedestrianGround} from '../../avenue/walkSafety.js'
import {onCrossing} from './crossings.js'
import {exitApproach,readExit} from './exitLook.js'

// Public geometry only. In local axes u runs under the canopy and v points
// outwards from the carriageway. Wait in front of the bench and its supports.
const platforms=[]
for(const [sx] of SHELTERS)for(const d of [-1,1]){
  const x=sx+d*2,z=roadZ(x,d)+d*3.08
  const yaw=Math.atan(slopeAt(x,d))
  platforms.push({x,z,d,c:Math.cos(yaw),s:Math.sin(yaw),face:Math.atan2(-d*.72,-d)-yaw})
}

export function platformAt(x,z){
  for(const p of platforms){
    const dx=x-p.x
    if(Math.abs(dx)>2.1)continue
    const dz=z-p.z
    const v=(dz*p.c-dx*p.s)*p.d
    if(v>-.88&&v<-.08&&Math.abs(dx*p.c+dz*p.s)<1.5)return p
  }
  return null
}

export function safePause(x,z){
  if(exitApproach(x,z)!=null)return false
  // Safety margins on all sides reject road edges, slip roads and tiny
  // fragments of offset sidewalk across a junction or taxi pickup lane.
  if(onCrossing(x,z)||!pedestrianGround(x,z)||!pedestrianGround(x+.14,z)||!pedestrianGround(x-.14,z)||
     !pedestrianGround(x,z+.14)||!pedestrianGround(x,z-.14))return false
  for(let d=-1;d<=1;d+=2){
    const dist=(z-roadZ(x,d))*d-EDGE
    if(dist<0||dist>2.15)continue
    if(junctionAt(x,2.1)||(dist>.99&&dist<1.27))return false
  }
  return true
}

const sporty=new Set(['track','dawn','court','tennis','radio','neon'])
const frac=x=>x-Math.floor(x)
// Integer payloads share iGait.z with the existing shoulder bag bit.
// 0 / 1 / 2 / 3 carry nothing, a phone, a drink or a shopping bag.
// 0 / 1 / 2 / 3 walk, pause, wait for a bus or jog.
export function routine(n,index,minute){
  if(!Number.isInteger(index)||n.residentId!=null||n.friendId!=null||!n.style)return null
  const seed=frac(n.style.phase*.613+index*.61803399+n.generation*.413)
  const hour=minute/60
  const exercise=hour>=5&&hour<9||hour>=17&&hour<22
  const commute=hour>=7&&hour<10||hour>=17&&hour<20
  const jog=sporty.has(n.style.look)&&seed<(exercise?.61:.27)
  if(jog)n.speed=.455+.064*frac(seed*13)
  const carry=jog?0:seed<.24?1:seed<.39?2:seed<(hour>=11?.56:.48)?3:0
  const interval=(carry===1?9:commute?22:16)*(.81+.38*frac(seed*17.57))
  return {jog,carry,seed,commute,interval,again:interval*frac(seed*7.73),
    check:frac(seed*4.31)*.64,stop:0,start:0,mode:0,face:0}
}

export function cancelPause(r){
  if(!r)return
  r.stop=r.mode=0
  r.readingExit=false
  r.check=1.6
  r.again=r.interval
}

function clear(n,others){
  for(let j=0;j<others.length;j++){
    const o=others[j]
    if((n.x-o.x)**2+(n.z-o.z)**2<.305**2)return false
  }
  return true
}

// No paths are created or moved. A pause only postpones the next ordinary
// walk step, retaining this walker's slot in the same avoidance grid.
export function pauseHere(n,dt,now,px,pz,others,safety,driving){
  const r=n.routine
  if(!r||r.jog||n.friendId!=null||n.residentId!=null)return false
  const d2=(n.x-px)**2+(n.z-pz)**2
  if(d2>18**2){if(r.mode)cancelPause(r);return false}
  r.again-=dt
  r.check-=dt
  if(!r.mode&&r.check>0)return false
  if(r.mode&&now>=r.stop){
    cancelPause(r)
    r.check=7
    return false
  }
  const approach=r.carry===1?exitApproach(n.x,n.z):null
  if(r.sawExit&&(approach==null||approach>3.4))r.sawExit=false
  const clearance=driving ? 1.7 : (approach!=null ? .56 : .48)
  if(n.away||n.steerTime||d2<clearance**2||!clear(n,others)){
    if(r.mode)cancelPause(r)
    r.check=.64
    return false
  }
  // A moving phone gesture keeps the normal walk and avoidance step.
  if(approach!=null||r.readingExit){
    r.check=.64
    if(safety.overlap?.(n.x,n.z)||!readExit(n,approach,now,others)){
      if(r.mode)cancelPause(r)
    }
    return false
  }
  const bay=r.mode?null:platformAt(n.x,n.z)
  const waiting=bay&&frac(r.seed*4.15)<(r.commute?.78:.55)
  r.check=1.25
  if(!r.mode&&!waiting&&r.again>0)return false
  if(safety.overlap?.(n.x,n.z)){cancelPause(r);return false}
  if(!r.mode){
    if(!safePause(n.x,n.z))return false
    r.mode=waiting?2:1
    r.start=now
    r.stop=now+(waiting?5.8:3.4)
    r.face=waiting?bay.face:n.course+(r.seed-.5)*.72
  }
  return true
}
