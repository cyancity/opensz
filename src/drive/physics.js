// 街机车辆物理：运动学自行车模型 + 手刹漂移 + 摩托压弯/翘头/点头。
// 契约见 CONTRACT.md。stepVehicle 内零分配（全程就地 mutate v，不用临时对象）。
import { keys,takeBrakePress,takeGasTap,takeSteerTap } from './input.js'
import {buildSlide} from './slideAxle.js'
import {specFor,advancePowertrain} from './powertrain.js'
import {newTransmission,cancelLaunch,resetTransmission} from './transmission.js'
import {bodyRoll,sampleHandTurn,resetHandTurn} from './handTurn.js'
import {advanceHandling,advanceWheels,clearSkid} from './drift.js'
import {limitDamageSpeed} from '../sz3/carCondition.js'
import {easeVehicle,guardVehicle} from '../sz3/mapBoundary/velocity.js'

const CAR = {
  steerSpeed: 4, steerMax0: 0.55, steerMax1: 0.12, radius: 1.2,
}
const MOTO = {
  steerSpeed: 4.5, steerMax0: 0.5, steerMax1: 0.1, radius: 0.8,
}
const BOUND = 240
// sz 整合补丁：车辆 state 可用 v.bound 覆盖边界（米制）。标量 = 正方形 ±r；
// 对象 {xmin,xmax,zmin,zmax} = 矩形（sz 世界为非正方形偏移矩形，必须支持）。
function boundsOf(v) {
  const b = v.bound
  if (b == null) return { xmin: -BOUND, xmax: BOUND, zmin: -BOUND, zmax: BOUND }
  if (typeof b === 'number') return { xmin: -b, xmax: b, zmin: -b, zmax: b }
  return b
}

// model = cars/registry 条目或摩托伪条目；kind = 'car'|'moto'
export function createVehicleState(model, kind, x, z, yaw) {
  const spec=specFor(model,kind)
  return {
    id: (model && model.id) || kind + '-' + Math.random().toString(36).slice(2, 8),
    kind, model,
    group: null,
    x, z, y: 0, yaw,
    speed: 0, steer: 0,
    throttle: 0, brake: 0, controls:null, hold:false,
    handbrake: false, drifting: false,
    // 手刹按键、后轮锁止和实际侧滑分别记录。直线急刹可有胎印但不算漂移。
    slip: 0, driftAngle:0, skidIntensity:0,
    pedalTail:0,throttleTap:0, shiftDown:false, kick:0, kickCooldown:0,
    axle:buildSlide(spec),spinExtra:0, overload:0, rearDemand:0,
    turnEntry:null, powerSlide:0, pivot:0, turnSweep:0, driveSlip:0, rearLock:0, rearLoad:spec.rearShare, handTime:0,
    lean: 0,         // 摩托压弯倾角 rad：+ = 向左压弯（左转），- = 向右压弯（右转）；视觉 rotation.z = -lean
    wheelie: 0,      // 翘头角 rad，抬头为正
    pitch: 0,        // 总俯仰 rad，抬头为正、点头为负；视觉 rotation.x = -pitch
    rpm: 0.15, spec, engineRpm:spec.idle, gear:1, shiftLeft:0, limp:false,
    ...newTransmission(spec,model?.launchRpm),
    wheelSpin: 0, rearWheelSpin:0, wheelAngle: 0,
    wheels: [],            // [{obj, x, z, r, front}]，Vehicle.jsx 填入
    cockpitHeight: 1.15,
    impact: 0, collided: false, condition: 100, nextDamage: 0, pendingImpact: 0, repairAt: 0,
    rearWheelWorld: [],    // 特效用：后轮相对位置 [{lx,lz}]，Vehicle.jsx 填入
    // —— 内部物理状态（非契约字段，勿外传）——
    driving: false,        // 仅 true 时读取 keys
    brakeArmed:false,brakeTap:0,
    vx: 0, vz: 0,          // 世界系速度矢量（漂移核心：方向可与航向不一致）
    velYaw: yaw,           // 速度矢量方向角
    yawRate: 0,            // 横摆角速度（漂移惯性）
    wheeliePhase: 0,
    stoppie: 0,
    suspPitch: 0, suspRoll: 0,   // 汽车视觉悬挂
    lastAccel: 0,
  }
}

