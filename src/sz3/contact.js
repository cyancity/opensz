import { drive, emitDrive } from '../drive/store.js'
import { getState, set, sz, toast } from './store.js'
import { SPAWN, SPAWN_YAW } from './locations.js'
import { autopilot, teleport } from './script/autopilot.js'
import { impactVehicle,vehicleWarning } from './carCondition.js'
import { quality } from '../perf/settings.js'
import {wantsTouch} from './touch/input.js'
import {recordOffense} from './order/authority.js'
import {impactFeedback,flashScreen} from './motoring/impact.js'
import {impactOffense} from './motoring/incidents.js'
import { artFx } from '../art/fx.js'
import { phoneLens } from './hand/state.js'

// 水平与垂直运动均用场景单位 u；车流报告的是米/秒。
export const motion={
  height:0,up:0,vx:0,vz:0,stun:0,invulnerable:0,
  grace:0,landedAt:Infinity,land:0,respawn:0,flash:0,queued:false,air:false,airX:0,airZ:0,launch:null,
}
export const GRAVITY=2.72
export const EDGE_GRACE=.12
// 拍照模式（P 键纯取景或 B 键手机相机）占用空格作快门，屏蔽跳跃与滑铲。
export const isPhotoJumpBlocked=()=>!!(
  drive.photoActive||phoneLens.active||globalThis.document?.body?.classList?.contains?.('photo-mode')
)
export const canLift=()=>!motion.queued&&(!motion.air||motion.grace>1e-7)
export function jump(vx,vz){
  const s=getState()
  if(!s.ride&&!s.panel&&!s.job&&!s.task?.until&&!isPhotoJumpBlocked()&&canLift()&&!motion.stun&&!motion.respawn&&drive.mode==='walk'){
    // 在按下的瞬间记录世界坐标系速度。下一帧前松开摇杆或 W 也不会丢失起跳方向。
    const conserve=motion.air&&(!Number.isFinite(vx+vz)||(!vx&&!vz))
    motion.launch=conserve?[motion.airX,motion.airZ]:Number.isFinite(vx+vz)?[vx,vz]:null
    motion.queued=true
  }
}
export function resetMotion(){
  Object.assign(motion,{height:0,up:0,vx:0,vz:0,grace:0,landedAt:Infinity,stun:0,land:0,queued:false,air:false,airX:0,airZ:0,launch:null})
}
export function damageFor(speed,driving=false){
  if(driving||!Number.isFinite(speed)||speed<1.8)return 0
  return Math.min(25,Math.round((speed-1.4)**1.52*1.75))
}
export function hitPlayer(details){
  const {vx,vz,speed,closing=speed,driving=false}=details
  if(driving||drive.mode==='drive'){
    const v=drive.vehicle
    if(!v||v.paused)return false
    // Only committed contacts reach this callback. A traffic car may strike
    // the stopped driver after the road step and displace it independently.
    // That correction is not a new driving sweep on the next frame.
    if(details.kind==='traffic'){
      v._px=v.x;v._pz=v.z;v._pyaw=v.yaw
    }
    if(v.autoDriving&&closing>.8)v.autoBrake?.()
    const now=performance.now()
    const loss=impactVehicle(v,closing,now)
    const strength=impactFeedback(v,closing,now,details)
    if(strength||loss)flashScreen(artFx,strength||Math.min(1,.35+loss/22))
    if(loss){
      const advice=vehicleWarning(v.condition,wantsTouch())
      toast('车况 −'+loss+'　'+(advice||'剩余 '+v.condition+'%'))
    }
    const kind=impactOffense(v,details,closing,now)
    if(kind)recordOffense(kind,{kind:details.kind,speedKmh:Math.round(closing*3.6)})
    return !!loss
  }
  // Only the closing component can injure a pedestrian. A glancing touch is not a head-on crash.
  const s=getState(),damage=Math.min(s.hp,damageFor(Math.min(speed,closing)))
  if(s.ride||!damage||motion.invulnerable>0||motion.respawn>0||!Number.isFinite(vx+vz))return false
  autopilot.onTakeover?.()
  impactFeedback(motion,closing,performance.now(),{kind:'pedestrian'})
  flashScreen(artFx,Math.min(1,.35+damage/22))
  const hp=Math.max(0,s.hp-damage)
  motion.invulnerable=1.55
  motion.flash=quality.effects?Math.min(.75,.14+damage*.007):0
  if(!driving){
    const mag=Math.hypot(vx,vz)||1
    const force=Math.min(3.7,speed*.22)
    motion.vx=force*vx/mag;motion.vz=force*vz/mag
    motion.stun=Math.min(1.12,.24+speed*.05)
    motion.up=Math.max(motion.up,Math.min(1.62,speed*.085))
    motion.grace=0;motion.land=0;motion.queued=false;motion.launch=null;motion.airX=motion.airZ=0;motion.air=true
  }
  if(!hp){
    motion.respawn=4
    if(drive.vehicle){
      Object.assign(drive.vehicle,{vx:0,vz:0,speed:0,paused:false})
      drive.vehicle=null;drive.mode='walk';emitDrive()
    }
  }
  set({hp,route:null,panel:null,near:null,mood:Math.max(0,s.mood-5),
    ...(s.task?.until?{task:{...s.task,until:0}}:{}),
    ...(!hp?{job:null,delivery:null}:{})})
  toast('被车辆撞到　生命 −'+damage+(hp?'　剩余 '+hp+' · 吃饭可恢复':'　正在救援'))
  return true
}
export function advanceContact(dt){
  motion.stun=Math.max(0,motion.stun-dt)
  motion.invulnerable=Math.max(0,motion.invulnerable-dt)
  motion.flash=Math.max(0,motion.flash-dt*1.15)
  if(!motion.respawn&&getState().hp<=0)motion.respawn=3
  if(motion.respawn>0){
    motion.respawn=Math.max(0,motion.respawn-dt)
    if(!motion.respawn){
      resetMotion()
      sz.pos=[...SPAWN];sz.travelYaw=SPAWN_YAW;sz.yaw=SPAWN_YAW+Math.PI
      teleport(...sz.pos)
      motion.invulnerable=3
      set({hp:100,stamina:75,near:null,route:null,panel:null,camMode:'third'})
      toast('已在福田站恢复 · 资产与委托进度保留')
    }
  }
}
// Feet and radius are in scene units. Project a circular walker onto the
// nearest point of each rotated body, not its square-expanded corners.
function parkedHeight(x,z,r,foot,ceiling,ignore){
  let top=0
  for(const v of drive.vehicles){
    if(v===drive.vehicle||v===ignore)continue
    const dx=x-v.x*.2,dz=z-v.z*.2
    if(Math.abs(dx)>r+.72||Math.abs(dz)>r+.72)continue
    const bike=v.kind==='moto'
    const height=v.spec?.height>0?v.spec.height*.2:bike?.24:.33
    if(height<=top||height>ceiling||height<=foot+1e-8)continue
    const hw=v.spec?.width>0?v.spec.width*.1:bike?.09:.203
    const hl=v.spec?.length>0?v.spec.length*.1:bike?.23:.485
    const sn=Math.sin(v.yaw),cs=Math.cos(v.yaw)
    const a=Math.abs(dx*cs-dz*sn)-hw,b=Math.abs(dx*sn+dz*cs)-hl
    if(a>=r||b>=r)continue
    if(a>0&&b>0&&a*a+b*b>=r*r)continue
    top=height
  }
  return top
}
export function parkedAt(x,z,r=.068,foot=0,ignore=null){
  return parkedHeight(x,z,r,foot,Infinity,ignore)>0
}
export function parkedSupport(x,z,r,ceiling){
  return parkedHeight(x,z,r,0,ceiling,null)
}
