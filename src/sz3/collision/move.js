import {streetTerrain as walkable} from '../../maps/streetGrid.js'
import {footBounds, footDelta} from '../mapBoundary/travel.js'
import {solidAt, supportAt, nearestOpen, sweepAt} from './world.js'
import {blockedByTraffic, ejectFromTraffic} from '../avenue/mobileCollision.js'
import {motion, parkedAt, parkedSupport, GRAVITY, EDGE_GRACE} from '../contact.js'
import {touchesBike} from '../cycling/session.js'
import {slideStep} from './slide.js'
import {followSweep} from '../motoring/followObstacles.js'
import {walkPastPole} from '../motoring/followClearance.js'

export const radius=.071
const {xmin,xmax,zmin,zmax}=footBounds
const allowed=(x,z)=>x>xmin&&z>zmin&&x<xmax&&z<zmax&&walkable(x,z)
function free(x,z,h){
  return allowed(x,z)&&!solidAt(x,z,radius,h)&&!parkedAt(x,z,radius,h)&&!touchesBike(x,z,radius,h)&&!blockedByTraffic(x,z,radius,h)
}
export function safeSpot(x,z){
  if(free(x,z,0))return [x,z]
  return nearestOpen(x,z,radius,(px,pz)=>allowed(px,pz)&&!touchesBike(px,pz,radius)&&!parkedAt(px,pz)&&!blockedByTraffic(px,pz))
}
const lintel={shape:null}
// While airborne, bent knees take up a little of the standing height. Sweep
// from the previous crown to the proposed crown to catch thin canopies even
// on long frames. Horizontal collisions keep their own foot-height logic.
function hitCeiling(m,x,z,prev,stature){
  if(m.height<=prev)return
  const crown=stature-.008
  if(sweepAt(x,z,x,z,.042,prev+crown-.002,m.height+crown,lintel)>=1)return
  const bottom=lintel.shape?.base
  if(bottom<prev+crown-.002||!Number.isFinite(bottom))return
  m.height=Math.max(prev,bottom-crown)
  m.up=0
}
export function advanceWalker(pos,dx,dz,dt,stature=.36){
  let x=pos[0],z=pos[1]
  if(ejectFromTraffic(pos,radius,motion.height)){
    if(allowed(pos[0],pos[1])&&!solidAt(...pos,radius,motion.height)&&!parkedAt(...pos,radius,motion.height)){
      x=pos[0];z=pos[1]
    }
  }
  const m=motion
  m.landedAt=Infinity
  if(!(dt>0))return
  const inputX=dx/dt,inputZ=dz/dt
  if(m.queued){
    m.queued=false
    if((!m.air||m.grace>1e-7)&&!m.stun){
      m.grace=0;m.land=0
      m.up=1.27;m.air=true
      m.airX=m.launch?.[0]??inputX
      m.airZ=m.launch?.[1]??inputZ
    }
    m.launch=null
  }
  // 按真实最大速度细分碰撞步长。起跳速度与车辆击退独立，二者不会相互放大。
  const travel=Math.max(Math.hypot(dx,dz),Math.hypot(m.airX,m.airZ)*dt)+Math.hypot(m.vx,m.vz)*dt
  const n=Math.max(1,Math.ceil(travel/.054),m.air?Math.ceil(dt*90):1)
  const step=dt/n
  for(let i=0;i<n;i++){
    const prev=m.height
    let vx=inputX,vz=inputZ,airTime=0
    if(m.air||prev>0){
      // A low car can be jumped onto. Recheck it every substep, including
      // when the player stands still and the parked vehicle is summoned away.
      const floor=Math.max(supportAt(x,z,radius,prev+.001),parkedSupport(x,z,radius,prev+.001))
      const startUp=m.up
      m.height+=startUp*step-.5*GRAVITY*step*step
      m.up-=GRAVITY*step
      hitCeiling(m,x,z,prev,stature)
      if(m.height<=floor){
        // 着地帧在碰地瞬间才交还地面控制，松键跳远距离不随帧率改变。
        if(m.air){
          const impact=Math.sqrt(Math.max(0,startUp*startUp+2*GRAVITY*(prev-floor)))
          airTime=Math.min(step,Math.max(0,(startUp+impact)/GRAVITY))
          m.landedAt=i*step+airTime
          m.land=impact>.2?Math.max(0,Math.min(.2,impact*.14)-(step-airTime)):0
        }else if(m.land>0)m.land=Math.max(0,m.land-step)
        m.height=floor;m.up=0;m.air=false;m.grace=0
      }else{
        if(!m.air){
          // Only a genuine walk-off starts the grace window. A jump or hit
          // already has m.air set and therefore cannot arm a second jump.
          m.grace=m.stun?0:EDGE_GRACE
          m.airX=vx;m.airZ=vz
        }
        if(m.grace>0)m.grace=Math.max(0,m.grace-step)
        m.air=true;m.land=0;airTime=step
      }
    }else if(m.land>0)m.land=Math.max(0,m.land-step)
    if(airTime>0){
      // 空中无输入时守恒。按相反方向只能逐渐调整，不能靠转镜头瞬间掉头。
      let avgX=m.airX,avgZ=m.airZ
      if((dx||dz)&&!m.stun){
        const ax=inputX-m.airX,az=inputZ-m.airZ,dist=Math.hypot(ax,az)
        if(dist>1e-9){
          const ramp=Math.min(airTime,dist/1.75)
          const k=ramp*1.75/dist
          const nextX=m.airX+ax*k,nextZ=m.airZ+az*k
          // 匀加速段的解析平均速度，保证 30/60 Hz 空中微调落点一致。
          const half=.5*ramp/airTime
          avgX=nextX-(nextX-m.airX)*half
          avgZ=nextZ-(nextZ-m.airZ)*half
          m.airX=nextX;m.airZ=nextZ
        }
      }
      vx+=(avgX-vx)*airTime/step
      vz+=(avgZ-vz)*airTime/step
    }
    if(!m.air)m.airX=m.airZ=0
    const sx=footDelta(x,(vx+m.vx)*step,xmin,xmax)
    const sz=footDelta(z,(vz+m.vz)*step,zmin,zmax)
    if(m.vx||m.vz){
      const drag=Math.exp(-step*(m.air?1.94:6.4))
      m.vx*=drag;m.vz*=drag
      if(Math.abs(m.vx)+Math.abs(m.vz)<.022)m.vx=m.vz=0
    }
    if(!sx&&!sz)continue
    slideStep(pos,x,z,sx,sz,radius,m.height,free,!m.stun)
    if(m.air&&!m.stun&&!m.vx&&!m.vz){
      // 撞到墙后只保留沿墙速度。避免压住墙角后突然被弹出去。
      if(Math.abs(pos[0]-x-sx)+Math.abs(pos[1]-z-sz)>1e-8){
        m.airX=(pos[0]-x)/step;m.airZ=(pos[1]-z)/step
      }
    }
    x=pos[0];z=pos[1]
  }
  pos[0]=x;pos[1]=z
}
export function clipCamera(camera,x,z,eye,desired,ground,contact=null){
  const fraction=followSweep(x,z,desired.x,desired.z,.05,eye-ground,desired.y-ground,contact)
  const k=fraction<1?Math.min(fraction,Math.max(.025,fraction-.035)):1
  // Only the normal follow camera supplies a contact. Portrait/selfie
  // framing retains its own orbit search around the face.
  if(contact){
    if(k<.26&&contact.shape?.r&&!contact.shape.base){
      const side=walkPastPole(camera,followSweep,x,z,eye,desired,ground,contact)
      if(side)return side
    }
    contact.pole=null
  }
  camera.position.set(x+(desired.x-x)*k,eye+(desired.y-eye)*k,z+(desired.z-z)*k)
  return k
}
