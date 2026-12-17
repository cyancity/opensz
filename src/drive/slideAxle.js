import {feel} from './feel.js'

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const wrap=x=>x>Math.PI?x-2*Math.PI:x< -Math.PI?x+2*Math.PI:x
const rate=(x,t,step)=>x+clamp(t-x,-step,step)
const gravity=9.81
const tune=feel.slide
const mix=(a,b,t)=>a+(b-a)*t

// 以质量约掉后的加速度计算后轴合力 / (μ·Fz)。动力受轮端扭矩、功率和
// 直线牵引力限制。侧向需求来自前轮曲率，满舵极限与普通驾驶的预算相近。
export function rearDemand(v,normal,axis){
  const {spec:p,speed}=v
  const available=p.stopAccel*normal
  const pull=Math.min(1.45*p.traction,p.wattsPerKg/Math.max(1,speed))
  // 后轮空转期间轮上负荷跟随传动惯量。踏板边沿当帧加扭矩，但不会
  // 当帧就耗尽抓地力，收车时提前一帧补油也能顺利回抓。
  const drive=(v.axle.active?v.axle.loadInput:v.throttle)*Math.min(pull,tune.driveLimit*available)
  const lateral=v.axle.rear*Math.min(tune.roadGrip*Math.abs(axis),
    speed*speed*Math.abs(Math.tan(v.steer))/p.wheelbase)
  // 松开方向只消除了转向请求。后轴仍在向外滑时，胎面还要承受横向剪切。
  if(!v.axle.active)return Math.hypot(drive,lateral)/available
  const rearSide=speed*Math.sin(v.driftAngle)+p.wheelbase*(1-v.axle.rear)*v.yawRate
  const slipDemand=Math.abs(rearSide)/(tune.peak*tune.lateralSlip*Math.max(3,speed*Math.cos(v.driftAngle)))
  return Math.hypot(drive/available,Math.max(lateral/available,slipDemand))
}

// Estimated centre of mass and polar moment from the car's footprint.
// Chassis data is independent of the paint or workshop skin.
export function buildSlide(p){
  const distribution=p.id==='gpt-992-gt3'?.61:p.id==='gpt-964-rs'?.62:p.id==='gpt-emira'?.57:.515
  const inertia=p.massKg*(.06*p.length*p.length+.043*p.width*p.width)
  return {rear:distribution,inertia,active:false,normal:distribution,
    slip:0,front:0,spin:0,elapsed:0,broken:false,lossAt:-1,lossDemand:0,gripDemand:0,lossSpeed:0,lossRearN:0,loadInput:0,rawLoad:0,duty:0,
    rearN:0,frontN:0,tireN:0,direction:0,countering:false,liftTap:false,transfer:false,tail:.31,
    liftTime:0,neutralTime:0,fast:0,patchAngle:0}
}
export function startSlide(v){
  const s=v.axle
  s.active=true
  s.liftTime=s.neutralTime=0
  // 入弯速度决定这次滑动的标定。绕圈中途降速不会突然换齿条行程。
  s.patchAngle=v.steer
  s.fast=clamp((v.speed-tune.tightSpeed)/tune.speedRamp,0,1)
  s.elapsed=s.slip=s.front=0
  s.spin=v.speed*Math.cos(v.driftAngle)+(v.spinExtra||0)
  s.normal=clamp(s.rear+v.lastAccel*v.spec.transfer,.36,.78)
  s.broken=false
  s.direction=0
  s.countering=s.liftTap=s.transfer=false
  s.lossAt=-1
  s.lossDemand=s.gripDemand=s.lossSpeed=s.lossRearN=0
  s.rawLoad=s.duty=s.loadInput=v.throttle
  v.pivot=v.rearLock=v.turnSweep=v.pedalTail=v.overload=0
}

// 小圈带油时胎面承受横向预载。用真实轮角与自由角之差来求形变，
// 做钟摆时接地印迹有限速率地换边。此处只计算受力方向，不改齿条。
function patchAngle(s,delta,contact,stroke,turn,h){
  let target=delta
  const loaded=s.direction&&!(s.transfer&&turn<0)&&turn<1&&s.fast<1
  if(loaded){
    const effort=clamp((delta-contact)*s.direction/stroke,-1,1)
    const balance=clamp((s.rear-.47)/.14,.35,1)
    const flex=stroke*s.direction*(1-tune.tightFlex*(1-effort)*balance**2)-.08*contact
    target=mix(delta,contact+flex,(1-s.fast)*(1-Math.max(0,turn)))
  }
  s.patchAngle=loaded||s.transfer?rate(s.patchAngle,target,5*h):delta
  return s.patchAngle
}