// An onStep road contact can stop, suspend or disable a car after integration.
// Don't emit another frame of smoke/sound at a stationary contact point.
function syncSkidState(v,now){
  if(v.paused||!v.driving||v.condition===0){
    if(v.paused&&v.condition>0)cancelLaunch(v)
    else if(v.manual||v.launchHold||v.launchDrive||v.launchStopped)resetTransmission(v)
    v.brakeArmed=false
    v.brakeTap=v.throttleTap=v.kick=v.kickCooldown=0
    v.shiftDown=false
    v.handbrake=v.condition===0
    clearSkid(v)
  }else{
    if(v.hitStopUntil>now||v.autoDriving||v.condition<=30)cancelLaunch(v)
    if(v.hitStopUntil>now&&(v.axle.active||v.overload))resetHandTurn(v)
    if(v.hitStopUntil>now||v.speed<=4)v.drifting=false
    if(v.hitStopUntil>now||Math.abs(v.speed)<=1.6)v.skidIntensity=0
  }
}

// Split long frames so steering, damage, obstacle sweeps and road events
// see the same elapsed time as the speedometer. Do not replay a tab sleep.
export const MAX_DRIVE_FRAME=.15
export function advanceVehicleFrame(v,elapsed,obstacles,onStep,clockMs=0,now=performance.now()){
  syncSkidState(v,now)
  const turnTap=v.driving?takeSteerTap(v):0
  if(v.paused||v.hitStopUntil>now){
    if(v.driving){takeGasTap(v);v.throttleTap=v.pedalTail=0}
    return
  }
  if(!(elapsed>0))return
  if(!v.driving){
    stepVehicle(v,Math.min(elapsed,.05),obstacles)
    return
  }
  // A touch can start and end between frames. Latch one short pull only in
  // an active drive, never a Space edge inherited from walking or a menu.
  if(takeBrakePress(v)&&v.condition>0&&v.controls?.handbrake===undefined)v.brakeTap=1/15
  const tap=takeGasTap(v)
  v.throttleTap=tap&&v.condition>30&&!v.autoDriving&&!v.hold&&!v.paddlesBlocked&&
    v.controls?.throttle===undefined&&v.kind==='car'&&v.speed>=0&&
    !v.launchHold&&!v.launchDrive?Math.min(elapsed,.045):0
  v.brakeArmed=v.condition>0
  const total=Math.min(MAX_DRIVE_FRAME,elapsed)
  const steps=Math.ceil(total/.045),dt=total/steps
  for(let i=0;i<steps;i++){
    stepVehicle(v,dt,obstacles,i===0?turnTap:0)
    onStep?.(v,dt,clockMs-(steps-i-1)*dt*1000)
    syncSkidState(v,now)
    if(v.paused||!v.driving||v.hitStopUntil>now)break
  }
}

