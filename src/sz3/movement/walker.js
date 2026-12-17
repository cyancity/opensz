import { clearPin,nextPoint, stopWalking } from '../life/navigation.js'
import { sz, set, getState, atStep, toast } from '../store.js'
import { nearestLocation } from '../locations.js'
import {playerFloorAt} from '../geo/streetFloor.js'
import {waitForCrossing} from '../avenue/mobileCollision.js'
import {advanceContact,motion} from '../contact.js'
import { drive } from '../../drive/store.js'
import { autopilot } from '../script/autopilot.js'
import {keys,WALK_SPEED,RUN_SPEED,inWheel,isHudDrawerOpen,touch} from './useFootInput.js'
import {advanceOnFoot,gesturePose,safeSpot,resetMoves,newMoves} from './traversal.js'
import {rider,roll,clearRide} from '../cycling/controller.js'
import {phoneLens,photoKeys} from '../hand/state.js'

const PHOTO_SPEED=.14 // 0.7 米/秒
const INTERACT_R2 = 3.5 * 3.5 // 交互距离平方（3.5u）
const NEAR_SCAN_DT = 0.15   // 交互检测节流间隔（秒）

// 每个玩家独立保存连续帧的位移和交互扫描状态。驾驶期间返回 null，交给车辆接管。
export function createWalker(){
  const moves=newMoves()
  const frame={motion,gesturePose}
  let pos=null,wasDriving=false,nearTimer=0

  function step(dt,camYawRef,pitchRef,eye){
    advanceContact(dt)
    if(!pos)pos=safeSpot(...sz.pos)
    const s=getState()
    if(s.panel==='scenic')return null
    frame.cycling=false
    const driving = drive.mode === 'drive' && drive.vehicle
    if((rider.active||rider.request)&&(driving||s.ride||s.job||s.task?.until||motion.stun||motion.respawn||
       s.portrait||autopilot.teleportTo||sz.calledVehicle||autopilot.active||(s.route&&!rider.request)))clearRide(pos)
    if (driving) {
      if(s.portrait)set({portrait:false})
      if(!wasDriving)resetMoves(moves)
      wasDriving = true
      sz.running = false
      return null
    }
    if (wasDriving) {
      // 刚下车：步行位置对齐 SzDrive 写入的 sz.pos，相机重新吸附避免飞行
      wasDriving = false
      resetMoves(moves)
      pos=safeSpot(...sz.pos)
    }
    // ---- 城市脚本挂机接管（script/autopilot）----
    // 瞬移请求（睡觉回家）和叫车后的镜头朝向。
    if(sz.calledVehicle&&sz.travelYaw!=null&&!autopilot.teleportTo){
      camYawRef.current=sz.travelYaw
      pitchRef.current=-.08
      sz.travelYaw=null
    }
    if (autopilot.teleportTo) {
      resetMoves(moves)
      pos=safeSpot(...autopilot.teleportTo)
      autopilot.teleportTo = null
      if (sz.travelYaw!=null) {
        camYawRef.current=sz.travelYaw
        pitchRef.current=-.105
        sz.travelYaw=null
      }
    }

    // 仅取景器放行挪步，手机首页、预览和其他对话框仍暂停移动。
    const photo=s.panel==='phone'&&phoneLens.active&&!drive.bicycle
    const interrupted = !!s.ride||motion.stun>0||motion.respawn>0||(!photo&&s.panel!=null)||s.job!=null||!!s.task?.until

    const wheel=inWheel()
    const frozen=wheel||interrupted||isHudDrawerOpen()

    // ---- 输入方向（相对相机朝向）----
    let ix = 0, iy = 0
    if (!frozen) {
      ix=touch.x;iy=touch.y
      if((ix||iy)&&autopilot.active)autopilot.onTakeover?.()
      if(photo){
        if(photoKeys.has('ArrowUp')||photoKeys.has('KeyW'))iy++
        if(photoKeys.has('ArrowDown')||photoKeys.has('KeyS'))iy--
        if(photoKeys.has('ArrowLeft')||photoKeys.has('KeyA'))ix--
        if(photoKeys.has('ArrowRight')||photoKeys.has('KeyD'))ix++
      }else{
        if (keys.KeyW) iy += 1
        if (keys.KeyS) iy -= 1
        if (keys.KeyA) ix -= 1
        if (keys.KeyD) ix += 1
      }
    }
    let moving = ix !== 0 || iy !== 0
    // 通勤不限跑速。体力决定能否接班，不在低值阈值反复切换走与跑。
    let wantRun = !photo && moving && (keys.ShiftLeft || keys.ShiftRight || touch.run)

    if(rider.active||rider.request){
      const px=pos[0],pz=pos[1]
      // A selection pauses the ride exactly where it was. Do not brake
      // to zero between opening the wheel and choosing a moving trick.
      const selecting=rider.active&&wheel&&!interrupted
      if(selecting||roll(pos,moves,camYawRef,pitchRef,dt,ix,iy,wantRun,keys,frozen,eye)){
        const yaw=camYawRef.current
        sz.pos[0]=pos[0];sz.pos[1]=pos[1]
        sz.viewYaw=yaw
        sz.running=rider.active&&Math.abs(rider.speed)>6.8
        frame.state=s
        frame.cycling=rider.active
        frame.yaw=yaw
        frame.sy=Math.sin(yaw);frame.cy=Math.cos(yaw)
        frame.still=Math.abs(px-pos[0])+Math.abs(pz-pos[1])<.0001
        frame.inspecting=false
        frame.surface=playerFloorAt(pos[0],pos[1],sz.yaw)
        return frame
      }
    }
    // 相机朝向：前向 (-sinYaw, -cosYaw)，右向 (cosYaw, -sinYaw)
    const yaw = camYawRef.current
    sz.viewYaw = yaw
    const sy = Math.sin(yaw), cy = Math.cos(yaw)
    let mx = 0, mz = 0
    if (moving) {
      // 取景时按画面方向挪步，锁住人物朝向，自拍镜头不会随每一步掉头。
      const angle=photo?(phoneLens.selfie?sz.yaw:yaw)+phoneLens.yaw:yaw
      const sn=photo?Math.sin(angle):sy,cs=photo?Math.cos(angle):cy
      mx = -sn * iy + cs * ix
      mz = -cs * iy - sn * ix
      const len = Math.max(1,Math.hypot(mx, mz))
      mx /= len
      mz /= len
    }

    // ---- 城市脚本挂机接管（script/autopilot）----
    // 挂机中且玩家没按移动键：方向直接取 autopilot 的世界系向量，跳过相机系换算
    if (autopilot.active && !photo && !s.route && !frozen && ix === 0 && iy === 0) {
      mx = autopilot.x
      mz = autopilot.z
      moving = mx !== 0 || mz !== 0
      wantRun = moving && autopilot.run
    }

    // ---- 移动 + 碰撞（不可走时尝试 x/z 分量滑动）----
    let remaining=Infinity
    if (s.route && !frozen && !photo) {
      if(moving)stopWalking()
      else if(!gesturePose.streetCardOpen&&gesturePose.routeHold!==s.route) {
        const point=nextPoint(s.route,pos)
        if(!point){
          stopWalking()
          if(s.route.target.kind==='pin'){
            clearPin()
            toast(s.task||s.delivery?'已到标记附近 · 已恢复任务导航':'已到标记附近')
          }else if(atStep())set({panel:'step'})
        } else {
          const vx=point[0]-pos[0], vz=point[1]-pos[1]
          remaining=Math.hypot(vx,vz)
          moving=!waitForCrossing(pos,point)
          mx=moving?vx/remaining:0; mz=moving?vz/remaining:0
          wantRun=true
          const delta=Math.atan2(-mx,-mz)-yaw
          camYawRef.current+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*4))
        }
      }
    }
    const speed = photo ? PHOTO_SPEED : wantRun ? RUN_SPEED : WALK_SPEED
    const dx = mx * Math.min(remaining,speed * dt)
    const dz = mz * Math.min(remaining,speed * dt)
    const oldX=pos[0],oldZ=pos[1]
    advanceOnFoot(pos,moves,dt,dx,dz,frozen,wantRun,yaw,eye)
    const nx=pos[0],nz=pos[1]
    const reallyMoved=nx!==oldX||nz!==oldZ
    const inspecting=s.portrait&&!moving&&!reallyMoved&&(!frozen||gesturePose.wheelOpen)&&!motion.air&&!s.route&&s.camMode!=='overlook'
    if(s.portrait&&!inspecting)set({portrait:false})
    if(s.route && moving && !photo) {
      s.route.blocked=reallyMoved?0:s.route.blocked+dt
      if(s.route.blocked>1.2){stopWalking();toast('前方受阻，请绕开后再带路')}
    }

    // ---- 写入非响应式 sz（直接赋值，不走 set）----
    sz.pos[0] = nx
    sz.pos[1] = nz
    sz.running = reallyMoved && wantRun // 真的在移动且按住 shift 才算跑
    if(moves.speed>0)sz.yaw=Math.atan2(moves.dirX,moves.dirZ)
    else if(!moving&&Math.abs(gesturePose.lean)>.03)sz.yaw=yaw+Math.PI
    else if(motion.air&&Math.hypot(motion.airX,motion.airZ)>.1)sz.yaw=Math.atan2(motion.airX,motion.airZ)
    else if (moving&&!photo) sz.yaw = Math.atan2(mx, mz) // 玩家朝向 = 移动方向

    frame.state=s
    frame.yaw=yaw
    frame.sy=sy
    frame.cy=cy
    frame.still=!moving&&!reallyMoved
    frame.inspecting=inspecting
    frame.surface=playerFloorAt(nx,nz,sz.yaw)
    return frame
  }

  function scanNearby(dt){
    // ---- 交互检测（节流 0.15s）：找 3.5u 内最近地点 ----
    if(rider.active)return
    nearTimer += dt
    if (nearTimer >= NEAR_SCAN_DT) {
      nearTimer = 0
      const best = nearestLocation(pos[0],pos[1],INTERACT_R2)
      if (best !== frame.state.near) set({ near: best })
    }
  }
  return {moves,step,scanNearby,dispose:()=>clearRide(sz.pos)}
}