// World space keeps lateral momentum through crossings and a spin beyond 90°.
export function slideStep(v,dt,steerIn){
  const p=v.spec,s=v.axle
  const mass=p.massKg,mu=p.stopAccel/gravity
  const a=p.wheelbase*s.rear,b=p.wheelbase-a
  const j=Math.max(1,v.gear)-1,red=p.redSpeeds[j]
  const ratio=p.gearRpm[j]/p.gearRpm[0]
  const wheelMass=mass*(.09+.083*ratio**2)
  // Road acceleration includes the launch traction limit. With the rear
  // spinning, use wheel torque (peak estimated from power at redline),
  // then limit delivered power at the actual wheel speed.
  const wheelPull=Math.min(1.45*p.traction,1.5*p.wattsPerKg/red)
  const fast=s.fast
  const straight=Math.sin(tune.straight)
  const limit=mix(tune.tightLock,tune.maxLock,fast)
  const n=Math.ceil(dt*240-1e-7),h=dt/n
  const blend=1-Math.exp(-h/.18)
  const cut=v.shiftLeft>0
  const prior=v.speed,gas=v.throttle
  const demand=s.broken?0:rearDemand(v,s.normal,steerIn)
  // 收油点放反打可以做短钟摆。持续收油后反打补油也能换向，
  // 留出半秒周期点油的松键间隔，避免把稳漂误判为钟摆。
  const counter=steerIn*s.direction<0
  if(!steerIn&&!gas&&s.liftTap)s.transfer=true
  if(steerIn*s.direction>0||(!steerIn&&gas&&v.yawRate*s.direction>=0))s.transfer=false
  const flick=steerIn*s.direction<-.32||(!steerIn&&s.liftTap)
  if(flick&&gas>.5&&s.liftTime>=.28)s.transfer=true
  // 松开持续反打时重新计时，不把前后两段点油间隙拼成一次长收油。
  if(!steerIn&&s.countering)s.liftTime=0
  s.liftTime=gas<=.5&&!v.handbrake&&s.direction&&steerIn*s.direction<=0?s.liftTime+dt:0
  s.liftTap=!gas&&counter&&(!s.countering||s.liftTap)
  s.countering=counter
  const coasting=!steerIn&&!gas&&!v.handbrake
  if(gas||v.handbrake){
    v.pedalTail=gas>=.85&&!v.handbrake ? .4 : 0
    // 轮上扭矩低时留多一点余油。收油后只递减，打方向不能补油。
    const tail=s.countering&&!s.transfer?Math.min(1,tune.tapTail+.09*Math.max(0,9-wheelPull)):.31
    s.tail=mix(tail,tune.tail,s.fast)
  }
  for(let k=0;k<n;k++){
    const c=Math.cos(v.yaw),sn=Math.sin(v.yaw)
    const u=sn*v.vx+c*v.vz,w=c*v.vx-sn*v.vz
    const speed=Math.hypot(u,w)
    const wr=w-b*v.yawRate
    // 用实际侧滑方向认定内外侧。钟摆时等后轴横向速度也过零再换边，
    // 短暂的反向横摆不会把按住的反打重新解释成向内打方向。
    // 点完反打就松方向补油时，等质心也越过中线再交接，避免提前回抓。
    const freeFlick=s.transfer&&!steerIn&&gas>0
    if(v.handbrake||(s.transfer&&wr*s.direction>=0&&Math.abs(w)<.08*u&&(!freeFlick||w*s.direction>.02*u))){
      s.direction=0
      s.countering=s.liftTap=s.transfer=false
    }
    if(!v.handbrake&&s.broken&&!s.direction&&Math.abs(w)>.02*u&&w*v.yawRate<0)
      s.direction=-Math.sign(w)
    s.neutralTime=coasting?s.neutralTime+h:0
    if(s.neutralTime>tune.flickGap)s.transfer=false
    const vf=w+a*v.yawRate
    const contact=Math.atan2(vf,Math.max(3,u))
    const side=Math.abs(w)/Math.max(3,speed)
    const turn=steerIn*s.direction
    // 两级平滑只采样原始按键，避免余油把间歇给油也推到满负荷。
    s.rawLoad+=(gas-s.rawLoad)*blend
    s.duty+=(s.rawLoad-s.duty)*blend
    const power=clamp((s.duty-.5)*2,0,1)
    // 只在松方向定圆时接入，收车、手刹和钟摆保留原有的载荷转移。
    const free=s.direction&&!s.transfer&&!v.handbrake?fast*(1-Math.abs(steerIn))*clamp((s.duty-.29)/.115,0,1):0
    const lift=gas?0:clamp((tune.release-v.pedalTail)/tune.releaseRamp,0,1)
    // 小角度收车时过渡到滚动接触，补油不会再把前轮拉回大反打量。
    const bite=s.direction?clamp((tune.bite-side)/(tune.bite-straight),0,1):0
    const unload=v.handbrake||s.transfer||turn>0?0:Math.max(lift,bite)
    // 零输入对准前轴滚动方向。只在轮胎重新咬地前逐渐卸下反打量。
    const recover=unload*clamp((tune.unwind-side)/(tune.unwind-straight),0,1)
    const stroke=clamp(.185+.43*(s.rear-.61)+.019*(speed-9),.06,.27)
    const offset=mix(stroke*steerIn-.08*contact*Math.abs(steerIn),steerIn*tune.travel,fast)
    const target=clamp((contact+offset)*(1-recover),-limit,limit)
    const opposite=steerIn*v.steer<-.005||steerIn*v.yawRate<-.02
    const rack=mix(opposite?5:steerIn?3.8:4.2,tune.rack,fast)
    // 自由回舵保留短暂的反打量，过中后恢复正常的齿条速度。
    const delta=v.steer=rate(v.steer,target,(freeFlick?1.6:rack)*h)
    const rearN=mass*gravity*s.normal
    const frontN=mass*gravity-rearN
    const angle=patchAngle(s,delta,contact,stroke,turn,h)
    const tc=Math.cos(angle),ts=Math.sin(angle)
    const sf=-(vf*tc-u*ts)/(Math.max(3,Math.abs(u*tc+vf*ts))*.152)
    // 后轮共用一个摩擦圆。合力先爬到峰值，再向滑动平台衰减。
    const sx=(1+free*power*.32)*(s.spin-u)/(Math.max(3,Math.abs(u)+Math.max(0,s.spin-u)*.5)*.136)
    const sy=-wr/(Math.max(3,Math.abs(u))*tune.lateralSlip)
    const slip=Math.hypot(sx,sy)
    const frontG=1-0.169*clamp((Math.abs(sf)-1.4)/3.2,0,1)
    const loadedGrip=Math.max(tune.powerGrip,tune.slideGrip-tune.powerSlope*Math.max(0,s.loadInput-tune.powerStart))
    // 大油门下后轮更多抓地力用于纵向驱动，横向附着随之减小。
    const plateau=mix(loadedGrip,.91-.32*power,free)
    const rearG=1-(1-mix(tune.tightGrip,plateau,fast))*(1-unload)*clamp((slip-tune.peak)/3.2,0,1)
    const grip=mix(Math.tanh(slip),Math.sin(Math.min(1,slip/tune.peak)*Math.PI/2),fast)*rearG
    const r=rearN*mu*grip/Math.max(1e-6,slip)
    const fx=r*sx,fy=r*sy
    // Open immediately, bleed off the last small pedal travel on the
    // axle clock. A short lift is not the same as sustained engine braking.
    if(!gas)v.pedalTail=Math.max(0,v.pedalTail-h)
    const pedal=v.throttle=gas||s.tail*v.pedalTail/.4*(1-free*.56)
    const drive=Math.min(wheelPull,p.wattsPerKg/Math.max(1,s.spin))*mass*pedal*(v.kick>0?1.22:1)
    const drag=mass*(1-pedal)*clamp(s.spin*.19,-3.2,3.2)
    // Cut torque at wheel redline. No target road speed or circle.
    const handLoad=v.handbrake?mass*Math.min(0.65,Math.max(s.spin,0)*.27):0
    const engine=cut?0:drive*clamp((red-s.spin)/(.055*red),0,1)-drag-handLoad
    s.spin+=(engine-fx)/wheelMass*h
    const roll=(.44+.00052*speed*speed+(v.handbrake?0.4*Math.min(1,speed*.17):0))/Math.max(speed,.7)*mass
    // 前轴的横向擦地力与轮胎侧偏力分开。自由角时侧偏趋于零，胎面仍
    // 承担部分横向载荷。两轴横向滑速不同，不能把后轴的力直接复制到前轴。
    const scrubShift=free*(.18-.36*power)
    const bias=(tune.scrub+scrubShift-tune.falloff*(side-.46))*Math.tanh(-vf/Math.max(3,speed)*11)
    const patch=bias+tune.shear*(wr-vf)+tune.patch*(delta-contact)/tune.travel
    const scrub=clamp(patch*p.stopAccel*mass*(1-s.rear),-frontN*mu,frontN*mu)
    // 起漂时渐进接入横向擦地力。持续反打收车要保持到回抓，若按小角度
    // 直接切回初始滚动胎力，最后几度会把反打抢先解释成反向转弯。
    const onset=turn<=0?1:clamp((side-.112)/.039,0,1)
    const weight=s.direction&&!s.transfer?fast*onset:0
    const f=frontN*mu*Math.tanh(sf)*frontG
    const rolling=(1-s.rear)*(fy/s.rear+mass*p.stopAccel*tune.coastShear*(wr-vf))
    const front=mix(mix(tc*f,scrub,weight),clamp(rolling,-frontN*mu,frontN*mu),unload)
    // 自由反打时按前轮滚动方向分解横向力，限制大侧滑时的纵向分量。
    const projection=mix(Math.sin(contact)*tune.roll,clamp(vf/Math.max(3,u),-1,1)*power,free)
    const forward=fx-(1-weight)*ts*f-u*roll-weight*front*projection*(1-unload)
    const lateral=fy+front-w*roll
    const moment=a*front-b*fy
    const ax=forward/mass
    // Lift-off pitches weight forward. Unloading the rear mid-corner
    // can cause a spin through and beyond 90 degrees.
    s.loadInput+=(pedal-s.loadInput)*(1-Math.exp(-h/mix(.52,tune.loadTime,fast)))
    const release=Math.max(0,s.loadInput-pedal)
    const pitch=mix(.54,tune.coastPitch,Math.max(fast,unload))
    const load=s.rear+ax*p.transfer*.739-release*pitch*clamp(1-pedal*4.8,0,1)
    s.normal+=(clamp(load,.26,.83)-s.normal)*(1-Math.exp(-h/.085))
    const oldVx=v.vx,oldVz=v.vz,oldRate=v.yawRate
    v.vx+=(sn*forward+c*lateral)/mass*h
    v.vz+=(c*forward-sn*lateral)/mass*h
    v.yawRate+=moment/s.inertia*h
    v.yaw=wrap(v.yaw+.5*(v.yawRate+oldRate)*h)
    v.x+=(oldVx+v.vx)*.5*h
    v.z+=(oldVz+v.vz)*.5*h
    // All three samples describe the same contact, before this impulse.
    // elapsed is local to this slide. Entry time belongs to the replay.
    if(!s.broken&&(demand>1||v.handbrake||v.kick>0)){
      s.broken=true
      s.lossAt=s.elapsed
      s.lossDemand=demand
      s.lossSpeed=speed
      s.lossRearN=rearN
    }
    s.elapsed+=h;s.slip=slip;s.front=Math.abs(sf)
    s.rearN=rearN;s.frontN=frontN;s.tireN=Math.hypot(fx,fy)
  }
  v.speed=Math.hypot(v.vx,v.vz)
  v.velYaw=Math.atan2(v.vx,v.vz)
  v.driftAngle=wrap(v.yaw-v.velYaw)
  v.wheelAngle=v.steer
  v.lastAccel=(v.speed-prior)/dt
  v.driveSlip=s.spin-v.speed*Math.cos(v.driftAngle)
  v.spinExtra=Math.max(0,v.driveSlip)
  v.engineRpm=Math.min(p.redline,Math.max(p.idle*(1+v.throttle*.68),s.spin*p.gearRpm[j]))
  v.rpm=.15+.85*(v.engineRpm-p.idle)/(p.redline-p.idle)
  v.rearLoad=s.normal
  v.rearDemand=rearDemand(v,s.normal,steerIn)
  v.powerSlide=clamp((s.slip-.45)/.7,0,1)
  const side=Math.abs(v.driftAngle)
  v.slip=Math.min(1,side/1.2)
  v.drifting=s.broken&&v.speed>2.2&&side>(v.drifting?.08:.14)
  v.skidIntensity=clamp((s.slip-.9)*.54,0,1)*clamp((v.speed-1)/3,0,1)
  // 触及回抓线的当帧交还普通驾驶。钟摆在过中时后轴仍承受换向力。
  const recovered=side<tune.straight&&v.rearDemand<tune.recovery&&!v.handbrake&&!s.transfer
  const stopped=v.speed<.22&&v.throttle<.1
  if(stopped||recovered){
    if(stopped){
      v.speed=v.vx=v.vz=v.yawRate=v.driftAngle=v.slip=s.spin=s.slip=0
      v.velYaw=v.yaw
    }
    s.gripDemand=v.rearDemand
    s.active=s.broken=v.drifting=false
    s.spin=v.speed*Math.cos(v.driftAngle)
    s.slip=0
    v.driveSlip=v.spinExtra=v.powerSlide=v.skidIntensity=v.overload=v.pedalTail=v.rearDemand=0
  }
}