// dt 秒；obstacles = [{x,z,r} | {x,z,hw,hd,yaw} | {contact(vehicle,fromX,fromZ)}]
export function stepVehicle(v, dt, obstacles, steerTap=0) {
  if (!(dt > 0)) return
  if (dt > 0.05) dt = 0.05
  const P = v.kind === 'moto' ? MOTO : CAR

  // ---- 输入：只有当前驾驶车辆读取键盘，停放车辆输入全零 ----
  let thr = 0, brk = 0, steerIn = 0, hb = false, shift = false
  v.hold=false
  if (v.driving && v.condition!==0) {
    if (keys.throttle||v.throttleTap>1e-7) thr = 1
    v.throttleTap=Math.max(0,v.throttleTap-dt)
    if (keys.brake) brk = 1
    // 车头朝 +Z，追尾相机的画面左侧对应局部 +X。正偏航即左转。
    if (!keys.left&&!keys.right) steerIn=steerTap
    if (keys.left) steerIn += 1
    if (keys.right) steerIn -= 1
    hb = keys.handbrake||v.brakeTap>1e-7
    if(v.brakeTap>0)v.brakeTap=Math.max(0,v.brakeTap-dt)
    shift = keys.shift
    // Assistance overrides only the axes it owns. A zero value explicitly
    // releases an axis; omitting the field leaves keyboard/touch control.
    const input=v.controls
    if(input){
      if(Number.isFinite(input.throttle))thr=Math.max(0,Math.min(1,input.throttle))
      if(Number.isFinite(input.brake))brk=Math.max(0,Math.min(1,input.brake))
      if(Number.isFinite(input.steer))steerIn=Math.max(-1,Math.min(1,input.steer))
      if(input.shift!==undefined)shift=!!input.shift
      if(input.handbrake!==undefined){hb=!!input.handbrake;v.brakeTap=0}
      v.hold=input.hold===true
    }
  }
  // Only the two pedals arm launch. Shift can unweight the driven tyres
  // while already moving, but must never synthesize a brake or lock the car.
  v.kickCooldown=Math.max(0,v.kickCooldown-dt)
  v.kick=Math.max(0,v.kick-dt)
  if(shift&&!v.shiftDown&&!v.launchDrive&&!v.launchHold&&v.spec.drive==='rwd'&&thr>.15&&v.speed>=3.5&&Math.abs(steerIn)>.32&&
    !brk&&!hb&&!v.hold&&!v.paused&&!v.autoDriving&&!v.limp&&v.condition>30&&!v.kickCooldown){
    v.kick=.26
    v.kickCooldown=.65
  }
  v.shiftDown=shift
  v.throttle = thr
  v.brake = brk
  v.handbrake = !!hb

  // ---- 纵向速度、齿比、断油与故障限速 ----
  limitDamageSpeed(v)
  // The curb solver removes the inward impulse and reports forward speed.
  // For a graze the surviving tangent is the actual travel speed. Projecting
  // it onto the nose a second time every frame would glue the car to the curb.
  if(v.kerb&&Math.abs(v.speed)>.12){
    const tangent=Math.hypot(v.vx,v.vz)
    if(Math.abs(v.speed)>.82*tangent&&Math.abs(v.speed)<tangent)v.speed=Math.sign(v.speed)*tangent
  }
  const priorSpeed=v.speed
  const fromX=v.x,fromZ=v.z
  const slide=sampleHandTurn(v,dt,steerIn)
  advancePowertrain(v,dt,slide,steerIn)

  // ---- 转向：向输入趋近，最大转角随速度收缩 ----
  const spd = Math.abs(v.speed)
  const maxSteer = P.steerMax0 + (P.steerMax1 - P.steerMax0) * Math.min(spd / 30, 1)
  if(!slide)advanceHandling(v,dt,steerIn,priorSpeed,P.steerSpeed,maxSteer)
  const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)

  // ---- 碰撞：圆柱障碍 + OBB 障碍 + 地图边界 ----
  v.collided = false
  const R = P.radius
  const BD = boundsOf(v)
  const bx1 = BD.xmax - R, bx0 = BD.xmin + R, bz1 = BD.zmax - R, bz0 = BD.zmin + R
  if (BD.gradual) easeVehicle(v,fromX,fromZ,dt,bx0,bx1,bz0,bz1)
  if (obstacles) {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i]
      let nx, nz, dist, depth
      if (typeof o.contact==='function') {
        const hit=o.contact(v,fromX,fromZ)
        if(!hit)continue
        nx=hit.nx;nz=hit.nz;depth=hit.depth
      } else if (o.r != null) {
        nx = v.x - o.x; nz = v.z - o.z
        dist = Math.hypot(nx, nz)
        const minD = o.r + R
        if (dist >= minD) continue
        if (dist < 1e-5) { nx = fx; nz = fz; dist = 1 }
        nx /= dist; nz /= dist
        depth = minD - dist
      } else {
        // OBB：变换到障碍局部系
        const dx = v.x - o.x, dz = v.z - o.z
        const oy = o.yaw || 0
        const c = Math.cos(oy), s = Math.sin(oy)
        const lx = dx * c - dz * s
        const lz = dx * s + dz * c
        const cx = Math.max(-o.hw, Math.min(o.hw, lx))
        const cz = Math.max(-o.hd, Math.min(o.hd, lz))
        let ddx = lx - cx, ddz = lz - cz
        let d = Math.hypot(ddx, ddz)
        if (d >= R) continue
        if (d < 1e-5) {
          // 圆心陷入盒内：沿最浅轴推出
          const px = o.hw - Math.abs(lx), pz = o.hd - Math.abs(lz)
          if (px < pz) { ddx = lx >= 0 ? 1 : -1; ddz = 0; d = 1; depth = px + R }
          else { ddx = 0; ddz = lz >= 0 ? 1 : -1; d = 1; depth = pz + R }
        } else {
          depth = R - d
        }
        ddx /= d; ddz /= d
        nx = ddx * c + ddz * s
        nz = -ddx * s + ddz * c
      }
      // 推出穿透 + 速度沿法向反弹衰减（乘 -0.3）
      v.x += nx * depth
      v.z += nz * depth
      const vn = v.vx * nx + v.vz * nz
      if (vn < 0) {
        const hit = -vn
        if(v.driving)v.pendingImpact=Math.max(v.pendingImpact||0,hit)
        v.vx -= 1.3 * vn * nx
        v.vz -= 1.3 * vn * nz
        v.speed = v.vx*fx+v.vz*fz
        v.impact = Math.max(v.impact, Math.min(1, hit / 10))
      }
      v.collided = true
    }
  }
  // 只在显式启用渐进边界的街景取消回弹，其他地图仍按原有场地处理。
  if (BD.gradual) {
    guardVehicle(v,fromX,fromZ,bx0,bx1,bz0,bz1)
  } else {
    if (v.x > bx1) { v.x = bx1; if (v.vx > 0) { v.impact = Math.max(v.impact, Math.min(1, v.vx / 10)); v.vx *= -0.3; v.collided = true } }
    else if (v.x < bx0) { v.x = bx0; if (v.vx < 0) { v.impact = Math.max(v.impact, Math.min(1, -v.vx / 10)); v.vx *= -0.3; v.collided = true } }
    if (v.z > bz1) { v.z = bz1; if (v.vz > 0) { v.impact = Math.max(v.impact, Math.min(1, v.vz / 10)); v.vz *= -0.3; v.collided = true } }
    else if (v.z < bz0) { v.z = bz0; if (v.vz < 0) { v.impact = Math.max(v.impact, Math.min(1, -v.vz / 10)); v.vz *= -0.3; v.collided = true } }
  }

  v.impact *= Math.pow(0.02, dt)
  if (v.impact < 0.001) v.impact = 0

  if (v.kind === 'moto') {
    // 正向行驶时向左转为正，向左压车。
    const leanStab = 1 - 0.25 * Math.min(spd / 40, 1)
    const leanTarget = Math.max(-0.785, Math.min(0.785, v.speed * v.steer * 0.055 * leanStab))
    v.lean += (leanTarget - v.lean) * (1 - Math.exp(-6 * dt))

    // ---- 翘头：shift+油门 抬头到 ~0.5rad 并小幅振荡 ----
    // speed<25 才能"起头"，但一旦翘起来（>0.2）按住就能一直保持
    const wheelieOn = shift && thr > 0 && v.speed >= 0 && (v.speed < 25 || v.wheelie > 0.2)
    if (wheelieOn) {
      v.wheeliePhase += dt * 6
      const target = 0.5 + Math.sin(v.wheeliePhase) * 0.03   // 按住时的平衡感振荡
      v.wheelie += (target - v.wheelie) * (1 - Math.exp(-3.5 * dt))
    } else {
      v.wheelie += (0 - v.wheelie) * (1 - Math.exp(-4.5 * dt))
    }

    // ---- stoppie：高速全力刹车点头 ----
    const stoppieTarget = (brk > 0 && v.speed > 15) ? 1 : 0
    v.stoppie += (stoppieTarget - v.stoppie) * (1 - Math.exp(-5 * dt))
    const stoppiePitch = -0.12 * v.stoppie
    v.pitch = v.wheelie + stoppiePitch
  } else {
    // 悬挂跟随真实横向载荷。漂移时增加车身滚转，普通转弯保留原响应。
    const rollT = bodyRoll(v)
    const pitchT = Math.max(-.012, Math.min(.012, v.lastAccel * .001))
    v.suspRoll += (rollT - v.suspRoll) * (1 - Math.exp(-7 * dt))
    v.suspPitch += (pitchT - v.suspPitch) * (1 - Math.exp(-7 * dt))
    v.pitch = 0
  }

  // 按各车型后轮规格滚动，限速同时作用于标量和世界速度。
  if(v.collided)v.speed=v.vx*fx+v.vz*fz
  limitDamageSpeed(v)
  if(!v.driving||v.condition===0)clearSkid(v)
  else if(v.collided){
    if(v.axle.active||v.overload)resetHandTurn(v)
    v.driftAngle=v.slip=0
    v.drifting=false
    if(Math.abs(v.speed)<1.6)v.skidIntensity=0
  }
  advanceWheels(v,dt)
}
